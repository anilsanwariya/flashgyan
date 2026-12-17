import {
  endsWithin,
  isRunning,
  isUpcoming,
  renewalLists,
  renewalStart,
  renewedAfter,
  type RenewSub,
} from "../../../src/lib/aw-renewal.ts";
import { planEndText } from "../../../src/lib/aw-reminders.ts";

function equal(actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`Expected ${b}, got ${a}`);
}

const NOW = new Date("2026-12-17T06:00:00Z");
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();

const sub = (id: string, over: Partial<RenewSub> = {}): RenewSub => ({
  id,
  user_id: "u1",
  plan_id: "gold",
  status: "active",
  starts_at: day(-25),
  ends_at: day(5),
  created_at: day(-25),
  ...over,
});

Deno.test("a renewal starts when the current plan ends", () => {
  equal(renewalStart(NOW, day(5)).toISOString(), day(5));
  equal(renewalStart(NOW, day(-1)).toISOString(), NOW.toISOString());
  equal(renewalStart(NOW, null).toISOString(), NOW.toISOString());
});

Deno.test("running, upcoming and ended plans", () => {
  const cur = sub("a");
  const next = sub("b", { starts_at: day(5), ends_at: day(35), created_at: day(0) });
  const old = sub("c", { starts_at: day(-60), ends_at: day(-30) });
  equal([isRunning(cur, NOW), isUpcoming(cur, NOW)], [true, false]);
  equal([isRunning(next, NOW), isUpcoming(next, NOW)], [false, true]);
  equal([isRunning(old, NOW), isUpcoming(old, NOW)], [false, false]);
  equal(isRunning(sub("d", { status: "refunded" }), NOW), false);
  equal(endsWithin(cur, 7, NOW), true);
  equal(endsWithin(cur, 3, NOW), false);
  equal(renewedAfter(cur, [cur, next, old]), true);
  equal(renewedAfter(next, [cur, next, old]), false);
  // Another student's or another plan's purchase isn't a renewal.
  equal(
    renewedAfter(cur, [cur, { ...next, user_id: "u2" }, { ...next, plan_id: "silver" }]),
    false,
  );
});

Deno.test("the admin's lists: due, lapsed and renewed", () => {
  const subs = [
    // u1: Gold ends in 5 days and is renewed; Silver ends in 3 days, not renewed.
    sub("a"),
    sub("b", { starts_at: day(5), ends_at: day(35), created_at: day(-1) }),
    sub("s", { plan_id: "silver", ends_at: day(3) }),
    // u2: ended 10 days ago, nothing since: lapsed (once, the latest).
    sub("c", { user_id: "u2", starts_at: day(-40), ends_at: day(-10) }),
    sub("c0", { user_id: "u2", plan_id: "silver", starts_at: day(-80), ends_at: day(-50) }),
    // u3: ended 5 days ago but has another plan running: not lapsed.
    sub("d", { user_id: "u3", ends_at: day(-5) }),
    sub("e", { user_id: "u3", plan_id: "silver", ends_at: day(20) }),
    // u4: ended 40 days ago: too long ago. Refunded ones never count.
    sub("f", { user_id: "u4", ends_at: day(-40) }),
    sub("g", { user_id: "u5", status: "refunded", ends_at: day(2) }),
  ];
  const r = renewalLists(subs, NOW);
  equal(
    r.due.map((s) => s.id),
    ["s"],
  );
  equal(
    r.lapsed.map((s) => s.id),
    ["c"],
  );
  equal(r.renewed, 1);
});

Deno.test("the plan-ending reminder offers renewal, with unused checks if any", () => {
  const none = planEndText({ plan: "Gold", ends_at: day(2), paper: 0, calls: 0 });
  equal(none.includes("You still have"), false);
  equal(none.includes("Renew it to keep going"), true);
  const some = planEndText({ plan: "Gold", ends_at: day(2), paper: 1, calls: 0 });
  equal(some.includes("You still have 1 full answer sheet check."), true);
  equal(some.includes("Renew it to keep going"), true);
});
