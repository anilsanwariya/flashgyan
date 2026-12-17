// Model answers for daily questions: when a student may see one. Shared by the
// server and the tests; no imports.

// How far back a student's list of model answers goes, in days.
export const MODEL_DAYS = 30;

export type ModelAnswer = {
  text: string;
  path: string | null;
  type: "pdf" | "image" | null;
};

export function hasModel(m: ModelAnswer | null | undefined): m is ModelAnswer {
  return Boolean(m && (m.text.trim() || m.path));
}

// A student sees a question's model answer once they've sent their answer, or
// once the question's day (India time) has ended, so it never helps someone
// still writing that day's answer.
export function modelVisible(opts: { day: string; today: string; sent: boolean }): boolean {
  return opts.sent || opts.today > opts.day;
}

// The first day of the list ending today (YYYY-MM-DD).
export function modelListStart(today: string, days = MODEL_DAYS): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (days - 1));
  return d.toISOString().slice(0, 10);
}
