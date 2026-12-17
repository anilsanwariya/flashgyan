// Answer writing overview numbers: month bounds and daily buckets on India
// time, and how fast copies are checked. No imports, so Deno tests can load it.

const IST_MS = 330 * 60_000;

const istParts = (at: Date) => {
  const d = new Date(at.getTime() + IST_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), day: d.toISOString().slice(0, 10) };
};

// Midnight IST at the start of the month `back` months before `at`'s month.
export function istMonthStart(at: Date, back = 0): Date {
  const { y, m } = istParts(at);
  return new Date(Date.UTC(y, m - back, 1) - IST_MS);
}

// "2026-12-17": the India day of a moment.
export function istDayOf(at: Date | string): string {
  return istParts(typeof at === "string" ? new Date(at) : at).day;
}

export type DayTotal = { day: string; paise: number; count: number };

// The last `days` India days up to `now` (oldest first), each with the money
// and number of sales on it; days with none are zero.
export function dailyTotals(
  sales: { at: string; paise: number }[],
  days: number,
  now: Date,
): DayTotal[] {
  const out: DayTotal[] = [];
  const index = new Map<string, DayTotal>();
  for (let i = days - 1; i >= 0; i--) {
    const day = istDayOf(new Date(now.getTime() - i * 86_400_000));
    const row = { day, paise: 0, count: 0 };
    out.push(row);
    index.set(day, row);
  }
  for (const s of sales) {
    const row = index.get(istDayOf(s.at));
    if (row) {
      row.paise += s.paise;
      row.count += 1;
    }
  }
  return out;
}

export type Turnaround = {
  // Copies checked in the window.
  count: number;
  // Hours from sending to the student getting it back.
  median_hours: number | null;
  // Share checked within the target, 0-100.
  on_time_pct: number | null;
};

export function turnaround(
  copies: { submitted_at: string | null; checked_at: string | null }[],
  targetHours: number,
): Turnaround {
  const hours = copies
    .filter((c) => c.submitted_at && c.checked_at)
    .map((c) => (Date.parse(c.checked_at!) - Date.parse(c.submitted_at!)) / 3_600_000)
    .filter((h) => h >= 0)
    .sort((a, b) => a - b);
  if (!hours.length) return { count: 0, median_hours: null, on_time_pct: null };
  const mid = Math.floor(hours.length / 2);
  const median = hours.length % 2 ? hours[mid] : (hours[mid - 1] + hours[mid]) / 2;
  return {
    count: hours.length,
    median_hours: Math.round(median * 10) / 10,
    on_time_pct: Math.round((hours.filter((h) => h <= targetHours).length / hours.length) * 100),
  };
}

// Change from the earlier figure, in whole percent; null when there's nothing
// to compare with.
export function changePct(now: number, before: number): number | null {
  if (!before) return null;
  return Math.round(((now - before) / before) * 100);
}

// "26h" or "3.5 days".
export function hoursText(h: number | null): string {
  if (h === null) return "—";
  if (h < 48) return `${Math.round(h)}h`;
  return `${Math.round((h / 24) * 10) / 10} days`;
}
