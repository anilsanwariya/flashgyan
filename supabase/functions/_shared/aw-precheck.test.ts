import { precheckProblem, questionText, toBase64 } from "../../../src/lib/aw-precheck.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const ok = {
  kind: "daily" as const,
  planHasPrecheck: true,
  questionText: "Discuss the role of X.",
  bytes: 1000,
};

Deno.test("plans with the pre-check; a daily answer needs a typed question", () => {
  equal(precheckProblem(ok), null);
  equal(
    precheckProblem({ ...ok, planHasPrecheck: false }),
    "This student's plan doesn't include the AI pre-check.",
  );
  // Full answer sheets are read with their own questions.
  equal(precheckProblem({ ...ok, kind: "paper", questionText: "" }), null);
  equal(precheckProblem({ ...ok, kind: "test", questionText: "" }), null);
  equal(
    precheckProblem({ ...ok, questionText: "  " })?.startsWith("The question has no typed text"),
    true,
  );
  equal(
    precheckProblem({ ...ok, bytes: 30 * 1024 * 1024 }),
    "This copy is too large for the AI pre-check.",
  );
});

Deno.test("question text joins title and body without repeating", () => {
  equal(
    questionText({ title: "Panchayati Raj", body: "Discuss its role." }),
    "Panchayati Raj\nDiscuss its role.",
  );
  equal(questionText({ title: "Discuss", body: "Discuss its role." }), "Discuss its role.");
  equal(questionText({ title: "Only a title here", body: "" }), "Only a title here");
});

Deno.test("base64 matches the standard encoding, including large files", () => {
  equal(toBase64(new TextEncoder().encode("%PDF-1.7")), "JVBERi0xLjc=");
  const big = new Uint8Array(100_000).map((_, i) => i % 251);
  let plain = "";
  for (const b of big) plain += String.fromCharCode(b);
  equal(toBase64(big) === btoa(plain), true);
});
