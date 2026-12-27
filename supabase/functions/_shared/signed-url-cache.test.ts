import {
  MIN_LEFT_MS,
  SIGN_SECONDS,
  clearSignedUrlMemory,
  stableSignedUrls,
  stillGood,
  type SignerClient,
} from "./signed-url-cache.ts";
import { KEEP_BYTES, shrinkPlan } from "./study-image-plan.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const DAY = 24 * 3600 * 1000;
const NOW = Date.UTC(2026, 11, 27);

// Just enough of supabase-js: bot_settings reads/writes and storage signing.
function fakeClient(kept: Record<string, unknown> = {}) {
  const rows = new Map(Object.entries(kept));
  const signed: string[][] = [];
  let n = 0;
  const client: SignerClient = {
    from: () => ({
      select: () => ({
        in: (_c: string, keys: string[]) =>
          Promise.resolve({
            data: keys.filter((k) => rows.has(k)).map((k) => ({ key: k, value: rows.get(k) })),
            error: null,
          }),
      }),
      upsert: (list: unknown) => {
        for (const r of list as { key: string; value: unknown }[]) rows.set(r.key, r.value);
        return Promise.resolve({ error: null });
      },
    }),
    storage: {
      from: () => ({
        createSignedUrls: (paths: string[], seconds: number) => {
          equal(seconds, SIGN_SECONDS);
          signed.push(paths);
          return Promise.resolve({
            data: paths.map((p) => ({
              path: p,
              signedUrl: `https://s/${p}?t=${++n}`,
              error: null,
            })),
            error: null,
          });
        },
      }),
    },
  };
  return { client, rows, signed };
}

Deno.test("an image keeps the same link across requests", async () => {
  clearSignedUrlMemory();
  const { client, signed } = fakeClient();
  const a = await stableSignedUrls(client, "flashcard-images", ["c1/1.jpg", "c2/2.jpg"], NOW);
  const b = await stableSignedUrls(client, "flashcard-images", ["c1/1.jpg"], NOW + DAY);
  equal(b.get("c1/1.jpg"), a.get("c1/1.jpg"));
  equal(signed, [["c1/1.jpg", "c2/2.jpg"]]);
});

Deno.test("links kept by another server instance are reused", async () => {
  clearSignedUrlMemory();
  const { client, signed } = fakeClient({
    "img_url:flashcard-images/c1/1.jpg": { url: "https://s/kept", until: NOW + 20 * DAY },
  });
  const out = await stableSignedUrls(client, "flashcard-images", ["c1/1.jpg"], NOW);
  equal(out.get("c1/1.jpg"), "https://s/kept");
  equal(signed.length, 0);
});

Deno.test("a link with under 7 days left is signed again", async () => {
  clearSignedUrlMemory();
  const { client, rows } = fakeClient({
    "img_url:flashcard-images/c1/1.jpg": { url: "https://s/old", until: NOW + 6 * DAY },
  });
  const out = await stableSignedUrls(client, "flashcard-images", ["c1/1.jpg"], NOW);
  equal(out.get("c1/1.jpg") !== "https://s/old", true);
  equal(
    (rows.get("img_url:flashcard-images/c1/1.jpg") as { until: number }).until,
    NOW + SIGN_SECONDS * 1000,
  );
});

Deno.test("stillGood needs a link with at least 7 days left", () => {
  equal(stillGood({ url: "u", until: NOW + MIN_LEFT_MS }, NOW), true);
  equal(stillGood({ url: "u", until: NOW + MIN_LEFT_MS - 1 }, NOW), false);
  equal(stillGood(null, NOW), false);
});

Deno.test("shrinkPlan keeps small images and GIFs, scales large ones", () => {
  equal(shrinkPlan({ type: "image/png", bytes: KEEP_BYTES, w: 800, h: 600 }), "keep");
  equal(shrinkPlan({ type: "image/gif", bytes: 5e6, w: 4000, h: 3000 }), "keep");
  equal(shrinkPlan({ type: "image/jpeg", bytes: 4e6, w: 4000, h: 3000 }), { w: 1600, h: 1200 });
  // Small in pixels but heavy: re-encoded at the same size.
  equal(shrinkPlan({ type: "image/png", bytes: 900_000, w: 1000, h: 800 }), { w: 1000, h: 800 });
  equal(shrinkPlan({ type: "image/jpeg", bytes: 3e6, w: 3000, h: 6000 }, 2000), {
    w: 1000,
    h: 2000,
  });
});
