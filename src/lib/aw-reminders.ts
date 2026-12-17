// Answer writing reminders on Telegram: when each is due and what it says.
// Shared by the server and the Deno tests (no imports). All times are India time.

export type ReminderKind = "morning" | "evening" | "test" | "plan_end";

export type ReminderSettings = {
  enabled: boolean;
  // "HH:MM", India time.
  morning: string;
  evening: string;
};

export const DEFAULT_REMINDERS: ReminderSettings = {
  enabled: true,
  morning: "07:00",
  evening: "19:30",
};

// A reminder missed at its time (the schedule was down) is still sent within
// this window, never later in the day.
export const MORNING_WINDOW_HOURS = 4;
export const EVENING_WINDOW_HOURS = 3;
// Tests: a reminder once the deadline is this close.
export const TEST_HOURS_BEFORE = 6;
// Plans: a reminder once the end is this close, unless it's already renewed.
export const PLAN_DAYS_BEFORE = 3;

const IST_OFFSET_MS = 330 * 60_000;

export function istDayOf(at: Date): string {
  return new Date(at.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

// Minutes since midnight India time.
export function istMinutes(at: Date): number {
  const d = new Date(at.getTime() + IST_OFFSET_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

// "07:30" → 450, or null when it isn't a time.
export function parseTime(hhmm: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

// From the time until `hours` after it, the same India day.
export function inWindow(now: Date, hhmm: string, hours: number): boolean {
  const start = parseTime(hhmm);
  if (start === null) return false;
  const m = istMinutes(now);
  return m >= start && m < Math.min(24 * 60, start + hours * 60);
}

// Only the fields the admin can change, checked; anything else keeps the default.
export function cleanSettings(raw: unknown): ReminderSettings {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const time = (v: unknown, d: string) =>
    typeof v === "string" && parseTime(v) !== null ? v.trim() : d;
  return {
    enabled: typeof o.enabled === "boolean" ? o.enabled : DEFAULT_REMINDERS.enabled,
    morning: time(o.morning, DEFAULT_REMINDERS.morning),
    evening: time(o.evening, DEFAULT_REMINDERS.evening),
  };
}

// A test still open whose deadline is within TEST_HOURS_BEFORE.
export function testDueSoon(
  t: { opens_at: string; due_at: string },
  now: Date,
  hours = TEST_HOURS_BEFORE,
): boolean {
  const left = Date.parse(t.due_at) - now.getTime();
  return Date.parse(t.opens_at) <= now.getTime() && left > 0 && left <= hours * 3_600_000;
}

// A plan ending within PLAN_DAYS_BEFORE (and not ended).
export function planEndingSoon(endsAt: string | null, now: Date, days = PLAN_DAYS_BEFORE): boolean {
  if (!endsAt) return false;
  const left = Date.parse(endsAt) - now.getTime();
  return left > 0 && left <= days * 86_400_000;
}

// "5:00 pm, Fri 18 Dec" in India time.
export function istWhen(iso: string): string {
  const d = new Date(Date.parse(iso) + IST_OFFSET_MS);
  const h = d.getUTCHours();
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const time = `${h % 12 || 12}:${min} ${h < 12 ? "am" : "pm"}`;
  return `${time}, ${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const STOP = "Turn these off: /reminders";

// ---------- Messages ----------

export function morningText(o: { answers: number; questions: string[] }): string {
  const lines = [`☀️ Good morning! You can send ${plural(o.answers, "answer")} today.`];
  if (o.questions.length) {
    lines.push("", "Today's questions from us:");
    o.questions.slice(0, 3).forEach((q, i) => lines.push(`${i + 1}. ${q}`));
    if (o.questions.length > 3) lines.push(`…and ${o.questions.length - 3} more on the website.`);
    lines.push("", "Or answer any question of your own.");
  } else {
    lines.push("", "Answer any questions: a book's, a test's or your own.");
  }
  lines.push("", "Send them on the website or here with /copy.", STOP);
  return lines.join("\n");
}

export function eveningText(o: { left: number }): string {
  return [
    `✍️ You haven't sent an answer today. ${plural(o.left, "answer")} left until midnight, and they don't carry over.`,
    "",
    "Even one answer keeps your streak going. Send it on the website or here with /copy.",
    STOP,
  ].join("\n");
}

export function testText(o: { title: string; series: string; due_at: string }): string {
  return [
    `⏰ ${o.series}: “${o.title}” closes at ${istWhen(o.due_at)}.`,
    "",
    "You haven't sent your answer sheet yet. Send it on the website or here with /copy.",
    STOP,
  ].join("\n");
}

export function planEndText(o: {
  plan: string;
  ends_at: string;
  paper: number;
  calls: number;
}): string {
  const left = [
    o.paper > 0 ? plural(o.paper, "full answer sheet check") : null,
    o.calls > 0 ? plural(o.calls, "mentorship call") : null,
  ].filter(Boolean);
  return [
    `📅 Your plan “${o.plan}” ends at ${istWhen(o.ends_at)}.`,
    "",
    ...(left.length
      ? [`You still have ${left.join(" and ")}. They end with the plan, so use them before then.`]
      : []),
    "Renew it to keep going: the new plan starts when this one ends, so you lose no days.",
    STOP,
  ].join("\n");
}
