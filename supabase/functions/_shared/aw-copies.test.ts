import {
  copyCodeIn,
  dailyLeft,
  isLate,
  isTakeable,
  istDay,
  marksValid,
  matchCheckedFiles,
  questionForPlans,
} from "../../../src/lib/aw-copies.ts";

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

Deno.test("a copy can be taken when waiting, or when its holder's lock ran out", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  equal(isTakeable({ status: "submitted", locked_until: null }, now), true);
  equal(isTakeable({ status: "checking", locked_until: "2026-12-15T13:00:00Z" }, now), false);
  equal(isTakeable({ status: "checking", locked_until: "2026-12-15T11:00:00Z" }, now), true);
  equal(isTakeable({ status: "review", locked_until: null }, now), false);
});

Deno.test("copies waiting over two days are late", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  equal(isLate("2026-12-13T11:00:00Z", now), true);
  equal(isLate("2026-12-14T12:00:00Z", now), false);
  equal(isLate(null, now), false);
});

Deno.test("marks are whole or half, within the maximum", () => {
  equal(marksValid(7.5, 10), true);
  equal(marksValid(10, 10), true);
  equal(marksValid(10.5, 10), false);
  equal(marksValid(7.25, 10), false);
  equal(marksValid(-1, 10), false);
  equal(marksValid(0, 0), false);
});

Deno.test("checked files find their copies by code", () => {
  equal(
    matchCheckedFiles(
      ["AW-001001 done.pdf", "notes.pdf", "AW-009999.pdf", "aw001001 v2.pdf"],
      ["AW-001001"],
    ),
    [
      { name: "AW-001001 done.pdf", code: "AW-001001", problem: null },
      { name: "notes.pdf", code: null, problem: "No copy code (AW-…) in the file name" },
      { name: "AW-009999.pdf", code: "AW-009999", problem: "AW-009999 isn't one of your copies" },
      { name: "aw001001 v2.pdf", code: "AW-001001", problem: "AW-001001 is in two files" },
    ],
  );
});
