import {
  checkedTime,
  commit,
  markAt,
  type Draft,
  type Mark,
  parseDraft,
  pickSource,
  redo,
  startHistory,
  strokePath,
  thin,
  undo,
} from "../../../src/lib/aw-annotate.ts";

function assertEquals(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function assert(ok: boolean) {
  if (!ok) throw new Error("Assertion failed");
}

const pen = (page: number, points: [number, number][]): Mark => ({
  kind: "pen",
  page,
  color: "red",
  width: 1.6,
  points,
});

Deno.test("thin drops crowded points but keeps both ends", () => {
  const pts: [number, number][] = [
    [0, 0],
    [0.1, 0],
    [0.2, 0],
    [5, 0],
    [5.1, 0],
  ];
  assertEquals(thin(pts), [
    [0, 0],
    [5, 0],
    [5.1, 0],
  ]);
});

Deno.test("strokePath flips y for pdf-lib and draws a dot for one point", () => {
  assertEquals(
    strokePath(
      [
        [1, 2],
        [3, 4],
      ],
      true,
    ),
    "M1 -2 L3 -4",
  );
  assert(strokePath([[1, 2]]).startsWith("M1 2 L1.1 2"));
  assert(
    strokePath([
      [0, 0],
      [2, 2],
      [4, 0],
    ]).includes("Q2 2 3 1"),
  );
});

Deno.test("markAt finds the newest mark on the page under the point", () => {
  const marks: Mark[] = [
    pen(0, [
      [0, 0],
      [10, 0],
    ]),
    pen(1, [
      [0, 0],
      [10, 0],
    ]),
    { kind: "tick", page: 0, color: "green", at: [5, 1], size: 18 },
    { kind: "text", page: 0, color: "red", at: [50, 50], size: 13, text: "Good point" },
  ];
  assertEquals(markAt(marks, 0, [5, 1], 2), 2);
  assertEquals(markAt(marks, 0, [5, 30], 2), -1);
  assertEquals(markAt(marks, 1, [5, 1], 2), 1);
  assertEquals(markAt(marks, 0, [60, 55], 2), 3);
});

Deno.test("undo and redo walk the history", () => {
  let h = startHistory();
  h = commit(h, [pen(0, [[0, 0]])]);
  h = commit(h, [pen(0, [[0, 0]]), pen(0, [[1, 1]])]);
  h = undo(h);
  assertEquals(h.marks.length, 1);
  h = undo(h);
  assertEquals(h.marks.length, 0);
  assertEquals(undo(h), h);
  h = redo(h);
  assertEquals(h.marks.length, 1);
  h = commit(h, []);
  assertEquals(h.undone.length, 0);
});

Deno.test("parseDraft drops broken marks and unreadable drafts", () => {
  assertEquals(parseDraft("nope"), null);
  assertEquals(parseDraft(JSON.stringify({ v: 2, marks: [] })), null);
  const d = parseDraft(
    JSON.stringify({
      v: 1,
      marks: [
        pen(0, [[1, 1]]),
        { kind: "pen", page: 0, color: "pink", width: 1, points: [[1, 1]] },
        { kind: "text", page: 0, color: "red", at: [1, 1], size: 9, text: "" },
      ],
      savedAs: null,
      at: "2026-12-16T00:00:00Z",
    }),
  );
  assertEquals(d?.marks.length, 1);
  assertEquals(d?.base, null);
});

Deno.test("pickSource keeps the newest checking", () => {
  const at = "2026-12-16T10:00:00Z";
  const t = Date.parse(at);
  const older = `checked/AW-001234-${t - 60_000}.pdf`;
  const newer = `checked/AW-001234-${t + 60_000}.pdf`;
  const draft = (over: Partial<Draft>): Draft => ({
    v: 1,
    marks: [pen(0, [[1, 1]])],
    base: null,
    savedAs: null,
    at,
    ...over,
  });
  assertEquals(checkedTime(older), t - 60_000);
  // No checked PDF: the answer with the draft.
  assertEquals(pickSource(draft({}), null).which, "answer");
  assertEquals(pickSource(draft({}), null).marks.length, 1);
  // An unsaved draft newer than the checked upload wins; an older one doesn't.
  assertEquals(pickSource(draft({}), older).which, "answer");
  assertEquals(pickSource(draft({}), newer), { which: "checked", marks: [] });
  // Saved as the current checked PDF: still editable on the answer.
  assertEquals(pickSource(draft({ savedAs: newer }), newer).which, "answer");
  // Replaced since by an upload from a notes app: open that.
  assertEquals(pickSource(draft({ savedAs: older }), newer), { which: "checked", marks: [] });
  // A draft over a checked PDF lasts while that PDF is current.
  assertEquals(pickSource(draft({ base: older }), older).which, "checked");
  assertEquals(pickSource(draft({ base: older }), older).marks.length, 1);
  assertEquals(pickSource(draft({ base: older }), newer).marks.length, 0);
  // Nothing at all: the clean answer.
  assertEquals(pickSource(null, null), { which: "answer", marks: [] });
});
