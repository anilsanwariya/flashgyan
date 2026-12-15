import { linkTelegram, placeholderEmail } from "./tg-link.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

type Row = Record<string, unknown>;

// Just enough of supabase-js for linkTelegram: profiles, auth users, deletes.
function fakeDb(profiles: Row[], users: Record<string, string>) {
  const deleted: string[] = [];
  const moved: string[] = [];
  const db = {
    deleted,
    moved,
    profiles,
    auth: {
      admin: {
        getUserById: (id: string) =>
          Promise.resolve({ data: { user: users[id] ? { id, email: users[id] } : null } }),
        deleteUser: (id: string) => {
          deleted.push(id);
          return Promise.resolve({ error: null });
        },
      },
    },
    from(table: string) {
      const filters: ((r: Row) => boolean)[] = [];
      const q = {
        select: () => q,
        eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
        neq: (k: string, v: unknown) => (filters.push((r) => r[k] !== v), q),
        maybeSingle: () =>
          Promise.resolve({
            data: profiles.find((r) => filters.every((f) => f(r))) ?? null,
            error: null,
          }),
        update: (row: Row) => ({
          eq: (k: string, v: unknown) => {
            moved.push(`${table}:${v}->${row[k]}`);
            return Promise.resolve({ error: null });
          },
        }),
        upsert: (row: Row) => {
          const found = profiles.find((r) => r.telegram_id === row.telegram_id);
          if (found) Object.assign(found, row);
          else profiles.push({ ...row });
          return Promise.resolve({ error: null });
        },
      };
      return q;
    },
  };
  return db;
}

Deno.test("links an unlinked Telegram user", async () => {
  const db = fakeDb([{ telegram_id: 1, user_id: null }], { web: "a@b.com" });
  equal(await linkTelegram(db, 1, "web"), "linked");
  equal(db.profiles[0].user_id, "web");
});

Deno.test("relinking the same account is a no-op", async () => {
  const db = fakeDb([{ telegram_id: 1, user_id: "web" }], { web: "a@b.com" });
  equal(await linkTelegram(db, 1, "web"), "already_linked");
});

Deno.test("merges a Telegram-only account into the website account", async () => {
  const db = fakeDb([{ telegram_id: 1, user_id: "tg" }], {
    tg: placeholderEmail(1),
    web: "a@b.com",
  });
  equal(await linkTelegram(db, 1, "web"), "merged");
  equal(db.profiles[0].user_id, "web");
  equal(db.deleted, ["tg"]);
  equal(db.moved, ["aw_subscriptions:tg->web", "aw_credits:tg->web", "aw_copies:tg->web"]);
});

Deno.test("never takes a Telegram from another real account", async () => {
  const db = fakeDb([{ telegram_id: 1, user_id: "other" }], { other: "x@y.com", web: "a@b.com" });
  equal(await linkTelegram(db, 1, "web"), "telegram_taken");
  equal(db.profiles[0].user_id, "other");
  equal(db.deleted, []);
});

Deno.test("an account keeps only one Telegram", async () => {
  const db = fakeDb(
    [
      { telegram_id: 1, user_id: null },
      { telegram_id: 2, user_id: "web" },
    ],
    { web: "a@b.com" },
  );
  equal(await linkTelegram(db, 1, "web"), "account_taken");
  equal(db.profiles[0].user_id, null);
});
