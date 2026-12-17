import {
  canAskReeval,
  reasonProblem,
  REEVAL_DAYS,
  reevalDeadline,
  reevalMessage,
  reevalOutcome,
  reevalProblem,
} from "../../../src/lib/aw-reeval.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const checkedAt = "2026-12-10T10:00:00Z";
const copy = { status: "checked", checked_at: checkedAt };

Deno.test("a checked copy can be sent for re-evaluation within the window, once", () => {
  const now = new Date("2026-12-12T10:00:00Z");
  equal(reevalProblem(copy, { asked: false, now }), null);
  equal(canAskReeval(copy, false, now), true);
  equal(
    reevalProblem(copy, { asked: true, now }),
    "You've already asked for a re-evaluation of this copy.",
  );
  equal(
    reevalProblem({ status: "review", checked_at: null }, { asked: false, now }),
    "Only a checked copy can be re-evaluated.",
  );
});

Deno.test("the window closes REEVAL_DAYS after the copy came back", () => {
  equal(reevalDeadline(checkedAt)?.toISOString(), "2026-12-17T10:00:00.000Z");
  equal(REEVAL_DAYS, 7);
  equal(canAskReeval(copy, false, new Date("2026-12-17T09:59:00Z")), true);
  equal(canAskReeval(copy, false, new Date("2026-12-17T10:00:00Z")), false);
  equal(reevalDeadline(null), null);
});

Deno.test("a reason says what and why", () => {
  equal(reasonProblem("unfair")?.startsWith("Say which answer"), true);
  equal(reasonProblem("  Q2 covered all three points asked  "), null);
  equal(reasonProblem("x".repeat(1001)), "Keep it under 1000 characters.");
});

Deno.test("the outcome reads as kept or changed", () => {
  equal(reevalOutcome({ old_marks: 6, new_marks: 6, max_marks: 10 }), "Marks stay at 6 out of 10");
  equal(
    reevalOutcome({ old_marks: 6, new_marks: 7.5, max_marks: 10 }),
    "Marks changed from 6 to 7.5 out of 10",
  );
  equal(reevalOutcome({ old_marks: 6, new_marks: null, max_marks: 10 }), "Waiting for a mentor");
});

Deno.test("the Telegram message has the code, outcome and reply", () => {
  const text = reevalMessage({
    code: "AW-001234",
    old_marks: 6,
    new_marks: 7,
    max_marks: 10,
    reply: " Point 3 was covered on page 2. ",
    newCopy: true,
  });
  equal(
    text,
    "🔁 Re-evaluation of AW-001234\nMarks changed from 6 to 7 out of 10.\n\nMentor's reply: Point 3 was covered on page 2.\n\nThe updated checked copy is below.",
  );
});
