// Late-copy alerts: when a copy that hasn't gone back to its student is
// waiting too long, and what mentors and its evaluator are told. Shared by
// the server, the admin page and the Deno tests (no imports).

export type LateStage = "warn" | "late";

export type LateSettings = {
  enabled: boolean;
  // Hours after sending when the first alert goes (before it is late).
  warn_hours: number;
};

// A copy is late after this many hours (the promise to students).
export const LATE_HOURS = 48;
export const MIN_WARN_HOURS = 6;
export const MAX_WARN_HOURS = 47;

export const DEFAULT_LATE_ALERTS: LateSettings = { enabled: true, warn_hours: 36 };

export function cleanLateSettings(raw: unknown): LateSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<LateSettings>;
  const hours = Math.round(Number(r.warn_hours));
  return {
    enabled: typeof r.enabled === "boolean" ? r.enabled : DEFAULT_LATE_ALERTS.enabled,
    warn_hours: Number.isFinite(hours)
      ? Math.min(MAX_WARN_HOURS, Math.max(MIN_WARN_HOURS, hours))
      : DEFAULT_LATE_ALERTS.warn_hours,
  };
}

export function hoursWaiting(submittedAt: string, now = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - Date.parse(submittedAt)) / 3_600_000));
}

// The alert a copy is due, if any. A copy first seen after it is already late
// gets only the late alert.
export function stageFor(
  submittedAt: string | null,
  warnHours: number,
  now = new Date(),
): LateStage | null {
  if (!submittedAt || Number.isNaN(Date.parse(submittedAt))) return null;
  const h = (now.getTime() - Date.parse(submittedAt)) / 3_600_000;
  if (h >= LATE_HOURS) return "late";
  if (h >= warnHours) return "warn";
  return null;
}

export type LateItem = {
  code: string;
  kind: string;
  stage: LateStage;
  hours: number;
  // Where it is: in the queue, with an evaluator, or with a mentor.
  where: "queue" | "checking" | "review";
  evaluator: string | null;
};

const KIND: Record<string, string> = { daily: "daily", paper: "full paper", test: "test" };
// Lines in one message; the rest are counted.
export const MAX_LINES = 15;

function whereText(i: LateItem, mine: boolean) {
  if (i.where === "queue") return "nobody has taken it";
  if (i.where === "review") return "waiting for a mentor's approval";
  return mine ? "you're checking it" : `being checked by ${i.evaluator ?? "an evaluator"}`;
}

// One message listing the copies, late ones first. `mine` is for the
// evaluator holding them.
export function lateAlertText(items: LateItem[], mine = false): string {
  const sorted = [...items].sort((a, b) =>
    a.stage === b.stage ? b.hours - a.hours : a.stage === "late" ? -1 : 1,
  );
  const late = sorted.filter((i) => i.stage === "late").length;
  const head =
    late === sorted.length
      ? `🚨 ${sorted.length === 1 ? "A copy is" : `${sorted.length} copies are`} past ${LATE_HOURS} hours and not back with ${sorted.length === 1 ? "its student" : "their students"}:`
      : `⏰ ${sorted.length === 1 ? "A copy needs" : `${sorted.length} copies need`} checking soon:`;
  const lines = sorted
    .slice(0, MAX_LINES)
    .map(
      (i) =>
        `${i.stage === "late" ? "🔴" : "🟠"} ${i.code} (${KIND[i.kind] ?? i.kind}) · ${i.hours}h · ${whereText(i, mine)}`,
    );
  if (sorted.length > MAX_LINES) lines.push(`…and ${sorted.length - MAX_LINES} more`);
  return [head, "", ...lines].join("\n");
}
