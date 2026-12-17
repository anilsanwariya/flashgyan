// Answer copies sent through the Telegram bot: the bot collects a student's
// pages and hands them to the website (/api/aw/telegram), which makes and
// sends the copy with the same rules as an upload on the site. Calls are
// signed with a key made from the bot token, which both already have.
// Shared by the bot, the website and the tests; no imports.

export const AW_BOT_PATH = "/api/aw/telegram";
export const AW_BOT_HEADER = "x-flashgyan-signature";
// A signed call older than this is refused, so a copied request can't be replayed later.
export const AW_BOT_MAX_AGE_MS = 5 * 60_000;

// What a copy is for. A full answer sheet is named by the student.
export type AwBotTarget =
  | { kind: "daily"; question_id: string }
  | { kind: "paper"; title: string }
  | { kind: "test"; test_id: string };

// A page sent to the bot: a photo (Telegram's JPEG), or a JPG, PNG or PDF sent as a file.
export type AwBotFile = {
  file_id: string;
  kind: "photo" | "jpeg" | "png" | "pdf";
  // Pages are put in the order they were sent (an album can arrive out of order).
  message_id: number;
};

export type AwBotRequest = { at: number; chat_id: number } & (
  | { action: "targets" }
  | { action: "send"; target: AwBotTarget; files: AwBotFile[] }
  // Reminders on Telegram: read, or turn on or off.
  | { action: "reminders"; on?: boolean }
);

export type AwBotReminders = { linked: false } | { linked: true; ready: boolean; on: boolean };

// "/reminders", "/reminders off", "/reminders@bot on": true or false for on or
// off, null to show the current choice, undefined when it isn't the command.
export function remindersCommand(text: string): boolean | null | undefined {
  const m = /^\/reminders(?:@\S+)?(?:\s+(\S+))?\s*$/i.exec(text.trim());
  if (!m) return undefined;
  const arg = (m[1] ?? "").toLowerCase();
  if (!arg) return null;
  if (["on", "start", "yes", "chalu"].includes(arg)) return true;
  if (["off", "stop", "no", "band"].includes(arg)) return false;
  return null;
}

// The bot's reply about reminders.
export function remindersReply(r: AwBotReminders, changed: boolean): string {
  if (!r.linked)
    return "Reminders are for students with an answer writing plan. Connect this Telegram to your FlashGyan account first: sign in on the website and tap Connect Telegram on your account page.";
  if (!r.ready) return "Reminders aren't available yet. Please check again later.";
  const about =
    "a morning note with today's questions, an evening nudge if you haven't sent an answer, a reminder before a test closes, and one before your plan ends with checks or calls unused";
  if (r.on)
    return `${changed ? "✅ Reminders are on." : "🔔 Reminders are on."} You'll get ${about}.

Turn them off: /reminders off`;
  return `${changed ? "🔕 Reminders are off." : "🔕 Reminders are off."} You won't get answer writing reminders here.

Turn them on: /reminders on`;
}

// One choice on the bot's "what is this copy for?" menu.
export type AwBotOption = {
  // "paper" asks for the sheet's name next.
  target: { kind: "daily"; question_id: string } | { kind: "paper" } | { kind: "test"; test_id: string };
  label: string;
};

export type AwBotTargets =
  | { linked: false }
  // has_plan: an active plan or test series (with nothing to send, the bot
  // says why: nothing open now, or no plan yet).
  | { linked: true; ready: boolean; has_plan: boolean; options: AwBotOption[] };

export type AwBotSent = { ok: true; code: string; pages: number } | { ok: false; error: string };

// The most pages one copy can have (as on the website), and the largest file
// the bot takes: Telegram lets bots download up to 20 MB, and the copy must
// stay under 25 MB, so a photo sent as a file is capped lower.
export const COPY_MAX_FILES = 40;
export const COPY_PDF_MAX_BYTES = 20 * 1024 * 1024;
export const COPY_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

// The page in a Telegram message, or null with why it can't be used.
export function pickCopyFile(message: {
  message_id: number;
  photo?: { file_id?: string; file_size?: number }[];
  document?: { file_id?: string; file_size?: number; mime_type?: string; file_name?: string };
}): AwBotFile | { error: string } {
  if (Array.isArray(message.photo) && message.photo.length) {
    const best = message.photo[message.photo.length - 1];
    if (!best?.file_id) return { error: "I couldn't read this photo. Please send it again." };
    return { file_id: best.file_id, kind: "photo", message_id: message.message_id };
  }
  const doc = message.document;
  if (!doc?.file_id) return { error: "Send photos of your pages, or one PDF." };
  const mime = doc.mime_type ?? "";
  const pdf = mime === "application/pdf" || /\.pdf$/i.test(doc.file_name ?? "");
  const kind = pdf ? "pdf" : mime === "image/jpeg" ? "jpeg" : mime === "image/png" ? "png" : null;
  if (!kind) return { error: "I can take photos, JPG or PNG images, or a PDF. Please send the page as a photo." };
  const max = kind === "pdf" ? COPY_PDF_MAX_BYTES : COPY_IMAGE_MAX_BYTES;
  if (doc.file_size && doc.file_size > max) {
    return {
      error: kind === "pdf"
        ? "This PDF is over 20 MB. Please send a smaller one, or photos of the pages."
        : "This image is over 5 MB. Send it as a photo instead (not as a file).",
    };
  }
  return { file_id: doc.file_id, kind, message_id: message.message_id };
}

// Pages in the order they were sent.
export function inOrder(files: AwBotFile[]): AwBotFile[] {
  return [...files].sort((a, b) => a.message_id - b.message_id);
}

// Button data for the menu (Telegram allows 64 bytes): awc:d:<question id>,
// awc:t:<test id>, awc:p for a full answer sheet.
export function optionData(o: AwBotOption): string {
  return o.target.kind === "daily"
    ? `awc:d:${o.target.question_id}`
    : o.target.kind === "test"
      ? `awc:t:${o.target.test_id}`
      : "awc:p";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function parseOptionData(data: string): AwBotOption["target"] | null {
  if (data === "awc:p") return { kind: "paper" };
  const m = /^awc:([dt]):(.+)$/.exec(data);
  if (!m || !UUID.test(m[2])) return null;
  return m[1] === "d" ? { kind: "daily", question_id: m[2] } : { kind: "test", test_id: m[2] };
}

// ---------- Signing ----------

async function hmacKey(token: string): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`flashgyan-aw-bot:${token}`));
  return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");

export async function signAwBot(token: string, body: string): Promise<string> {
  return hex(await crypto.subtle.sign("HMAC", await hmacKey(token), new TextEncoder().encode(body)));
}

// True when the body was signed with this token and was made in the last five minutes.
export async function verifyAwBot(
  token: string,
  body: string,
  signature: string | null,
  now: number = Date.now(),
): Promise<boolean> {
  if (!token || !signature || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const bytes = new Uint8Array(signature.match(/../g)!.map((h) => parseInt(h, 16)));
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(token), bytes, new TextEncoder().encode(body));
  if (!ok) return false;
  try {
    const at = Number((JSON.parse(body) as { at?: unknown }).at);
    return Number.isFinite(at) && Math.abs(now - at) <= AW_BOT_MAX_AGE_MS;
  } catch {
    return false;
  }
}

// The checked-copy message's caption (Telegram allows 1,024 characters), and
// the feedback in full when it doesn't fit.
export function checkedCaption(opts: {
  code: string;
  daily: boolean;
  marks: number | null;
  maxMarks: number | null;
  feedback: string;
}): { caption: string; rest: string | null } {
  const head =
    `✅ Your ${opts.daily ? "answer" : "answer sheet"} ${opts.code} is checked: ` +
    `${opts.marks ?? "?"}/${opts.maxMarks ?? "?"}.`;
  const feedback = opts.feedback.trim();
  if (!feedback) return { caption: head, rest: null };
  const full = `${head}\n\n${feedback}`;
  if (full.length <= 1000) return { caption: full, rest: null };
  return { caption: `${head}\nFeedback below.`, rest: feedback };
}
