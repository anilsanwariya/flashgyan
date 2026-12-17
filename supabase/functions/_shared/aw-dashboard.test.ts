import {
  changePct,
  dailyTotals,
  hoursText,
  istDayOf,
  istMonthStart,
  turnaround,
} from "../../../src/lib/aw-dashboard.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

Deno.test("months start at midnight India time", () => {
  const now = new Date("2026-12-17T10:00:00Z");
  equal(istMonthStart(now).toISOString(), "2026-11-30T18:30:00.000Z");
  equal(istMonthStart(now, 1).toISOString(), "2026-10-31T18:30:00.000Z");
  // 31 Dec 19:00 UTC is already 1 January in India.
  equal(istMonthStart(new Date("2026-12-31T19:00:00Z")).toISOString(), "2026-12-31T18:30:00.000Z");
  equal(
    istMonthStart(new Date("2027-01-05T00:00:00Z"), 1).toISOString(),
    "2026-11-30T18:30:00.000Z",
  );
});

Deno.test("days are India days", () => {
  equal(istDayOf("2026-12-16T18:29:00Z"), "2026-12-16");
  equal(istDayOf("2026-12-16T18:30:00Z"), "2026-12-17");
});

Deno.test("daily totals fill every day, oldest first", () => {
  const now = new Date("2026-12-17T10:00:00Z");
  const t = dailyTotals(
    [
      { at: "2026-12-17T05:00:00Z", paise: 49900 },
      { at: "2026-12-16T19:00:00Z", paise: 10000 },
      { at: "2026-12-15T10:00:00Z", paise: 20000 },
      { at: "2026-11-01T10:00:00Z", paise: 99900 },
    ],
    3,
    now,
  );
  equal(t, [
    { day: "2026-12-15", paise: 20000, count: 1 },
    { day: "2026-12-16", paise: 0, count: 0 },
    { day: "2026-12-17", paise: 59900, count: 2 },
  ]);
});

Deno.test("turnaround: median hours and share on time", () => {
  const at = (h: number) => new Date(Date.UTC(2026, 11, 1) + h * 3_600_000).toISOString();
  const copies = [
    { submitted_at: at(0), checked_at: at(10) },
    { submitted_at: at(0), checked_at: at(20) },
    { submitted_at: at(0), checked_at: at(60) },
    { submitted_at: at(0), checked_at: at(30) },
    { submitted_at: null, checked_at: at(5) },
  ];
  equal(turnaround(copies, 48), { count: 4, median_hours: 25, on_time_pct: 75 });
  equal(turnaround([], 48), { count: 0, median_hours: null, on_time_pct: null });
});

Deno.test("changes and hours read plainly", () => {
  equal(changePct(150, 100), 50);
  equal(changePct(50, 100), -50);
  equal(changePct(10, 0), null);
  equal(hoursText(null), "—");
  equal(hoursText(26.4), "26h");
  equal(hoursText(84), "3.5 days");
});
