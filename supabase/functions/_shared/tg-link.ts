// Linking a Telegram profile to a website account (Supabase Auth user).
// Shared by the website's server functions and the Telegram bot, so both apply
// the same rules. No imports: the caller passes its own service-role client.

// Tables whose rows belong to a student account (a `user_id` column). When a
// Telegram-only account is merged into a website account, its rows move over.
// Add each new student table here.
export const STUDENT_TABLES: string[] = ["aw_subscriptions", "aw_credits", "aw_copies"];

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

  for (const table of STUDENT_TABLES) {
    if (!current) break;
    const { error } = await db.from(table).update({ user_id: userId }).eq("user_id", current);
    if (error) throw new Error(`Could not move ${table}: ${error.message}`);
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
