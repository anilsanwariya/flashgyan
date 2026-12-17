import {
  CHAT_DAYS,
  canRate,
  chatClosesAt,
  chatNotice,
  chatOpen,
  partsProblem,
  partsText,
  ratingSummary,
  totalQuestions,
} from "../../../src/lib/aw-copy-rules.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

Deno.test("files' question counts add up and are checked", () => {
  const parts = [
    { pages: 2, questions: 1 },
    { pages: 1, questions: 0 },
    { pages: 4, questions: 2 },
  ];
  equal(totalQuestions(parts), 3);
  equal(partsProblem(parts, { pages: 7, maxQuestions: 3 }), null);
  equal(
    partsProblem(parts, { pages: 7, maxQuestions: 2 }),
    "That's 3 questions, and you have 2 left today.",
  );
  equal(
    partsProblem(parts, { pages: 6, maxQuestions: 5 }),
    "The pages don't match the files. Please send again.",
  );
  equal(
    partsProblem([{ pages: 1, questions: 0 }], { pages: 1, maxQuestions: 5 }),
    "The first file must start a question.",
  );
  equal(
    partsProblem([{ pages: 1, questions: 11 }], { pages: 1, maxQuestions: 20 }),
    "A file can hold 0 to 10 questions.",
  );
  equal(
    partsProblem([{ pages: 0, questions: 1 }], { pages: 0, maxQuestions: 5 }),
    "Every file needs at least one page.",
  );
  equal(partsProblem([], { pages: 1, maxQuestions: 5 }), "Add at least one photo or PDF.");
});

Deno.test("the evaluator sees which pages hold which questions", () => {
  equal(
    partsText([
      { pages: 2, questions: 1 },
      { pages: 1, questions: 0 },
      { pages: 4, questions: 2 },
    ]),
    "Pages 1–2: 1 question · Page 3: continues · Pages 4–7: 2 questions",
  );
});

Deno.test("a copy's chat runs from sending until two weeks after checking", () => {
  const now = new Date("2026-12-17T10:00:00Z");
  equal(chatOpen({ status: "draft", checked_at: null }, now), false);
  equal(chatOpen({ status: "rejected", checked_at: null }, now), false);
  equal(chatOpen({ status: "submitted", checked_at: null }, now), true);
  equal(chatOpen({ status: "review", checked_at: null }, now), true);
  const checked = { status: "checked", checked_at: "2026-12-10T10:00:00Z" };
  equal(chatOpen(checked, now), true);
  equal(chatClosesAt(checked)?.toISOString(), "2026-12-24T10:00:00.000Z");
  equal(
    chatOpen(checked, new Date(Date.parse(checked.checked_at) + CHAT_DAYS * 86_400_000)),
    false,
  );
});

Deno.test("the Telegram note quotes the message and links back", () => {
  const long = "a".repeat(700);
  const text = chatNotice("AW-000123", "Priya", long, "https://www.flashgyan.com/answer-writing");
  equal(text.startsWith("💬 Priya wrote about AW-000123:"), true);
  equal(text.includes(`${"a".repeat(600)}…`), true);
  equal(text.includes("a".repeat(601)), false);
  equal(text.endsWith("Reply on the website: https://www.flashgyan.com/answer-writing"), true);
});

Deno.test("ratings are open for a week after checking and average to one decimal", () => {
  const now = new Date("2026-12-17T10:00:00Z");
  equal(canRate({ status: "review", checked_at: null }, now), false);
  equal(canRate({ status: "checked", checked_at: "2026-12-12T10:00:00Z" }, now), true);
  equal(canRate({ status: "checked", checked_at: "2026-12-10T09:59:00Z" }, now), false);
  equal(ratingSummary([]), { average: null, count: 0 });
  equal(ratingSummary([5, 4, 4]), { average: 4.3, count: 3 });
  equal(ratingSummary([1, 2]), { average: 1.5, count: 2 });
});
