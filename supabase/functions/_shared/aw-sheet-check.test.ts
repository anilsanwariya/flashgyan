import {
  parseSheet,
  sheetMessages,
  SHEET_SYSTEM,
  unknownMarks,
} from "../../../src/lib/aw-sheet-check.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const now = new Date("2026-12-16T10:00:00Z");
const reply = (o: unknown) => "```json\n" + JSON.stringify(o) + "\n```";

Deno.test("the system prompt is the same for every sheet", () => {
  const a = sheetMessages({ withPaper: true, maxMarks: 200, title: "Test 1" });
  const b = sheetMessages({ withPaper: false, maxMarks: null, title: "" });
  equal(a[0], { role: "system", content: SHEET_SYSTEM });
  equal(b[0], a[0]);
  equal(a[1].content.includes("question paper first"), true);
  equal(a[1].content.includes("out of 200 marks"), true);
  equal(b[1].content.includes("no separate question paper"), true);
});

Deno.test("totals are worked out here, in half marks, within each question's marks", () => {
  const p = parseSheet(
    reply({
      pages: 12,
      language: "Hindi",
      questions: [
        { number: "1", question: "A", out_of: 10, suggested: 6.3, comment: "ok", missing: ["x"] },
        { number: "2", question: "B", out_of: 5, suggested: 9, comment: "too high" },
        { number: "3", question: "C", out_of: 20, suggested: 7, attempted: false, missing: ["y"] },
      ],
      strengths: ["s"],
      improve: ["i1", "i2", "i3", "i4", "i5"],
      summary: "Fine.",
    }),
    { maxMarks: null, withPaper: false },
    now,
  )!;
  equal(
    p.questions.map((q) => [q.suggested, q.out_of, q.missing.length]),
    [
      [6.5, 10, 1],
      [5, 5, 0],
      [0, 20, 0],
    ],
  );
  equal(p.awarded, 11.5);
  equal(p.out_of, 35);
  equal(p.language, "Hindi");
  equal(p.improve.length, 4);
  equal(p.at, now.toISOString());
});

Deno.test("the test's marks are the total; unknown marks leave it open", () => {
  const qs = [
    { number: "1", out_of: null, suggested: 8 },
    { number: "2", out_of: 10, suggested: 4 },
  ];
  const withTest = parseSheet(reply({ questions: qs }), { maxMarks: 200, withPaper: true })!;
  equal(withTest.out_of, 200);
  equal(withTest.awarded, 12);
  equal(unknownMarks(withTest), 1);
  const open = parseSheet(reply({ questions: qs }), { maxMarks: null, withPaper: false })!;
  equal(open.out_of, null);
});

Deno.test("an unreadable reply, or one with nothing answered, is rejected", () => {
  equal(parseSheet("no json here", { maxMarks: null, withPaper: false }), null);
  equal(parseSheet(reply({ questions: "x" }), { maxMarks: null, withPaper: false }), null);
  equal(
    parseSheet(reply({ questions: [{ number: "1", attempted: false }] }), {
      maxMarks: null,
      withPaper: false,
    }),
    null,
  );
});
