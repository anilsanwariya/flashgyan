// Linking a Telegram profile to a website account (Supabase Auth user).
// Shared by the website's server functions and the Telegram bot, so both apply
// the same rules. No imports: the caller passes its own service-role client.

// Columns that hold a student's account: when a Telegram-only account is merged
// into a website account, these rows move over before the Telegram-only account
// is deleted (deleting it would delete them). Add each new student table here.
// aw_reminders and aw_reminder_prefs are left to go with the account: they are
// only sent-reminder markers and settings, and the website account may have its own.
export const STUDENT_COLUMNS: [table: string, column: string][] = [
  ["aw_subscriptions", "user_id"],
  ["aw_credits", "user_id"],
  ["aw_calls", "user_id"],
  ["aw_copies", "user_id"],
  ["aw_reevals", "user_id"],
  ["aw_ratings", "user_id"],
  ["aw_chat_seen", "user_id"],
  ["aw_messages", "sender_id"],
];

// A table whose migration hasn't run yet has nothing to move.
const isMissingTable = (e: { code?: string; message?: string }) =>
  e.code === "42P01" ||
  e.code === "PGRST205" ||
  /does not exist|schema cache/i.test(e.message ?? "");

// Telegram-only accounts get this kind of address; no mail is ever sent to it.
export const PLACEHOLDER_DOMAIN = "telegram.flashgyan.com";
export const placeholderEmail = (telegramId: number) => `tg-${telegramId}@${PLACEHOLDER_DOMAIN}`;
export const isPlaceholderEmail = (email: string | null | undefined) =>
  Boolean(email && email.toLowerCase().endsWith(`@${PLACEHOLDER_DOMAIN}`));

// Link codes, made on the website and sent to the bot as /start link_<code>.
export const LINK_CODE_PREFIX = "tg_link:";
export const LINK_CODE_MINUTES = 30;
export const LINK_START_RE = /^\/start(?:@\S+)?\s+link_([A-Za-z0-9]{16,64})$/;

export type LinkResult =
  | "linked"
  | "already_linked"
  | "merged"
  | "telegram_taken" // this Telegram belongs to another real account
  | "account_taken"; // the account already has another Telegram

// The website and the bot use different builds of supabase-js, so the client is untyped here.
// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export type TelegramUserFields = {
  id: number;
  first_name?: string | null;
  last_name?: string | null;
  username?: string | null;
  photo_url?: string | null;
  language_code?: string | null;
};

// Upserts the Telegram profile; returns its linked account, if any.
export async function upsertTelegramProfile(db: Db, u: TelegramUserFields) {
  const row: Record<string, unknown> = { telegram_id: u.id };
  for (const k of ["first_name", "last_name", "username", "photo_url", "language_code"] as const) {
    if (u[k] !== undefined) row[k] = u[k] ?? null;
  }
  const { data, error } = await db
    .from("profiles")
    .upsert(row, { onConflict: "telegram_id" })
    .select("id, telegram_id, first_name, last_name, username, photo_url, language_code")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Failed to save the Telegram profile");
  return data as {
    id: string;
    telegram_id: number;
    first_name: string | null;
    last_name: string | null;
    username: string | null;
    photo_url: string | null;
    language_code: string | null;
  };
}

// The account a Telegram user is linked to (null before the migration runs too).
export async function linkedUserId(db: Db, telegramId: number): Promise<string | null> {
  const { data, error } = await db
    .from("profiles")
    .select("user_id")
    .eq("telegram_id", telegramId)
    .maybeSingle();
  if (error) return null;
  return (data?.user_id as string | null) ?? null;
}

async function isPlaceholderUser(db: Db, userId: string): Promise<boolean> {
  const { data } = await db.auth.admin.getUserById(userId);
  return isPlaceholderEmail(data?.user?.email);
}

// Whether this Telegram has a Telegram-only account (whose rows a link would move).
export async function hasTelegramOnlyAccount(db: Db, telegramId: number): Promise<boolean> {
  const current = await linkedUserId(db, telegramId);
  return Boolean(current && (await isPlaceholderUser(db, current)));
}

// Links a Telegram user to an account. A Telegram-only (placeholder) account
// already linked to this Telegram is merged into the account: its rows move and
// the placeholder is deleted. A real account linked elsewhere is never taken over.
export async function linkTelegram(
  db: Db,
  telegramId: number,
  userId: string,
): Promise<LinkResult> {
  const current = await linkedUserId(db, telegramId);
  if (current === userId) return "already_linked";

  const { data: other } = await db
    .from("profiles")
    .select("telegram_id")
    .eq("user_id", userId)
    .neq("telegram_id", telegramId)
    .maybeSingle();
  if (other) return "account_taken";

  if (current && !(await isPlaceholderUser(db, current))) return "telegram_taken";

  for (const [table, column] of STUDENT_COLUMNS) {
    if (!current) break;
    const { error } = await db
      .from(table)
      .update({ [column]: userId })
      .eq(column, current);
    if (error && !isMissingTable(error))
      throw new Error(`Could not move ${table}: ${error.message}`);
  }

  const { error } = await db
    .from("profiles")
    .upsert({ telegram_id: telegramId, user_id: userId }, { onConflict: "telegram_id" });
  if (error) throw new Error(error.message);

  if (current) {
    await db.auth.admin.deleteUser(current);
    return "merged";
  }
  return "linked";
}

export function linkResultText(result: LinkResult): string {
  switch (result) {
    case "linked":
    case "merged":
      return "✅ Telegram connected. Open FlashGyan here and you'll be signed in to your account.";
    case "already_linked":
      return "✅ This Telegram is already connected to your account.";
    case "telegram_taken":
      return "This Telegram is already connected to another FlashGyan account. Disconnect it there first (Account → Disconnect Telegram).";
    case "account_taken":
      return "Your FlashGyan account is already connected to a different Telegram. Disconnect that one first (Account → Disconnect Telegram).";
  }
}

// ---------- Confirming a link from the bot ----------
// A link code connects whoever opens it to the account that made it, so the bot
// first shows which account that is and links only after "Yes". Without this,
// someone could send a student their own link and take over the student's
// Telegram (and, for a Telegram-only student, their plans and copies).

export type LinkCode = { user_id: string; expires_at: string };

export function linkCodeValid(value: unknown, now = Date.now()): value is LinkCode {
  const v = value as Partial<LinkCode> | null | undefined;
  return Boolean(
    v &&
    typeof v.user_id === "string" &&
    typeof v.expires_at === "string" &&
    Date.parse(v.expires_at) >= now,
  );
}

// The code's account, without using the code up; null when it is unknown or expired.
export async function peekLinkCode(db: Db, code: string): Promise<LinkCode | null> {
  const { data } = await db
    .from("bot_settings")
    .select("value")
    .eq("key", `${LINK_CODE_PREFIX}${code}`)
    .maybeSingle();
  return linkCodeValid(data?.value) ? data.value : null;
}

// Uses the code up and returns its account; only one tap can win.
export async function claimLinkCode(db: Db, code: string): Promise<LinkCode | null> {
  const { data } = await db
    .from("bot_settings")
    .delete()
    .eq("key", `${LINK_CODE_PREFIX}${code}`)
    .select("value");
  const value = Array.isArray(data) ? data[0]?.value : undefined;
  return linkCodeValid(value) ? value : null;
}

// "a•••@gmail.com": enough for the owner to recognise, not enough to learn it.
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "•••";
  return `${email[0]}•••${email.slice(at)}`;
}

// How the bot names the account a code would link to.
export function linkAccountLabel(email: string | null | undefined, name?: string | null): string {
  if (email && !isPlaceholderEmail(email)) return maskEmail(email);
  const first = name?.trim().split(/\s+/)[0];
  return first ? `${first}'s FlashGyan account` : "a FlashGyan account";
}

// The question before linking. `merging`: this Telegram already has a
// Telegram-only account, whose plans and copies would move to that account.
export function linkConfirmText(label: string, merging: boolean): string {
  return [
    `Connect this Telegram to the FlashGyan account ${label}?`,
    "",
    "Only tap Yes if that is your own account. If someone sent you this link, tap No.",
    ...(merging
      ? ["", "Your plans, credits and answer copies on this Telegram will move to that account."]
      : []),
  ].join("\n");
}

export const LINK_DECLINED = "OK, nothing was connected.";
export const LINK_EXPIRED =
  "This link has expired. Open your FlashGyan account page and tap Connect Telegram again.";

// Button data: "lk:<code>" for Yes, "lk:no" for No. Telegram allows 64 bytes, so a
// code is at most 61 characters (the website makes 24).
export type LinkChoice = { yes: true; code: string } | { yes: false };
export const linkChoiceData = (code: string | null) => (code ? `lk:${code}` : "lk:no");
export function parseLinkChoice(data: string): LinkChoice | null {
  if (data === "lk:no") return { yes: false };
  const m = /^lk:([A-Za-z0-9]{16,61})$/.exec(data);
  return m ? { yes: true, code: m[1]! } : null;
}
