import {
  addDays,
  countByDay,
  emptyDaysAhead,
  monthGrid,
  monthRange,
  planBulk,
  shiftMonth,
  splitQuestions,
} from "../../../src/lib/aw-calendar.ts";

function equal(actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`Expected ${b}, got ${a}`);
}

Deno.test("calendar: month grid starts on Monday and pads to whole weeks", () => {
  // 1 Dec 2026 is a Tuesday.
  const g = monthGrid("2026-12");
  equal(g[0], [
    null,
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
    "2026-12-06",
  ]);
  equal(g.length, 5);
  equal(g[4], ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null, null]);
  equal(g.flat().filter(Boolean).length, 31);
  // February 2027 starts on a Monday and fills exactly four weeks.
  equal(monthGrid("2027-02").length, 4);
});

Deno.test("calendar: months and ranges cross the year", () => {
  equal(shiftMonth("2026-12", 1), "2027-01");
  equal(shiftMonth("2027-01", -1), "2026-12");
  equal(monthRange("2026-12"), { from: "2026-12-01", to: "2026-12-31" });
  equal(monthRange("2028-02"), { from: "2028-02-01", to: "2028-02-29" });
  equal(addDays("2026-12-31", 1), "2027-01-01");
});

Deno.test("calendar: empty days ahead start today", () => {
  const counts = countByDay(["2026-12-18", "2026-12-18", "2026-12-20"]);
  equal(counts.get("2026-12-18"), 2);
  equal(emptyDaysAhead("2026-12-18", counts, 4), ["2026-12-19", "2026-12-21"]);
});

Deno.test("calendar: pasted questions split on blank lines, numbers dropped", () => {
  const text =
    "1. Discuss the Bhakti movement in Rajasthan.\n\n\r\nQ2) Explain the role of\nPanchayati Raj.\n\n  \n3 - Write a note on Chambal.\n\n";
  equal(splitQuestions(text), [
    "Discuss the Bhakti movement in Rajasthan.",
    "Explain the role of\nPanchayati Raj.",
    "Write a note on Chambal.",
  ]);
  // A year at the start is not a question number.
  equal(splitQuestions("1857 revolt in Rajasthan: discuss."), [
    "1857 revolt in Rajasthan: discuss.",
  ]);
  equal(splitQuestions(" \n\n "), []);
});

Deno.test("calendar: bulk plan fills days, skipping or adding after filled ones", () => {
  const counts = countByDay(["2026-12-19"]);
  const base = { start: "2026-12-18", perDay: 2, counts, today: "2026-12-18" };
  equal(planBulk(["a", "b", "c"], { ...base, skipFilled: true }), [
    { day: "2026-12-18", position: 0, body: "a" },
    { day: "2026-12-18", position: 1, body: "b" },
    { day: "2026-12-20", position: 0, body: "c" },
  ]);
  equal(planBulk(["a", "b", "c"], { ...base, perDay: 1, start: "2026-12-19", skipFilled: false }), [
    { day: "2026-12-19", position: 1, body: "a" },
    { day: "2026-12-20", position: 0, body: "b" },
    { day: "2026-12-21", position: 0, body: "c" },
  ]);
  // Never before today; a silly per-day count is kept sensible.
  equal(
    planBulk(["a"], { ...base, start: "2026-12-01", perDay: 0, skipFilled: false })[0].day,
    "2026-12-18",
  );
  equal(
    planBulk(["a", "b"], { ...base, perDay: 99, skipFilled: false }).map((p) => p.day),
    ["2026-12-18", "2026-12-18"],
  );
});
