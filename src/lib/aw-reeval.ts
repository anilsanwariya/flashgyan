// Re-evaluation rules for checked answer copies, shared by the server, the
// browser and the Deno tests (no imports).

// A student can ask within this many days of getting the checked copy back.
export const REEVAL_DAYS = 7;
export const REEVAL_REASON_MIN = 20;
export const REEVAL_REASON_MAX = 1000;
export const REEVAL_REPLY_MIN = 10;

export type ReevalStatus = "open" | "done";

// What a student sees of their request.
export type ReevalView = {
  status: ReevalStatus;
  reason: string;
  created_at: string;
  old_marks: number | null;
  new_marks: number | null;
  max_marks: number | null;
  reply: string;
  decided_at: string | null;
};

// The last moment a student can ask, or null when the copy isn't checked.
export function reevalDeadline(checkedAt: string | null): Date | null {
  if (!checkedAt) return null;
  return new Date(Date.parse(checkedAt) + REEVAL_DAYS * 86_400_000);
}

// Why a re-evaluation can't be asked for, or null when it can.
export function reevalProblem(
  copy: { status: string; checked_at: string | null },
  opts: { asked: boolean; now: Date },
): string | null {
  if (copy.status !== "checked") return "Only a checked copy can be re-evaluated.";
  if (opts.asked) return "You've already asked for a re-evaluation of this copy.";
  const deadline = reevalDeadline(copy.checked_at);
  if (!deadline || deadline.getTime() <= opts.now.getTime())
    return `Re-evaluation can be asked for within ${REEVAL_DAYS} days of getting the copy back.`;
  return null;
}

// Whether the student can ask now (for showing the button).
export function canAskReeval(
  copy: { status: string; checked_at: string | null },
  asked: boolean,
  now: Date = new Date(),
): boolean {
  return reevalProblem(copy, { asked, now }) === null;
}

export function reasonProblem(reason: string): string | null {
  const r = reason.trim();
  if (r.length < REEVAL_REASON_MIN)
    return `Say which answer or part you think was marked wrongly, and why (at least ${REEVAL_REASON_MIN} characters).`;
  if (r.length > REEVAL_REASON_MAX) return `Keep it under ${REEVAL_REASON_MAX} characters.`;
  return null;
}

const num = (n: number | null) => (n === null ? "?" : String(n));

// "Marks changed from 6 to 7.5 out of 10" or "Marks stay at 6 out of 10".
export function reevalOutcome(v: {
  old_marks: number | null;
  new_marks: number | null;
  max_marks: number | null;
}): string {
  if (v.new_marks === null) return "Waiting for a mentor";
  if (v.old_marks !== null && Number(v.old_marks) === Number(v.new_marks))
    return `Marks stay at ${num(v.new_marks)} out of ${num(v.max_marks)}`;
  return `Marks changed from ${num(v.old_marks)} to ${num(v.new_marks)} out of ${num(v.max_marks)}`;
}

// The Telegram message telling a student the result.
export function reevalMessage(v: {
  code: string;
  old_marks: number | null;
  new_marks: number | null;
  max_marks: number | null;
  reply: string;
  newCopy: boolean;
}): string {
  const lines = [
    `🔁 Re-evaluation of ${v.code}`,
    `${reevalOutcome(v)}.`,
    "",
    `Mentor's reply: ${v.reply.trim()}`,
  ];
  if (v.newCopy) lines.push("", "The updated checked copy is below.");
  return lines.join("\n");
}
