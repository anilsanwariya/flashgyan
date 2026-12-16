// RAS Mains test series: rules shared by the server and the browser, with no
// imports so the Deno tests can load them.

export type TestPhase = "upcoming" | "open" | "closed";

// An answer sheet started before the deadline can still be sent this long
// after it, so a slow upload at the last minute isn't lost.
export const DEADLINE_GRACE_MS = 30 * 60_000;

export function testPhase(
  t: { opens_at: string; due_at: string },
  now: Date = new Date(),
): TestPhase {
  const n = now.getTime();
  if (n < Date.parse(t.opens_at)) return "upcoming";
  if (n <= Date.parse(t.due_at)) return "open";
  return "closed";
}

// Whether an answer sheet can be sent now: the test is open, or it closed
// within the grace and this copy was started before the deadline.
export function canSend(
  t: { opens_at: string; due_at: string },
  startedAt: string | null,
  now: Date = new Date(),
): boolean {
  const phase = testPhase(t, now);
  if (phase === "open") return true;
  if (phase === "upcoming" || !startedAt) return false;
  const due = Date.parse(t.due_at);
  return Date.parse(startedAt) <= due && now.getTime() - due <= DEADLINE_GRACE_MS;
}

// Results come out once the deadline (and its grace) has passed, so no one
// sees ranks or model answers while others can still write.
export function resultsOut(t: { due_at: string }, now: Date = new Date()): boolean {
  return now.getTime() > Date.parse(t.due_at) + DEADLINE_GRACE_MS;
}

export type Standing = {
  // 1 + the number of students who scored more (ties share a rank).
  rank: number;
  // Students whose checked copies count.
  of: number;
  // The share of the others who scored less, 0-100; null when alone.
  ahead_of: number | null;
};

// Where `mine` stands among the checked marks of a test (which include it).
export function standing(all: number[], mine: number): Standing {
  const higher = all.filter((m) => m > mine).length;
  const lower = all.filter((m) => m < mine).length;
  const others = all.length - 1;
  return {
    rank: higher + 1,
    of: all.length,
    ahead_of: others > 0 ? Math.round((lower / others) * 100) : null,
  };
}

// Datetimes are entered and shown on India time.
const IST_OFFSET_MS = 330 * 60_000;

// "2026-12-20T10:00" (IST, from a datetime-local input) as an ISO time.
export function istInputToIso(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - IST_OFFSET_MS;
  return Number.isFinite(utc) ? new Date(utc).toISOString() : null;
}

// An ISO time as a datetime-local value on India time.
export function isoToIstInput(iso: string): string {
  return new Date(Date.parse(iso) + IST_OFFSET_MS).toISOString().slice(0, 16);
}

// "20 Dec, 10:00 am" on India time.
export function istText(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
