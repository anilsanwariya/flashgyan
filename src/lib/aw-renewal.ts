// Plan renewal: buying a plan the student already has running queues the new
// one to start when the current one ends. Which plans are running, queued,
// due for renewal or lapsed. Shared by the server, the pages and the Deno
// tests (no imports).

// A plan ending within this many days can be renewed from "Your plan" and
// shows as due for the admin.
export const RENEW_SOON_DAYS = 7;
// A plan that ended within this many days, with nothing after it, is lapsed.
export const LAPSED_DAYS = 30;

const DAY_MS = 86_400_000;

export type RenewSub = {
  id: string;
  user_id: string;
  plan_id: string;
  status: string;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
};

// A bought plan whose status is active and whose end hasn't come.
const live = (s: RenewSub, now: Date) =>
  s.status === "active" && Boolean(s.ends_at) && Date.parse(s.ends_at!) > now.getTime();

export function isRunning(s: RenewSub, now = new Date()): boolean {
  return live(s, now) && (!s.starts_at || Date.parse(s.starts_at) <= now.getTime());
}

// Bought and waiting for the plan before it to end.
export function isUpcoming(s: RenewSub, now = new Date()): boolean {
  return live(s, now) && Boolean(s.starts_at) && Date.parse(s.starts_at!) > now.getTime();
}

// When a plan bought now starts: now, or when the student's latest running or
// queued copy of the same plan ends.
export function renewalStart(now: Date, latestEnd: string | null | undefined): Date {
  const end = latestEnd ? Date.parse(latestEnd) : NaN;
  return Number.isFinite(end) && end > now.getTime() ? new Date(end) : now;
}

export function endsWithin(s: RenewSub, days: number, now = new Date()): boolean {
  if (!s.ends_at) return false;
  const left = Date.parse(s.ends_at) - now.getTime();
  return left > 0 && left <= days * DAY_MS;
}

// Whether a later copy of the same plan is already bought.
export function renewedAfter(s: RenewSub, all: RenewSub[]): boolean {
  if (!s.ends_at) return false;
  const end = Date.parse(s.ends_at);
  return all.some(
    (o) =>
      o.id !== s.id &&
      o.user_id === s.user_id &&
      o.plan_id === s.plan_id &&
      o.status === "active" &&
      Boolean(o.ends_at) &&
      Date.parse(o.ends_at!) > end,
  );
}

export type RenewalLists = {
  // Running, ending within RENEW_SOON_DAYS, nothing bought after it.
  due: RenewSub[];
  // Ended within LAPSED_DAYS, and the student has no plan running or queued.
  lapsed: RenewSub[];
  // Bought in the last LAPSED_DAYS days by a student who'd had the same plan.
  renewed: number;
};

// For the admin. `subs` are plan purchases (not test series), any status.
export function renewalLists(subs: RenewSub[], now = new Date()): RenewalLists {
  const bought = subs.filter((s) => s.status === "active");
  const hasPlan = new Set(bought.filter((s) => live(s, now)).map((s) => s.user_id));
  const latest = new Map<string, RenewSub>();
  for (const s of bought) {
    const key = `${s.user_id}:${s.plan_id}`;
    const cur = latest.get(key);
    if (!cur || Date.parse(s.ends_at ?? "") > Date.parse(cur.ends_at ?? "")) latest.set(key, s);
  }
  const due: RenewSub[] = [];
  const lapsed: RenewSub[] = [];
  for (const s of latest.values()) {
    if (!s.ends_at) continue;
    const end = Date.parse(s.ends_at);
    if (isRunning(s, now) && endsWithin(s, RENEW_SOON_DAYS, now)) due.push(s);
    else if (
      end <= now.getTime() &&
      end > now.getTime() - LAPSED_DAYS * DAY_MS &&
      !hasPlan.has(s.user_id)
    )
      lapsed.push(s);
  }
  // At most one lapsed plan per student: the one that ended last.
  const lapsedOne = new Map<string, RenewSub>();
  for (const s of lapsed) {
    const cur = lapsedOne.get(s.user_id);
    if (!cur || Date.parse(s.ends_at!) > Date.parse(cur.ends_at!)) lapsedOne.set(s.user_id, s);
  }
  const since = now.getTime() - LAPSED_DAYS * DAY_MS;
  const renewed = bought.filter(
    (s) =>
      Date.parse(s.created_at) > since &&
      bought.some(
        (o) =>
          o.id !== s.id &&
          o.user_id === s.user_id &&
          o.plan_id === s.plan_id &&
          Date.parse(o.created_at) < Date.parse(s.created_at),
      ),
  ).length;
  const byEnd = (a: RenewSub, b: RenewSub) => Date.parse(a.ends_at!) - Date.parse(b.ends_at!);
  return {
    due: due.sort(byEnd),
    lapsed: [...lapsedOne.values()].sort((a, b) => byEnd(b, a)),
    renewed,
  };
}
