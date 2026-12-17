import { hasModel, modelListStart, modelVisible } from "../../../src/lib/aw-model.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

Deno.test("a model answer shows after sending, or once the day has ended", () => {
  const today = "2026-12-16";
  equal(modelVisible({ day: today, today, sent: false }), false);
  equal(modelVisible({ day: today, today, sent: true }), true);
  equal(modelVisible({ day: "2026-12-15", today, sent: false }), true);
  // A question set for a later day stays hidden even if somehow sent early.
  equal(modelVisible({ day: "2026-12-17", today, sent: false }), false);
});

Deno.test("a model answer needs text or a file", () => {
  equal(hasModel(null), false);
  equal(hasModel({ text: "  ", path: null, type: null }), false);
  equal(hasModel({ text: "Intro…", path: null, type: null }), true);
  equal(hasModel({ text: "", path: "questions/x.pdf", type: "pdf" }), true);
});

Deno.test("the list covers the last 30 days, across months and years", () => {
  equal(modelListStart("2026-12-16"), "2026-11-17");
  equal(modelListStart("2027-01-05", 10), "2026-12-27");
  equal(modelListStart("2026-12-16", 1), "2026-12-16");
});
