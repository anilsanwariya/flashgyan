import {
  addSnippet,
  snippetLabel,
  snippetScope,
  snippetsFor,
  type Snippet,
} from "../../../src/lib/aw-feedback.ts";

function equal(actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`Expected ${b}, got ${a}`);
}

const s = (id: string, over: Partial<Snippet> = {}): Snippet => ({
  id,
  owner_id: null,
  body: id,
  paper: null,
  subject: null,
  position: 0,
  ...over,
});

Deno.test("comments that fit a copy, most specific first and own before team", () => {
  const list = [
    s("general"),
    s("own general", { owner_id: "u" }),
    s("paper 1", { paper: "Paper I" }),
    s("paper 2", { paper: "Paper II" }),
    s("history", { paper: "Paper I", subject: "History" }),
    s("geography", { paper: "Paper I", subject: "Geography" }),
    s("own history", { paper: "Paper I", subject: "History", owner_id: "u", position: 5 }),
  ];
  equal(
    snippetsFor(list, { paper: "Paper I", subject: "History" }).map((x) => x.id),
    ["own history", "history", "paper 1", "own general", "general"],
  );
  // Whole paper or no paper: only its paper's and general ones.
  equal(
    snippetsFor(list, { paper: "Paper II", subject: null }).map((x) => x.id),
    ["paper 2", "own general", "general"],
  );
  equal(
    snippetsFor(list, { paper: null, subject: null }).map((x) => x.id),
    ["own general", "general"],
  );
});

Deno.test("team comments keep their order", () => {
  equal(
    snippetsFor([s("b", { position: 2 }), s("a", { position: 1 })], {
      paper: null,
      subject: null,
    }).map((x) => x.id),
    ["a", "b"],
  );
});

Deno.test("adding a comment to the feedback", () => {
  equal(addSnippet("", "  Good intro. "), "Good intro.");
  equal(addSnippet("Good intro.\n\n", "Add data."), "Good intro.\nAdd data.");
  // Not twice in a row.
  equal(addSnippet("Good intro.\nAdd data.", "Add data."), "Good intro.\nAdd data.");
  equal(addSnippet("x", "   "), "x");
  equal(addSnippet("abc", "def", 5), "abc\nd");
});

Deno.test("chip labels and where a comment shows", () => {
  equal(snippetLabel("Short one"), "Short one");
  equal(snippetLabel("First line\nsecond line"), "First line");
  equal(
    snippetLabel("Add a relevant Rajasthan example or recent data to support the point"),
    "Add a relevant Rajasthan example or recent data…",
  );
  equal(snippetScope({ paper: null, subject: null }), "Any paper");
  equal(snippetScope({ paper: "Paper I", subject: null }), "Paper I");
  equal(snippetScope({ paper: "Paper I", subject: "History" }), "Paper I · History");
});
