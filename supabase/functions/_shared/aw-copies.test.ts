import { copyCodeIn, dailyLeft, istDay, questionForPlans } from "../../../src/lib/aw-copies.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

Deno.test("days change at midnight India time, not UTC", () => {
  equal(istDay(new Date("2026-12-14T18:29:00Z")), "2026-12-14"); // 23:59 IST
  equal(istDay(new Date("2026-12-14T18:30:00Z")), "2026-12-15"); // 00:00 IST
  equal(istDay(new Date("2026-12-15T10:00:00Z")), "2026-12-15");
});

Deno.test("a question goes to its plans, or to every plan when it names none", () => {
  equal(questionForPlans([], ["p1"]), true);
  equal(questionForPlans(["p1", "p2"], ["p2"]), true);
  equal(questionForPlans(["p1"], ["p3"]), false);
  equal(questionForPlans(["p1"], []), false);
});

Deno.test("unused answers don't carry over and never go below zero", () => {
  equal(dailyLeft(2, 0), 2);
  equal(dailyLeft(2, 2), 0);
  equal(dailyLeft(1, 3), 0);
});

Deno.test("finds a copy code in a file name from a notes app", () => {
  equal(copyCodeIn("AW-001234 checked.pdf"), "AW-001234");
  equal(copyCodeIn("aw001234 (1).pdf"), "AW-001234");
  equal(copyCodeIn("Notebook 3.pdf"), null);
});
