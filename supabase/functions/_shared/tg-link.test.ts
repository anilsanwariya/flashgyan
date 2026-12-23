import {
  LINK_CODE_PREFIX,
  STUDENT_COLUMNS,
  claimLinkCode,
  hasTelegramOnlyAccount,
  linkAccountLabel,
  linkChoiceData,
  linkCodeValid,
  linkConfirmText,
  linkTelegram,
  maskEmail,
  parseLinkChoice,
  peekLinkCode,
  placeholderEmail,
} from "./tg-link.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

type Row = Record<string, unknown>;

// Just enough of supabase-js for linkTelegram: profiles, auth users, deletes.
function fakeDb(profiles: Row[], users: Record<string, string>, missing: string[] = []) {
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
            if (missing.includes(table))
              return Promise.resolve({
                error: { code: "PGRST205", message: "not in the schema cache" },
              });
            moved.push(`${table}.${k}:${v}->${row[k]}`);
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
  equal(
    db.moved,
    STUDENT_COLUMNS.map(([t, c]) => `${t}.${c}:tg->web`),
  );
  equal(db.moved.includes("aw_calls.user_id:tg->web"), true);
  equal(db.moved.includes("aw_reevals.user_id:tg->web"), true);
  equal(db.moved.includes("aw_messages.sender_id:tg->web"), true);
});

Deno.test("a merge skips student tables whose migration hasn't run", async () => {
  const db = fakeDb(
    [{ telegram_id: 1, user_id: "tg" }],
    { tg: placeholderEmail(1), web: "a@b.com" },
    ["aw_ratings", "aw_chat_seen"],
  );
  equal(await linkTelegram(db, 1, "web"), "merged");
  equal(
    db.moved.some((m) => m.startsWith("aw_ratings")),
    false,
  );
  equal(db.moved.includes("aw_copies.user_id:tg->web"), true);
});

Deno.test("knows a Telegram-only account from a real one", async () => {
  const users = { tg: placeholderEmail(1), web: "a@b.com" };
  equal(await hasTelegramOnlyAccount(fakeDb([{ telegram_id: 1, user_id: "tg" }], users), 1), true);
  equal(
    await hasTelegramOnlyAccount(fakeDb([{ telegram_id: 1, user_id: "web" }], users), 1),
    false,
  );
  equal(await hasTelegramOnlyAccount(fakeDb([{ telegram_id: 1, user_id: null }], users), 1), false);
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

// ---------- Confirming a link from the bot ----------

// bot_settings rows, for peeking at and claiming link codes.
function codeDb(rows: Row[]) {
  return {
    rows,
    from() {
      let key = "";
      const q = {
        select: () => q,
        eq: (_k: string, v: string) => ((key = v), q),
        maybeSingle: () => Promise.resolve({ data: rows.find((r) => r.key === key) ?? null }),
        delete: () => ({
          eq: (_k: string, v: string) => ({
            select: () => {
              const i = rows.findIndex((r) => r.key === v);
              const gone = i >= 0 ? rows.splice(i, 1) : [];
              return Promise.resolve({ data: gone, error: null });
            },
          }),
        }),
      };
      return q;
    },
  };
}

const CODE = "abcdEFGH1234abcdEFGH1234";
const later = () => new Date(Date.now() + 60_000).toISOString();
const earlier = () => new Date(Date.now() - 60_000).toISOString();

Deno.test("peeking at a code leaves it usable; claiming uses it up once", async () => {
  const db = codeDb([
    { key: `${LINK_CODE_PREFIX}${CODE}`, value: { user_id: "web", expires_at: later() } },
  ]);
  equal((await peekLinkCode(db, CODE))?.user_id, "web");
  equal(db.rows.length, 1);
  equal((await claimLinkCode(db, CODE))?.user_id, "web");
  equal(await claimLinkCode(db, CODE), null);
  equal(await peekLinkCode(db, CODE), null);
});

Deno.test("an expired or malformed code links nobody", async () => {
  const db = codeDb([
    { key: `${LINK_CODE_PREFIX}${CODE}`, value: { user_id: "web", expires_at: earlier() } },
  ]);
  equal(await peekLinkCode(db, CODE), null);
  equal(await claimLinkCode(db, CODE), null);
  equal(linkCodeValid({ user_id: "web" }), false);
  equal(linkCodeValid(null), false);
  equal(linkCodeValid({ user_id: "web", expires_at: later() }), true);
});

Deno.test("names the account without giving its address away", () => {
  equal(maskEmail("student@gmail.com"), "s•••@gmail.com");
  equal(maskEmail("bad"), "•••");
  equal(linkAccountLabel("student@gmail.com"), "s•••@gmail.com");
  equal(linkAccountLabel(placeholderEmail(5), "Asha Verma"), "Asha's FlashGyan account");
  equal(linkAccountLabel(null, null), "a FlashGyan account");
});

Deno.test("asks before linking, and says what a merge moves", () => {
  const plain = linkConfirmText("s•••@gmail.com", false);
  equal(plain.includes("s•••@gmail.com"), true);
  equal(plain.includes("If someone sent you this link, tap No."), true);
  equal(plain.includes("will move"), false);
  equal(linkConfirmText("s•••@gmail.com", true).includes("will move to that account"), true);
});

Deno.test("reads the Yes and No buttons", () => {
  equal(parseLinkChoice(linkChoiceData(CODE)), { yes: true, code: CODE });
  equal(parseLinkChoice(linkChoiceData(null)), { yes: false });
  equal(parseLinkChoice("lk:short"), null);
  equal(parseLinkChoice("lk:../../x"), null);
  equal(parseLinkChoice("awc_menu"), null);
  equal(new TextEncoder().encode(linkChoiceData("a".repeat(61))).length <= 64, true);
});
