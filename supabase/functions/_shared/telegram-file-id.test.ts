import { fileIdCache, sendBotMessage, sentFileId } from "./telegram.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

type Call = { method: string; body: Record<string, unknown> };

// Stands in for Telegram's API while fn runs.
async function withTelegram(
  reply: (c: Call) => { status?: number; json: unknown },
  fn: (calls: Call[]) => Promise<void>,
) {
  const calls: Call[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = ((url: string, init: { body: string }) => {
    const c = { method: String(url).split("/").pop()!, body: JSON.parse(init.body) };
    calls.push(c);
    const r = reply(c);
    return Promise.resolve(new Response(JSON.stringify(r.json), { status: r.status ?? 200 }));
  }) as typeof fetch;
  try {
    await fn(calls);
  } finally {
    globalThis.fetch = real;
  }
}

function memoryStore() {
  const rows = new Map<string, unknown>();
  const cache = fileIdCache(
    (k) => Promise.resolve(rows.get(k) ?? null),
    (k, v) => {
      if (v === null) rows.delete(k);
      else rows.set(k, v);
      return Promise.resolve();
    },
  );
  return { rows, cache };
}

const LINK = "https://x.supabase.co/storage/v1/object/public/bot-media/a.pdf";

Deno.test("sentFileId takes the largest photo and the document's id", () => {
  equal(sentFileId({ photo: [{ file_id: "s" }, { file_id: "L" }] }, "photo"), "L");
  equal(sentFileId({ document: { file_id: "D" } }, "document"), "D");
  equal(sentFileId(null, "photo"), null);
});

Deno.test("a file is sent by link once, then as Telegram's own copy", async () => {
  await withTelegram(
    () => ({ json: { ok: true, result: { document: { file_id: "FILE1" } } } }),
    async (calls) => {
      const { rows, cache } = memoryStore();
      const msg = { text: "Notes", mediaUrl: LINK, mediaType: "document" as const };
      for (const chat of [1, 2, 3]) {
        equal((await sendBotMessage("T", chat, msg, true, cache)).ok, true);
      }
      equal(
        calls.map((c) => c.body.document),
        [LINK, "FILE1", "FILE1"],
      );
      equal(rows.get(`tg_file:${LINK}`), "FILE1");
    },
  );
});

Deno.test("an id kept by an earlier run is reused", async () => {
  await withTelegram(
    () => ({ json: { ok: true, result: {} } }),
    async (calls) => {
      const { rows, cache } = memoryStore();
      rows.set(`tg_file:${LINK}`, "OLD");
      await sendBotMessage("T", 1, { text: "", mediaUrl: LINK, mediaType: "photo" }, true, cache);
      equal(calls[0].method, "sendPhoto");
      equal(calls[0].body.photo, "OLD");
    },
  );
});

Deno.test("a kept id Telegram rejects falls back to the link", async () => {
  await withTelegram(
    (c) =>
      c.body.document === "BAD"
        ? { status: 400, json: { ok: false, description: "Bad Request: wrong file identifier" } }
        : { json: { ok: true, result: { document: { file_id: "NEW" } } } },
    async (calls) => {
      const { rows, cache } = memoryStore();
      rows.set(`tg_file:${LINK}`, "BAD");
      const msg = { text: "", mediaUrl: LINK, mediaType: "document" as const };
      equal((await sendBotMessage("T", 1, msg, true, cache)).ok, true);
      equal(
        calls.map((c) => c.body.document),
        ["BAD", LINK],
      );
      equal(rows.get(`tg_file:${LINK}`), "NEW");
    },
  );
});

Deno.test("without a cache the link is sent every time, as before", async () => {
  await withTelegram(
    () => ({ json: { ok: true, result: { document: { file_id: "X" } } } }),
    async (calls) => {
      const msg = { text: "", mediaUrl: LINK, mediaType: "document" as const };
      await sendBotMessage("T", 1, msg);
      await sendBotMessage("T", 2, msg);
      equal(
        calls.map((c) => c.body.document),
        [LINK, LINK],
      );
    },
  );
});
