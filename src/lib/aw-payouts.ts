// Answer writing staff payouts: the period being paid, what each person earned
// in it, and the CSV files the admin downloads. Shared by the server, the
// admin page and the Deno tests (no imports). Days are India days.

export type PayoutWork = "daily" | "paper" | "test" | "call";

// One earning: a checked copy or a mentorship call.
export type PayoutLine = {
  earning_id: string;
  staff_id: string;
  staff_name: string;
  role: string;
  // When it was earned (the copy approved, the call marked done).
  at: string;
  work: PayoutWork;
  // The copy code, or the call's topic.
  ref: string;
  // Daily copies pay per question; everything else counts as one.
  questions: number;
  amount_paise: number;
};

export type PayoutStaff = {
  staff_id: string;
  name: string;
  role: string;
  phone: string;
  account: string;
  items: number;
  amount_paise: number;
};

export type Period = { from: string; to: string };

const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
// Longest period paid at once.
export const MAX_PERIOD_DAYS = 400;

export function istDayOf(at: Date): string {
  return new Date(at.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

// The instant an India day starts.
export function istDayStart(day: string): Date {
  return new Date(Date.parse(`${day}T00:00:00Z`) - IST_OFFSET_MS);
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function realDay(day: string) {
  return DAY_RE.test(day) && new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
}

// Checks a period and gives the instants it covers: from the start of the
// first day up to (not including) the start of the day after the last.
export function periodRange(
  p: Period,
  now = new Date(),
): { start: string; end: string } | { error: string } {
  if (!realDay(p.from) || !realDay(p.to)) return { error: "Pick both dates." };
  if (p.from > p.to) return { error: "The start date is after the end date." };
  if (p.from > istDayOf(now)) return { error: "The period hasn't started yet." };
  const start = istDayStart(p.from);
  const end = new Date(istDayStart(p.to).getTime() + DAY_MS);
  if ((end.getTime() - start.getTime()) / DAY_MS > MAX_PERIOD_DAYS)
    return { error: `Pay at most ${MAX_PERIOD_DAYS} days at once.` };
  return { start: start.toISOString(), end: end.toISOString() };
}

// Quick picks for the admin: last month (the usual one), this month so far,
// and the first or second half of this month.
export function periodPresets(now = new Date()): (Period & { label: string })[] {
  const today = istDayOf(now);
  const [y, m] = today.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const monthStart = (yy: number, mm: number) => `${yy}-${pad(mm)}-01`;
  const monthEnd = (yy: number, mm: number) =>
    new Date(Date.UTC(yy, mm, 0)).toISOString().slice(0, 10);
  const ly = m === 1 ? y - 1 : y;
  const lm = m === 1 ? 12 : m - 1;
  const mid = `${y}-${pad(m)}-15`;
  const out: (Period & { label: string })[] = [
    { label: "Last month", from: monthStart(ly, lm), to: monthEnd(ly, lm) },
    { label: "This month", from: monthStart(y, m), to: today },
    { label: "1st–15th", from: monthStart(y, m), to: today < mid ? today : mid },
  ];
  if (today > mid) out.push({ label: "16th–today", from: `${y}-${pad(m)}-16`, to: today });
  return out;
}

// Each person's total for the period, biggest first.
export function groupPayouts(
  lines: PayoutLine[],
  people: Map<string, { phone: string; account: string }> = new Map(),
): PayoutStaff[] {
  const by = new Map<string, PayoutStaff>();
  for (const l of lines) {
    const row = by.get(l.staff_id) ?? {
      staff_id: l.staff_id,
      name: l.staff_name,
      role: l.role,
      phone: people.get(l.staff_id)?.phone ?? "",
      account: people.get(l.staff_id)?.account ?? "",
      items: 0,
      amount_paise: 0,
    };
    row.items += 1;
    row.amount_paise += l.amount_paise;
    by.set(l.staff_id, row);
  }
  return [...by.values()].sort(
    (a, b) => b.amount_paise - a.amount_paise || a.name.localeCompare(b.name),
  );
}

export const WORK_LABEL: Record<PayoutWork, string> = {
  daily: "Daily answer",
  paper: "Full paper",
  test: "Test paper",
  call: "Mentorship call",
};

// "1234.50", no rupee sign, so spreadsheets read it as a number.
export function rupeesPlain(paise: number): string {
  return (paise / 100).toFixed(2);
}

// A CSV cell. Text that a spreadsheet would run as a formula gets a leading
// apostrophe, since names, topics and references are typed by people.
export function csvCell(v: string | number): string {
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// With a byte order mark, so Excel reads Hindi names and ₹ correctly.
export function toCsv(rows: (string | number)[][]): string {
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// One row per person: what to pay them.
export function summaryCsv(staff: PayoutStaff[], p: Period): string {
  const total = staff.reduce((n, s) => n + s.amount_paise, 0);
  return toCsv([
    ["Name", "Role", "Phone", "Account", "From", "To", "Items", "Amount (Rs)"],
    ...staff.map((s) => [
      s.name,
      s.role,
      s.phone,
      s.account,
      p.from,
      p.to,
      s.items,
      rupeesPlain(s.amount_paise),
    ]),
    ["Total", "", "", "", p.from, p.to, staff.reduce((n, s) => n + s.items, 0), rupeesPlain(total)],
  ]);
}

// One row per checked copy or call, oldest first, for checking the total.
export function linesCsv(lines: PayoutLine[]): string {
  return toCsv([
    ["Date", "Name", "Role", "Work", "Copy or call", "Questions", "Amount (Rs)"],
    ...[...lines]
      .sort((a, b) => a.staff_name.localeCompare(b.staff_name) || a.at.localeCompare(b.at))
      .map((l) => [
        istDayOf(new Date(l.at)),
        l.staff_name,
        l.role,
        WORK_LABEL[l.work],
        l.ref,
        l.questions,
        rupeesPlain(l.amount_paise),
      ]),
  ]);
}

// File names like "flashgyan-payouts-2026-11-01-to-2026-11-30.csv".
export function csvName(kind: "payouts" | "payout-lines", p: Period): string {
  return `flashgyan-${kind}-${p.from}-to-${p.to}.csv`;
}
