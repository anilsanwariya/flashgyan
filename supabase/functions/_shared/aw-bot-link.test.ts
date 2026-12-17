import {
  checkedCaption,
  inOrder,
  optionData,
  parseOptionData,
  pickCopyFile,
  signAwBot,
  verifyAwBot,
} from "./aw-bot-link.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const ID = "0f8e6c1a-3b2d-4e5f-9a8b-7c6d5e4f3a2b";

Deno.test("a signed call is accepted only with the right token, unchanged and fresh", async () => {
  const now = 1_800_000_000_000;
  const body = JSON.stringify({ at: now, chat_id: 5, action: "targets" });
  const sig = await signAwBot("bot-token", body);
  equal(await verifyAwBot("bot-token", body, sig, now + 1000), true);
  equal(await verifyAwBot("other-token", body, sig, now), false);
  equal(await verifyAwBot("bot-token", body.replace('"chat_id":5', '"chat_id":6'), sig, now), false);
  equal(await verifyAwBot("bot-token", body, sig, now + 6 * 60_000), false);
  equal(await verifyAwBot("bot-token", body, null, now), false);
  equal(await verifyAwBot("", body, sig, now), false);
});

Deno.test("photos, JPG, PNG and PDF files are pages; others are refused", () => {
  equal(pickCopyFile({ message_id: 3, photo: [{ file_id: "s" }, { file_id: "big" }] }), {
    file_id: "big",
    kind: "photo",
    message_id: 3,
  });
  equal(
    pickCopyFile({ message_id: 4, document: { file_id: "d", mime_type: "application/pdf" } }),
    { file_id: "d", kind: "pdf", message_id: 4 },
  );
  equal(
    pickCopyFile({ message_id: 5, document: { file_id: "d", file_name: "copy.PDF" } }),
    { file_id: "d", kind: "pdf", message_id: 5 },
  );
  equal(
    pickCopyFile({ message_id: 6, document: { file_id: "d", mime_type: "image/png" } }),
    { file_id: "d", kind: "png", message_id: 6 },
  );
  equal("error" in pickCopyFile({ message_id: 7, document: { file_id: "d", mime_type: "image/webp" } }), true);
  equal(
    "error" in
      pickCopyFile({ message_id: 8, document: { file_id: "d", mime_type: "image/jpeg", file_size: 6e6 } }),
    true,
  );
});

Deno.test("pages keep the order they were sent in", () => {
  const f = (id: number) => ({ file_id: `f${id}`, kind: "photo" as const, message_id: id });
  equal(inOrder([f(12), f(10), f(11)]).map((x) => x.message_id), [10, 11, 12]);
});

Deno.test("menu buttons round-trip and fit Telegram's 64 bytes", () => {
  for (const target of [
    { kind: "daily" as const, question_id: ID },
    { kind: "test" as const, test_id: ID },
    { kind: "paper" as const },
  ]) {
    const data = optionData({ target, label: "x" });
    equal(data.length <= 64, true);
    equal(parseOptionData(data), target);
  }
  equal(parseOptionData("awc:d:not-a-uuid"), null);
  equal(parseOptionData("awc:x:" + ID), null);
});

Deno.test("long feedback goes after the checked copy, not in its caption", () => {
  const short = checkedCaption({ code: "AW-000001", daily: true, marks: 6, maxMarks: 10, feedback: "Good." });
  equal(short, { caption: "✅ Your answer AW-000001 is checked: 6/10.\n\nGood.", rest: null });
  const long = checkedCaption({
    code: "AW-000002",
    daily: false,
    marks: 98,
    maxMarks: 200,
    feedback: "x".repeat(1200),
  });
  equal(long.caption.includes("answer sheet AW-000002 is checked: 98/200"), true);
  equal(long.rest?.length, 1200);
});
