// Mentorship calls: rules shared by the server, the pages and the tests.

export type CallStatus = "requested" | "scheduled" | "done" | "missed" | "cancelled";
export type CallMode = "video" | "phone";

export const CALL_STATUS_TEXT: Record<CallStatus, string> = {
  requested: "Waiting for a mentor to set a time",
  scheduled: "Scheduled",
  done: "Done",
  missed: "Missed",
  cancelled: "Cancelled",
};

// A student can have this many calls asked for or scheduled at once.
export const MAX_OPEN_CALLS = 2;
// Calls are set at least this far ahead, and at most this far.
export const MIN_NOTICE_MINUTES = 30;
export const MAX_AHEAD_DAYS = 60;

export function isOpenCall(status: CallStatus): boolean {
  return status === "requested" || status === "scheduled";
}

// Why a proposed time won't do, or null when it's fine.
export function callTimeProblem(at: string, now: Date = new Date()): string | null {
  const t = Date.parse(at);
  if (!Number.isFinite(t)) return "Pick a date and time.";
  if (t < now.getTime() + MIN_NOTICE_MINUTES * 60_000)
    return `Set the call at least ${MIN_NOTICE_MINUTES} minutes from now.`;
  if (t > now.getTime() + MAX_AHEAD_DAYS * 86_400_000)
    return `Set the call within ${MAX_AHEAD_DAYS} days.`;
  return null;
}

// A meeting link must be an https address (Google Meet, Zoom and so on).
export function meetingLinkOk(link: string): boolean {
  try {
    const u = new URL(link.trim());
    return u.protocol === "https:" && u.hostname.includes(".");
  } catch {
    return false;
  }
}

// An Indian mobile number in any common spelling, as +91XXXXXXXXXX; null if not one.
export function indianMobile(raw: string): string | null {
  const digits = raw
    .replace(/[\s()-]/g, "")
    .replace(/^\+?91(?=\d{10}$)/, "")
    .replace(/^0(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

// "Tue 16 Dec, 7:30 pm" in India time, for messages sent from the server.
export function istTimeText(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
