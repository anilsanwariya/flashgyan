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
