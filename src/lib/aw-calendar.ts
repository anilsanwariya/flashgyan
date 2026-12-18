// The daily question calendar: the month grid, empty days ahead, and pasting
// many questions at once. Shared by the admin page and the Deno tests (no
// imports). Days are "YYYY-MM-DD" in India time, like aw_questions.day.

// Questions pasted at once, at most.
export const BULK_MAX = 60;
// How far ahead the admin is warned about days with no questions.
export const LOOKAHEAD_DAYS = 7;

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// "Fri, 18 Dec".
export const dayText = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

// "2026-12" for a day.
export const monthOf = (day: string) => day.slice(0, 7);

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

// The weeks shown for a month, Monday first; days outside it are null.
export function monthGrid(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array(lead).fill(null);
  for (let d = first; monthOf(d) === month; d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

// The first and last day the grid shows, for one query.
export function monthRange(month: string): { from: string; to: string } {
  return { from: `${month}-01`, to: addDays(`${shiftMonth(month, 1)}-01`, -1) };
}

export function countByDay(days: string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const d of days) out.set(d, (out.get(d) ?? 0) + 1);
  return out;
}

// Days from `today` on, within `n` days, that have no question.
export function emptyDaysAhead(
  today: string,
  counts: Map<string, number>,
  n = LOOKAHEAD_DAYS,
): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const d = addDays(today, i);
    if (!counts.get(d)) out.push(d);
  }
  return out;
}

// Pasted text → one question per block. Blocks are split by a blank line; a
// leading "1." or "Q1)" is dropped. Empty blocks are skipped.
export function splitQuestions(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((b) =>
      b
        .trim()
        .replace(/^(?:q(?:uestion)?\s*)?\d{1,3}\s*[.):-]\s*/i, "")
        .trim(),
    )
    .filter(Boolean);
}

export type BulkPlanItem = { day: string; position: number; body: string };

// Places the questions from `start`, `perDay` to a day. With `skipFilled`,
// days that already have questions are passed over; otherwise the new ones go
// after what's there. Never earlier than `today`.
export function planBulk(
  bodies: string[],
  o: {
    start: string;
    perDay: number;
    skipFilled: boolean;
    counts: Map<string, number>;
    today: string;
  },
): BulkPlanItem[] {
  const per = Math.max(1, Math.min(10, Math.floor(o.perDay) || 1));
  let day = o.start < o.today ? o.today : o.start;
  const out: BulkPlanItem[] = [];
  let i = 0;
  // Bounded: at most one year of days is looked at.
  for (let guard = 0; i < bodies.length && guard < 366; guard++, day = addDays(day, 1)) {
    const have = o.counts.get(day) ?? 0;
    if (o.skipFilled && have > 0) continue;
    for (let k = 0; k < per && i < bodies.length; k++, i++) {
      out.push({ day, position: have + k, body: bodies[i] });
    }
  }
  return out;
}
