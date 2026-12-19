import {
  KB_MAX_AGE_MS,
  kbFresh,
  kbSign,
  kbSignatureValid,
  parseKbMains,
  parseKbSearch,
  parseKbTopic,
  toEmbedding,
  toKbMainsAnswer,
  toKbMatch,
  toKbTopic,
} from "../../../src/lib/kb-bridge.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

Deno.test("a signature matches the documented HMAC-SHA256 of the raw body", async () => {
  // RFC 4231 test case 2.
  equal(
    await kbSign("Jefe", "what do ya want for nothing?"),
    "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
  );
});

Deno.test("only the right secret over the exact body passes", async () => {
  const body = JSON.stringify({ query: "Chambal", ts: 1 });
  const sig = await kbSign("s3cret", body);
  equal(await kbSignatureValid("s3cret", body, sig), true);
  equal(await kbSignatureValid("s3cret", body, sig.toUpperCase()), true);
  equal(await kbSignatureValid("other", body, sig), false);
  equal(await kbSignatureValid("s3cret", body.replace("Chambal", "Luni"), sig), false);
  equal(await kbSignatureValid("s3cret", body, null), false);
  equal(await kbSignatureValid("", body, sig), false);
  equal(await kbSignatureValid("s3cret", body, sig.slice(1)), false);
});

Deno.test("a request more than five minutes old or ahead is refused", () => {
  const now = 1_800_000_000_000;
  equal(kbFresh(now, now), true);
  equal(kbFresh(now - KB_MAX_AGE_MS, now), true);
  equal(kbFresh(now - KB_MAX_AGE_MS - 1, now), false);
  equal(kbFresh(now + KB_MAX_AGE_MS + 1, now), false);
  equal(kbFresh(String(now), now), false);
  equal(kbFresh(undefined, now), false);
});

Deno.test("search bodies are checked", () => {
  equal(parseKbSearch({ query: "  Chambal river " }), {
    query: "Chambal river",
    english: null,
    subjects: [],
    limit: 8,
  });
  equal(parseKbSearch({ query: "चंबल", english: "Chambal", subjects: ["Geography"], limit: 12 }), {
    query: "चंबल",
    english: "Chambal",
    subjects: ["Geography"],
    limit: 12,
  });
  equal(parseKbSearch({ query: "Chambal", english: "Chambal" }), {
    query: "Chambal",
    english: null,
    subjects: [],
    limit: 8,
  });
  equal(typeof parseKbSearch({}), "string");
  equal(typeof parseKbSearch({ query: "x".repeat(2001) }), "string");
  equal(typeof parseKbSearch({ query: "x", limit: 13 }), "string");
  equal(typeof parseKbSearch({ query: "x", limit: 2.5 }), "string");
  equal(typeof parseKbSearch({ query: "x", subjects: "Geography" }), "string");
  equal(typeof parseKbSearch({ query: "x", subjects: [""] }), "string");
});

Deno.test("topic bodies are checked", () => {
  equal(parseKbTopic({ text: " An answer " }), { text: "An answer" });
  equal(typeof parseKbTopic({ text: "" }), "string");
});

Deno.test("matches carry the passage and scores, not database internals", () => {
  equal(
    toKbMatch({
      id: "c1",
      title: "Deck",
      subject: "Geography",
      topic: null,
      medium: "Hindi",
      content: "Text",
      source_file: "NCERT Class 9",
      source: "NCERT",
      vector_score: 0.712345,
      keyword_score: 0,
      similarity: 0.742345,
    }),
    {
      id: "c1",
      text: "Text",
      title: "NCERT Class 9",
      source: "NCERT",
      subject: "Geography",
      topic: null,
      language: "Hindi",
      score: 0.7423,
      vector: 0.7123,
      keyword: 0,
    },
  );
});

Deno.test("a far syllabus topic is no topic", () => {
  const t = {
    id: "p1u1.0.4",
    unit_id: "p1u1",
    paper: "I",
    unit_title: "History of Rajasthan",
    part: "A",
    topic: "Forts",
    similarity: 0.61,
  };
  equal(toKbTopic(t)?.title, "Forts");
  equal(toKbTopic({ ...t, similarity: 0.49 }), null);
  equal(toKbTopic(null), null);
  equal(toKbTopic({ ...t, id: "" }), null);
});

Deno.test("Mains export bodies are checked", () => {
  equal(parseKbMains({ kind: "answers" }), { kind: "answers", after: null, limit: 50 });
  equal(
    parseKbMains({ kind: "blueprints", after: "0b6f0d4e-3c1a-4c55-9a51-2f0e7d1c9a10", limit: 10 }),
    { kind: "blueprints", after: "0b6f0d4e-3c1a-4c55-9a51-2f0e7d1c9a10", limit: 10 },
  );
  equal(typeof parseKbMains({ kind: "students" }), "string");
  equal(typeof parseKbMains({ kind: "answers", after: "1 OR 1=1" }), "string");
  equal(typeof parseKbMains({ kind: "answers", limit: 51 }), "string");
});

Deno.test("exported answers carry their embedding as numbers", () => {
  const a = toKbMainsAnswer({
    id: "x",
    question: "Q",
    answer: "A",
    marks: 10,
    directive: "explain",
    year: 2023,
    holdout: false,
    embedding: "[0.5,-0.25]",
    analysis_error: "secret note",
  });
  equal(a.embedding, [0.5, -0.25]);
  equal(a.year, 2023);
  equal("analysis_error" in a, false);
  equal(toEmbedding("not a vector"), null);
  equal(toEmbedding(null), null);
});
