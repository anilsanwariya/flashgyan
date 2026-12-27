// Signed links for private study images that stay the same for weeks.
//
// A new signed link for every read makes each student's browser download the
// image again on every visit (the link is different, so nothing is reused),
// and the homepage demo did that for every visitor. Here one link per image is
// signed for 30 days and handed out again while at least 7 days remain, so
// browsers and Supabase's CDN keep serving the copy they already have.
// Kept in memory and in bot_settings (img_url:<bucket>/<path>), which only the
// service role can read, so the buckets stay private.

export const SIGN_SECONDS = 30 * 24 * 3600;
// Every link handed out still works for at least this long (as before: 7 days).
export const MIN_LEFT_MS = 7 * 24 * 3600 * 1000;
const KEY_CHUNK = 50;
const SIGN_CHUNK = 100;

type Entry = { url: string; until: number };
type Row = { key: string; value: unknown };

// Only the calls used here, so tests can pass a small fake.
export type SignerClient = {
  from(table: string): {
    select(cols: string): {
      in(col: string, values: string[]): PromiseLike<{ data: unknown; error: unknown }>;
    };
    upsert(rows: unknown): PromiseLike<{ error: unknown }>;
  };
  storage: {
    from(bucket: string): {
      createSignedUrls(
        paths: string[],
        seconds: number,
      ): Promise<{
        data: { path: string | null; signedUrl: string; error: string | null }[] | null;
        error: unknown;
      }>;
    };
  };
};

const mem = new Map<string, Entry>();
const keyOf = (bucket: string, path: string) => `img_url:${bucket}/${path}`;

export function stillGood(e: unknown, now: number): e is Entry {
  const v = e as Entry | null;
  return (
    !!v && typeof v.url === "string" && typeof v.until === "number" && v.until - now >= MIN_LEFT_MS
  );
}

// For tests.
export function clearSignedUrlMemory() {
  mem.clear();
}

// Signed links for the paths (missing ones are left out of the map).
export async function stableSignedUrls(
  client: SignerClient,
  bucket: string,
  paths: string[],
  now = Date.now(),
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const want = [...new Set(paths.filter(Boolean))];
  let missing: string[] = [];
  for (const p of want) {
    const e = mem.get(keyOf(bucket, p));
    if (stillGood(e, now)) out.set(p, e.url);
    else missing.push(p);
  }
  if (missing.length === 0) return out;

  // Links kept by earlier requests (other server instances included).
  for (let i = 0; i < missing.length; i += KEY_CHUNK) {
    const keys = missing.slice(i, i + KEY_CHUNK).map((p) => keyOf(bucket, p));
    const { data, error } = await client.from("bot_settings").select("key, value").in("key", keys);
    if (error) break; // Sign them all below.
    for (const row of (data ?? []) as Row[]) {
      if (!stillGood(row.value, now)) continue;
      mem.set(row.key, row.value);
      out.set(row.key.slice(`img_url:${bucket}/`.length), row.value.url);
    }
  }
  missing = missing.filter((p) => !out.has(p));

  const fresh: Row[] = [];
  const until = now + SIGN_SECONDS * 1000;
  for (let i = 0; i < missing.length; i += SIGN_CHUNK) {
    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUrls(missing.slice(i, i + SIGN_CHUNK), SIGN_SECONDS);
    if (error || !data) continue;
    for (const s of data) {
      if (!s.path || s.error || !s.signedUrl) continue;
      const entry = { url: s.signedUrl, until };
      mem.set(keyOf(bucket, s.path), entry);
      out.set(s.path, s.signedUrl);
      fresh.push({ key: keyOf(bucket, s.path), value: entry });
    }
  }
  if (fresh.length) {
    const { error } = await client
      .from("bot_settings")
      .upsert(fresh.map((r) => ({ ...r, updated_at: new Date(now).toISOString() })));
    if (error) console.error("signed url cache", (error as { message?: string }).message);
  }
  return out;
}
