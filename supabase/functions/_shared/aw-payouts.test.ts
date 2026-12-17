import {
  csvCell,
  groupPayouts,
  istDayStart,
  linesCsv,
  periodPresets,
  periodRange,
  summaryCsv,
  type PayoutLine,
} from "../../../src/lib/aw-payouts.ts";

function equal(actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`Expected ${b}, got ${a}`);
}

const NOW = new Date("2026-12-17T06:00:00Z"); // 11:30 am, 17 Dec, India time

Deno.test("a period covers whole India days", () => {
  equal(periodRange({ from: "2026-11-01", to: "2026-11-30" }, NOW), {
    start: "2026-10-31T18:30:00.000Z",
    end: "2026-11-30T18:30:00.000Z",
  });
  equal(istDayStart("2026-12-01").toISOString(), "2026-11-30T18:30:00.000Z");
});

Deno.test("bad periods are refused", () => {
  equal(periodRange({ from: "2026-11-31", to: "2026-12-01" }, NOW), {
    error: "Pick both dates.",
  });
  equal(periodRange({ from: "2026-12-02", to: "2026-12-01" }, NOW), {
    error: "The start date is after the end date.",
  });
  equal(periodRange({ from: "2026-12-18", to: "2026-12-20" }, NOW), {
    error: "The period hasn't started yet.",
  });
  equal("error" in periodRange({ from: "2025-01-01", to: "2026-12-01" }, NOW), true);
});

Deno.test("presets: last month, this month and its halves", () => {
  equal(periodPresets(NOW), [
    { label: "Last month", from: "2026-11-01", to: "2026-11-30" },
    { label: "This month", from: "2026-12-01", to: "2026-12-17" },
    { label: "1st–15th", from: "2026-12-01", to: "2026-12-15" },
    { label: "16th–today", from: "2026-12-16", to: "2026-12-17" },
  ]);
  // In January, last month is December of the year before; early in the
  // month there is no second half yet.
  equal(periodPresets(new Date("2027-01-05T06:00:00Z")).slice(0, 3), [
    { label: "Last month", from: "2026-12-01", to: "2026-12-31" },
    { label: "This month", from: "2027-01-01", to: "2027-01-05" },
    { label: "1st–15th", from: "2027-01-01", to: "2027-01-05" },
  ]);
  equal(periodPresets(new Date("2027-01-05T06:00:00Z")).length, 3);
});

const line = (over: Partial<PayoutLine>): PayoutLine => ({
  earning_id: "e",
  staff_id: "a",
  staff_name: "Asha",
  role: "evaluator",
  at: "2026-11-03T10:00:00Z",
  work: "daily",
  ref: "AW-1",
  questions: 2,
  amount_paise: 4000,
  ...over,
});

Deno.test("each person's total, biggest first", () => {
  const lines = [
    line({}),
    line({ earning_id: "f", amount_paise: 15000, work: "paper", questions: 1 }),
    line({
      earning_id: "g",
      staff_id: "b",
      staff_name: "Bhanu",
      role: "mentor",
      amount_paise: 30000,
    }),
  ];
  equal(
    groupPayouts(lines, new Map([["a", { phone: "98", account: "asha@x.in" }]])).map((s) => [
      s.name,
      s.items,
      s.amount_paise,
      s.phone,
    ]),
    [
      ["Bhanu", 1, 30000, ""],
      ["Asha", 2, 19000, "98"],
    ],
  );
});

Deno.test("CSV cells are quoted and can't run as formulas", () => {
  equal(csvCell("Asha"), "Asha");
  equal(csvCell('Ram, "RJ"'), '"Ram, ""RJ"""');
  equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  equal(csvCell("-5"), "'-5");
  equal(csvCell(-5), "-5");
  equal(csvCell("line\nbreak"), '"line\nbreak"');
});

Deno.test("the CSV files", () => {
  const p = { from: "2026-11-01", to: "2026-11-30" };
  const staff = groupPayouts([line({}), line({ earning_id: "f", amount_paise: 150 })]);
  equal(
    summaryCsv(staff, p),
    "\uFEFFName,Role,Phone,Account,From,To,Items,Amount (Rs)\r\n" +
      "Asha,evaluator,,,2026-11-01,2026-11-30,2,41.50\r\n" +
      "Total,,,,2026-11-01,2026-11-30,2,41.50\r\n",
  );
  equal(
    linesCsv([
      line({ at: "2026-11-30T19:00:00Z", work: "call", ref: "Essay plan", questions: 1 }),
      line({}),
    ]),
    "\uFEFFDate,Name,Role,Work,Copy or call,Questions,Amount (Rs)\r\n" +
      "2026-11-03,Asha,evaluator,Daily answer,AW-1,2,40.00\r\n" +
      "2026-12-01,Asha,evaluator,Mentorship call,Essay plan,1,40.00\r\n",
  );
});
