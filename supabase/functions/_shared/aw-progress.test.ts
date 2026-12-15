import { progress, writingStreak, type ProgressCopy } from "../../../src/lib/aw-progress.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const copy = (o: Partial<ProgressCopy>): ProgressCopy => ({
  kind: "daily",
  status: "checked",
  marks: null,
  max_marks: 10,
  submitted_at: null,
  checked_at: null,
  code: "AW-001001",
  ...o,
});

Deno.test("scores are percentages of checked copies, oldest first", () => {
  const p = progress([
    copy({ marks: 6, checked_at: "2026-12-10T10:00:00Z", code: "AW-1" }),
    copy({
      marks: 45,
      max_marks: 100,
      kind: "paper",
      checked_at: "2026-12-09T10:00:00Z",
      code: "AW-2",
    }),
    copy({ status: "review", marks: 9, checked_at: null }),
  ]);
  equal(p.checked, 2);
  equal(
    p.points.map((x) => [x.code, x.pct]),
    [
      ["AW-2", 45],
      ["AW-1", 60],
    ],
  );
  equal(p.average, 52.5);
  equal(p.change, null);
});

Deno.test("change compares the last five scores with the five before", () => {
  const marks = [4, 4, 4, 4, 4, 6, 6, 6, 7, 7];
  const p = progress(
    marks.map((m, i) =>
      copy({ marks: m, checked_at: `2026-12-${String(i + 1).padStart(2, "0")}T10:00:00Z` }),
    ),
  );
  equal(p.change, 24);
});

Deno.test("the streak counts days in a row in India time", () => {
  const now = new Date("2026-12-15T06:00:00Z"); // 11:30 IST on the 15th
  const sent = (iso: string) => copy({ status: "submitted", submitted_at: iso });
  // 14th (late evening IST is still the 14th), 13th, 12th; nothing yet today.
  equal(
    writingStreak(
      [
        sent("2026-12-14T17:00:00Z"),
        sent("2026-12-13T05:00:00Z"),
        sent("2026-12-12T05:00:00Z"),
        sent("2026-12-10T05:00:00Z"),
      ],
      now,
    ),
    3,
  );
  // A gap of a day ends it.
  equal(writingStreak([sent("2026-12-13T05:00:00Z")], now), 0);
  // Today counts.
  equal(writingStreak([sent("2026-12-15T04:00:00Z"), sent("2026-12-14T04:00:00Z")], now), 2);
  // Full papers and drafts don't.
  equal(writingStreak([copy({ kind: "paper", submitted_at: "2026-12-15T04:00:00Z" })], now), 0);
});
