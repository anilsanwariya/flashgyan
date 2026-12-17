import {
  progress,
  subjectProgress,
  writingStreak,
  type ProgressCopy,
} from "../../../src/lib/aw-progress.ts";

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

Deno.test("progress by subject puts the weakest first and lists untried subjects", () => {
  const sent = (
    code: string,
    paper: string | null,
    subject: string | null,
    marks: number | null,
    day: number,
    status = "checked",
  ) => ({
    code,
    kind: "daily" as const,
    status,
    marks,
    max_marks: marks === null ? null : 10,
    submitted_at: `2026-12-${String(day).padStart(2, "0")}T05:00:00Z`,
    checked_at: status === "checked" ? `2026-12-${String(day).padStart(2, "0")}T09:00:00Z` : null,
    paper,
    subject,
  });
  const copies = [
    sent("A1", "Paper I", "Economy of Rajasthan", 8, 1),
    sent("A2", "Paper I", "Economy of Rajasthan", 6, 2),
    sent("B1", "Paper II", "General Science and Technology", 4, 3),
    sent("B2", "Paper II", "General Science and Technology", null, 4, "submitted"),
    sent("C1", "Essay", "Essay", null, 5, "checking"),
    sent("D1", "Paper III", "Sports and Yoga, Behaviour and Law", 9, 6, "rejected"),
    sent("E1", null, null, 5, 7),
  ];
  const list = [
    { paper: "Paper I", subject: "Economy of Rajasthan" },
    { paper: "Paper I", subject: "Indian History and Culture" },
    { paper: "Paper II", subject: "General Science and Technology" },
    { paper: "Essay", subject: "Essay" },
  ];
  const p = subjectProgress(copies, list);
  equal(
    p.rows.map((r) => [r.subject, r.sent, r.checked, r.average]),
    [
      ["General Science and Technology", 2, 1, 40],
      ["Economy of Rajasthan", 2, 2, 70],
      ["Essay", 1, 0, null],
    ],
  );
  equal(p.untried, [{ paper: "Paper I", subject: "Indian History and Culture" }]);
  equal(p.rows[1].last_at, "2026-12-02T09:00:00Z");
});

Deno.test("a subject's change compares the last three scores once there are five", () => {
  const scores = [4, 5, 6, 7, 8];
  const copies = scores.map((m, i) => ({
    code: `S${i}`,
    kind: "daily" as const,
    status: "checked",
    marks: m,
    max_marks: 10,
    submitted_at: `2026-12-0${i + 1}T05:00:00Z`,
    checked_at: `2026-12-0${i + 1}T09:00:00Z`,
    paper: "Paper I",
    subject: "Economy of Rajasthan",
  }));
  equal(subjectProgress(copies).rows[0].change, 25);
  equal(subjectProgress(copies.slice(0, 4)).rows[0].change, null);
});
