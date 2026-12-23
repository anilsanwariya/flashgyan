// Server-only: student accounts. Website students sign in with Google or a
// verified email (Supabase Auth). Telegram users are recognised by the mini app's
// signed initData; a Telegram profile linked to an account signs straight in, and
// a Telegram-only account is created on first use where a feature needs one.
import { randomBytes } from "crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyInitData } from "@/lib/telegram-init-data.server";
import {
  LINK_CODE_MINUTES,
  LINK_CODE_PREFIX,
  isPlaceholderEmail,
  linkTelegram,
  linkedUserId,
  placeholderEmail,
  upsertTelegramProfile,
  type LinkResult,
  type TelegramUserFields,
} from "../../supabase/functions/_shared/tg-link.ts";

export type TelegramSignIn =
  // token_hash is null when the browser is already signed in to that account.
  { status: "signed_in"; user_id: string; token_hash: string | null } | { status: "not_linked" };

export type AccountInfo = {
  user_id: string;
  email: string | null;
  // A Telegram-only account (no email or Google sign-in yet).
  telegram_only: boolean;
  name: string | null;
  providers: string[];
  telegram: { telegram_id: number; username: string | null; first_name: string | null } | null;
};

// How old a mini app's initData may be when it signs someone in, makes an account
// or links one. A copy of initData that leaks (a screenshot of the link, a log)
// then works for an hour, not a day. Telegram makes fresh initData each time the
// mini app is opened.
export const SIGN_IN_MAX_AGE_SECONDS = 3600;
export const STALE_SIGN_IN =
  "This Telegram sign-in has expired. Close FlashGyan and open it again from the bot.";

// The Telegram user in a mini app's initData; throws when the signature is bad
// or the data is older than maxAgeSeconds.
export function telegramUser(initData: string, maxAgeSeconds = 86400): TelegramUserFields {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN not configured");
  if (!verifyInitData(initData, token)) throw new Error("Invalid Telegram sign-in");
  const verified = verifyInitData(initData, token, maxAgeSeconds);
  if (!verified) throw new Error(STALE_SIGN_IN);
  if (!verified.user) throw new Error("Invalid Telegram sign-in");
  const u = JSON.parse(verified.user) as TelegramUserFields;
  if (!Number.isSafeInteger(u.id)) throw new Error("Invalid Telegram user");
  return u;
}

async function isAdminUser(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  return Boolean(data);
}

// A one-time sign-in token for the account; the browser trades it for a session
// with supabase.auth.verifyOtp. No email is sent.
async function signInToken(userId: string): Promise<string> {
  const { data: u, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error || !u.user?.email) throw new Error("Account not found");
  const { data, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
    type: "magiclink",
    email: u.user.email,
  });
  const hash = data?.properties?.hashed_token;
  if (linkError || !hash) throw new Error(linkError?.message ?? "Couldn't sign in");
  return hash;
}

// profiles.user_id comes from migration 20261231090000_student_accounts.sql.
async function requireAccountsMigration() {
  const { error } = await supabaseAdmin.from("profiles").select("user_id").limit(1);
  if (error) {
    throw new Error(
      "Student accounts aren't switched on yet (run the 20261231090000_student_accounts migration).",
    );
  }
}

async function createTelegramOnlyAccount(u: TelegramUserFields): Promise<string> {
  await requireAccountsMigration();
  const name = [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username || null;
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: placeholderEmail(u.id),
    email_confirm: true,
    user_metadata: { full_name: name, telegram_id: u.id, telegram_only: true },
  });
  if (error || !data.user) {
    // Two tabs opening at once: the other one made it.
    const again = await linkedUserId(supabaseAdmin, u.id);
    if (again) return again;
    throw new Error(error?.message ?? "Couldn't create the account");
  }
  const result = await linkTelegram(supabaseAdmin, u.id, data.user.id);
  if (result !== "linked") {
    await supabaseAdmin.auth.admin.deleteUser(data.user.id);
    const again = await linkedUserId(supabaseAdmin, u.id);
    if (again) return again;
    throw new Error("Couldn't link the account");
  }
  return data.user.id;
}

// Signs a Telegram mini app user in to their linked account. With `create`, a
// Telegram user with no account gets a Telegram-only one. Admin accounts never
// sign in this way: they use the admin sign-in with its authenticator code.
export async function telegramSignIn(
  initData: string,
  create: boolean,
  currentUserId: string | null,
): Promise<TelegramSignIn> {
  const u = telegramUser(initData);
  await upsertTelegramProfile(supabaseAdmin, u);
  let userId = await linkedUserId(supabaseAdmin, u.id);
  if (!userId) {
    if (!create) return { status: "not_linked" };
    telegramUser(initData, SIGN_IN_MAX_AGE_SECONDS);
    userId = await createTelegramOnlyAccount(u);
  }
  if (await isAdminUser(userId)) return { status: "not_linked" };
  if (currentUserId === userId) return { status: "signed_in", user_id: userId, token_hash: null };
  // A sign-in token only for fresh initData.
  telegramUser(initData, SIGN_IN_MAX_AGE_SECONDS);
  const token_hash = await signInToken(userId);
  return { status: "signed_in", user_id: userId, token_hash };
}

// Links the Telegram user opening the mini app to the signed-in account.
export async function linkTelegramHere(userId: string, initData: string): Promise<LinkResult> {
  const u = telegramUser(initData, SIGN_IN_MAX_AGE_SECONDS);
  await requireAccountsMigration();
  await upsertTelegramProfile(supabaseAdmin, u);
  return linkTelegram(supabaseAdmin, u.id, userId);
}

// A code for the bot (/start link_<code>), for linking from a normal browser.
export const LINK_CODES_PER_HOUR = 10;

export async function createLinkCode(userId: string): Promise<{ url: string; expires_at: string }> {
  await requireAccountsMigration();
  const { data: allowed, error: limitError } = await supabaseAdmin.rpc(
    "saathi_consume_rate_limit" as never,
    { rl_key: `tg-link:${userId}`, window_seconds: 3600, max_hits: LINK_CODES_PER_HOUR } as never,
  );
  if (!limitError && allowed === false) {
    throw new Error("Too many Telegram links in an hour. Please try again later.");
  }
  // Codes nobody used: their rows go once they have expired.
  await supabaseAdmin
    .from("bot_settings")
    .delete()
    .like("key", `${LINK_CODE_PREFIX}%`)
    .lt("updated_at", new Date(Date.now() - LINK_CODE_MINUTES * 60_000).toISOString());
  const code = randomBytes(18)
    .toString("base64url")
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 24);
  const expires_at = new Date(Date.now() + LINK_CODE_MINUTES * 60_000).toISOString();
  const { error } = await supabaseAdmin
    .from("bot_settings")
    .upsert({ key: `${LINK_CODE_PREFIX}${code}`, value: { user_id: userId, expires_at } });
  if (error) throw new Error(error.message);
  return { url: `https://t.me/${await botUsername()}?start=link_${code}`, expires_at };
}

let cachedBot: string | null = null;
async function botUsername(): Promise<string> {
  if (cachedBot) return cachedBot;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN not configured");
  const res = await fetch(`https://api.telegram.org/bot${token}/getMe`);
  const json = (await res.json().catch(() => ({}))) as { result?: { username?: string } };
  if (!json.result?.username) throw new Error("Couldn't reach the Telegram bot");
  cachedBot = json.result.username;
  return cachedBot;
}

export async function accountInfo(userId: string): Promise<AccountInfo> {
  const { data: u, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error || !u.user) throw new Error("Account not found");
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("telegram_id, username, first_name")
    .eq("user_id", userId)
    .maybeSingle();
  const telegramOnly = isPlaceholderEmail(u.user.email);
  const meta = (u.user.user_metadata ?? {}) as { full_name?: string; name?: string };
  return {
    user_id: userId,
    email: telegramOnly ? null : (u.user.email ?? null),
    telegram_only: telegramOnly,
    name: meta.full_name ?? meta.name ?? profile?.first_name ?? null,
    providers: (u.user.identities ?? []).map((i) => i.provider),
    telegram: profile ?? null,
  };
}

// Telegram-only accounts can't be disconnected: Telegram is their only sign-in.
export async function unlinkTelegram(userId: string) {
  const { data: u } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (isPlaceholderEmail(u?.user?.email)) {
    throw new Error("This account signs in only with Telegram, so it can't be disconnected.");
  }
  const { error } = await supabaseAdmin
    .from("profiles")
    .update({ user_id: null })
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}
