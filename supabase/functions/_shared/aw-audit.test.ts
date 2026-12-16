import {
  AUDIT_SYSTEM,
  auditMessages,
  auditProblem,
  parseAudit,
} from "../../../src/lib/aw-audit.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
const now = new Date("2026-12-15T12:00:00Z");

Deno.test("a clean audit reads as ok", () => {
  const a = parseAudit(
    '```json\n{"finding":"ok","thoroughness":8,"pages":3,"pages_marked":3,"marks":"fair","concerns":[],"summary":"Careful checking."}\n```',
    now,
  );
  equal(a?.finding, "ok");
  equal(a?.thoroughness, 8);
  equal(a?.pages_marked, 3);
});

Deno.test("concerns or marks out of line always ask the mentor to look", () => {
  equal(
    parseAudit(
      '{"finding":"ok","thoroughness":6,"pages":2,"pages_marked":2,"marks":"high","concerns":[]}',
      now,
    )?.finding,
    "review",
  );
  equal(
    parseAudit(
      '{"finding":"ok","thoroughness":6,"pages":2,"pages_marked":1,"marks":"fair","concerns":["Page 2 has no comments"]}',
      now,
    )?.finding,
    "review",
  );
});

Deno.test("bad replies are refused and numbers kept in range", () => {
  equal(parseAudit("not json", now), null);
  equal(parseAudit('{"finding":"maybe","thoroughness":5}', now), null);
  const a = parseAudit(
    '{"finding":"ok","thoroughness":14,"pages":2,"pages_marked":9,"marks":"odd"}',
    now,
  );
  equal([a?.thoroughness, a?.pages_marked, a?.marks], [10, 2, "unsure"]);
});

Deno.test("the system prompt is the same for every copy; details go in the user message", () => {
  const m1 = auditMessages({
    kind: "daily",
    question: "Q1",
    marks: 5,
    maxMarks: 10,
    feedback: "Good",
  });
  const m2 = auditMessages({ kind: "paper", question: "", marks: 80, maxMarks: 200, feedback: "" });
  equal(m1[0].content === AUDIT_SYSTEM && m2[0].content === AUDIT_SYSTEM, true);
  equal(m1[1].content.includes("Marks given: 5 out of 10"), true);
  equal(m2[1].content.includes("(none)"), true);
});

Deno.test("only copies waiting for approval, with a checked file, on plans with the audit", () => {
  const ok = { status: "review", planHasAudit: true, hasChecked: true, bytes: 100, maxBytes: 1000 };
  equal(auditProblem(ok), null);
  equal(
    auditProblem({ ...ok, planHasAudit: false }),
    "This student's plan doesn't include the AI audit.",
  );
  equal(
    auditProblem({ ...ok, status: "checking" }),
    "Only copies waiting for approval are audited.",
  );
  equal(auditProblem({ ...ok, bytes: 5000 }), "This checked copy is too large for the AI audit.");
});
