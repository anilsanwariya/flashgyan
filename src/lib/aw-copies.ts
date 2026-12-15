// RAS Mains answer writing: rules shared by the server and the browser, with no
// imports so the Deno tests can load them.

// Days run on India time: a question for 15 December is answerable from
// midnight to midnight IST.
const IST_OFFSET_MS = 330 * 60_000;

export function istDay(at: Date = new Date()): string {
  return new Date(at.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

// A question set for some plans is for students with one of them; a question
// with no plans is for every plan.
export function questionForPlans(questionPlanIds: string[], activePlanIds: string[]): boolean {
  return questionPlanIds.length === 0 || questionPlanIds.some((id) => activePlanIds.includes(id));
}

// Answers left today: the day's allowance across active plans, less the day's
// questions already answered. Unused answers don't carry over.
export function dailyLeft(allowance: number, answeredToday: number): number {
  return Math.max(0, allowance - answeredToday);
}

// Copy codes look like AW-001234; a file named after one (from GoodNotes,
// Samsung Notes…) is matched back to its copy by this.
export function copyCodeIn(text: string): string | null {
  const m = /AW-?(\d{6,})/i.exec(text);
  return m ? `AW-${m[1]}` : null;
}

export const MAX_COPY_PAGES = 40;
export const MAX_COPY_BYTES = 25 * 1024 * 1024;

export type CopyStatus = "draft" | "submitted" | "checking" | "review" | "checked" | "rejected";

export const COPY_STATUS_TEXT: Record<CopyStatus, string> = {
  draft: "Not sent",
  submitted: "Waiting for an evaluator",
  checking: "Being checked",
  review: "With a mentor for approval",
  checked: "Checked",
  rejected: "Couldn't be checked",
};

// ---------- Checking ----------

// A taken copy is the evaluator's for this long; after that anyone can take it.
export const LOCK_HOURS = 24;
// An evaluator holds at most this many copies at once.
export const MAX_HELD = 5;
// Copies waiting longer than this since they were sent are flagged as late.
export const TURNAROUND_HOURS = 48;

export function isTakeable(
  c: { status: CopyStatus; locked_until: string | null },
  now: Date = new Date(),
): boolean {
  if (c.status === "submitted") return true;
  return (
    c.status === "checking" &&
    Boolean(c.locked_until) &&
    Date.parse(c.locked_until!) <= now.getTime()
  );
}

export function isLate(submittedAt: string | null, now: Date = new Date()): boolean {
  return (
    Boolean(submittedAt) && now.getTime() - Date.parse(submittedAt!) > TURNAROUND_HOURS * 3_600_000
  );
}

// Marks are whole or half marks between 0 and the copy's maximum.
export function marksValid(marks: number, max: number): boolean {
  return (
    Number.isFinite(marks) &&
    Number.isFinite(max) &&
    max > 0 &&
    max <= 1000 &&
    marks >= 0 &&
    marks <= max &&
    Number.isInteger(marks * 2)
  );
}

// Checked copies uploaded together, matched to the copies the checker holds by
// the code in each file name.
export function matchCheckedFiles(
  names: string[],
  heldCodes: string[],
): { name: string; code: string | null; problem: string | null }[] {
  const seen = new Set<string>();
  return names.map((name) => {
    const code = copyCodeIn(name);
    if (!code) return { name, code: null, problem: "No copy code (AW-…) in the file name" };
    if (!heldCodes.includes(code))
      return { name, code, problem: `${code} isn't one of your copies` };
    if (seen.has(code)) return { name, code, problem: `${code} is in two files` };
    seen.add(code);
    return { name, code, problem: null };
  });
}
