// Telegram helpers shared by the bot (Deno edge function) and the admin server
// functions (Node). Keep this file free of runtime-specific imports.

export function tgEsc(s: string): string {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Converts light Markdown (**bold**, *italic*, `code`, - bullets, # headings,
// [text](https://link)) into Telegram-safe HTML.
export function mdToTelegramHtml(md: string): string {
  // Links are swapped out first so underscores and asterisks in URLs survive.
  const links: string[] = [];
  const withTokens = md.replace(
    /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_m, text: string, url: string) => {
      links.push(`<a href="${tgEsc(url).replace(/"/g, "&quot;")}">${tgEsc(text)}</a>`);
      return `\uE000${links.length - 1}\uE000`;
    },
  );
  const lines = tgEsc(withTokens.replace(/\r/g, ""))
    .split("\n")
    .map((line) => {
      let l = line.replace(/^\s*#{1,6}\s+(.+)$/, "**$1**");
      l = l.replace(/^(\s*)[-*•]\s+/, "$1• ");
      return l;
    });
  let s = lines.join("\n").replace(/\n{3,}/g, "\n\n");
  s = s.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*([^*\n]+?)\*\*/g, "<b>$1</b>");
  s = s.replace(/__([^_\n]+?)__/g, "<b>$1</b>");
  s = s.replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\w)/g, "$1<i>$2</i>");
  s = s.replace(/(^|[^_\w])_([^_\n]+?)_(?!\w)/g, "$1<i>$2</i>");
  s = s.replace(/\*\*/g, "").trim();
  return s.replace(/\uE000(\d+)\uE000/g, (_m, i: string) => links[Number(i)] ?? "");
}

// Trims to a length on a line boundary so tags are never cut mid-way.
export function clipHtml(html: string, max: number): string {
  if (html.length <= max) return html;
  const cut = html.slice(0, max);
  const nl = cut.lastIndexOf("\n");
  return (nl > max * 0.5 ? cut.slice(0, nl) : cut.replace(/<[^>]*$/, "")) + "\n…";
}

export type BotButton = {
  text: string;
  url: string;
  // Opens the URL inside Telegram as a Mini App (private chats only).
  webApp?: boolean;
};

export type BotMessage = {
  text: string;
  mediaUrl?: string | null;
  mediaType?: "photo" | "document" | null;
  buttons?: BotButton[];
};

export function inlineKeyboard(buttons: BotButton[] | undefined, privateChat = true) {
  const rows = (buttons ?? [])
    .filter((b) => b.text?.trim() && /^https?:\/\//.test(b.url ?? ""))
    .map((b) => [
      b.webApp && privateChat
        ? { text: b.text.trim(), web_app: { url: b.url } }
        : { text: b.text.trim(), url: b.url },
    ]);
  return rows.length ? { inline_keyboard: rows } : undefined;
}

export type SendResult = {
  ok: boolean;
  // The user blocked the bot or deleted their account.
  blocked: boolean;
  error?: string;
};

const CAPTION_LIMIT = 1024;
const TEXT_LIMIT = 4096;

async function callTelegram(token: string, method: string, body: unknown) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    description?: string;
    error_code?: number;
    parameters?: { retry_after?: number };
    result?: unknown;
  };
  return { status: res.status, json };
}

// Telegram keeps its own copy of every photo or file a bot sends and returns
// its file_id. Sending that id again costs nothing, while sending the file's
// link makes Telegram download it from our storage again, once per person: a
// 5 MB PDF broadcast to 1,000 people would be 5 GB of storage traffic.
// The cache maps a media link to its file_id (kept in bot_settings by callers).
export type FileIdCache = {
  get(url: string): Promise<string | null> | string | null;
  set(url: string, fileId: string): Promise<void> | void;
  forget?(url: string): Promise<void> | void;
};

// The file_id Telegram gave a sent photo (its largest size) or document.
export function sentFileId(result: unknown, mediaType: "photo" | "document"): string | null {
  const r = result as {
    photo?: { file_id?: string }[];
    document?: { file_id?: string };
  } | null;
  if (!r) return null;
  if (mediaType === "photo") {
    const sizes = Array.isArray(r.photo) ? r.photo : [];
    return sizes[sizes.length - 1]?.file_id ?? null;
  }
  return r.document?.file_id ?? null;
}

const fileIdKey = (url: string) => `tg_file:${url}`;

// A FileIdCache kept in memory and in a key-value table (bot_settings), so one
// broadcast, later broadcasts and command replies all reuse the same id.
// load/save are given by the caller so this file stays free of any client.
export function fileIdCache(
  load: (key: string) => Promise<unknown>,
  save: (key: string, value: string | null) => Promise<void>,
): FileIdCache {
  const mem = new Map<string, string | null>();
  return {
    async get(url) {
      if (mem.has(url)) return mem.get(url) ?? null;
      const v = await load(fileIdKey(url)).catch(() => null);
      const id = typeof v === "string" && v ? v : null;
      mem.set(url, id);
      return id;
    },
    async set(url, fileId) {
      mem.set(url, fileId);
      await save(fileIdKey(url), fileId).catch(() => undefined);
    },
    async forget(url) {
      mem.set(url, null);
      await save(fileIdKey(url), null).catch(() => undefined);
    },
  };
}

// Sends one admin-authored message (text, or photo/document with caption, plus
// URL buttons). Waits and retries once if Telegram asks to slow down.
export async function sendBotMessage(
  token: string,
  chatId: number | string,
  msg: BotMessage,
  privateChat = true,
  files?: FileIdCache,
): Promise<SendResult> {
  const html = mdToTelegramHtml(msg.text ?? "");
  const reply_markup = inlineKeyboard(msg.buttons, privateChat);
  let method = "sendMessage";
  let body: Record<string, unknown>;
  // The file Telegram already has, when this link was sent before.
  let cachedId: string | null = null;
  if (msg.mediaUrl && msg.mediaType) {
    method = msg.mediaType === "photo" ? "sendPhoto" : "sendDocument";
    cachedId = files ? await files.get(msg.mediaUrl) : null;
    body = {
      chat_id: chatId,
      [msg.mediaType]: cachedId ?? msg.mediaUrl,
      caption: html ? clipHtml(html, CAPTION_LIMIT) : undefined,
      parse_mode: "HTML",
      reply_markup,
    };
  } else {
    body = {
      chat_id: chatId,
      text: clipHtml(html || "…", TEXT_LIMIT),
      parse_mode: "HTML",
      disable_web_page_preview: false,
      reply_markup,
    };
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    const { status, json } = await callTelegram(token, method, body);
    if (json.ok) {
      if (files && msg.mediaUrl && msg.mediaType && !cachedId) {
        const id = sentFileId(json.result, msg.mediaType);
        if (id) await files.set(msg.mediaUrl, id);
      }
      return { ok: true, blocked: false };
    }
    if (status === 429 && attempt === 0) {
      const wait = Math.min(30, json.parameters?.retry_after ?? 1);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    const description = json.description ?? `HTTP ${status}`;
    // A kept file_id Telegram no longer accepts: send the link again (once)
    // and keep the new id. This retry doesn't use up the rate-limit retry.
    if (
      status === 400 &&
      cachedId &&
      msg.mediaUrl &&
      msg.mediaType &&
      /file|identifier/i.test(description)
    ) {
      await files?.forget?.(msg.mediaUrl);
      body[msg.mediaType] = msg.mediaUrl;
      cachedId = null;
      attempt--;
      continue;
    }
    const blocked =
      status === 403 ||
      /blocked by the user|user is deactivated|chat not found|bot was kicked/i.test(description);
    // Bad markup: fall back to plain text once rather than failing the send.
    if (status === 400 && /can't parse entities/i.test(description) && attempt === 0) {
      if ("text" in body) body.text = clipHtml(tgEsc(msg.text ?? ""), TEXT_LIMIT);
      if ("caption" in body) body.caption = clipHtml(tgEsc(msg.text ?? ""), CAPTION_LIMIT);
      continue;
    }
    return { ok: false, blocked, error: description };
  }
  return { ok: false, blocked: false, error: "Telegram rate limit" };
}

// Telegram limits bots to about 30 messages a second overall.
export const BROADCAST_DELAY_MS = 40;

// Editable bot texts and switches (admin panel → bot_settings), with defaults
// matching the bot's original behaviour.
export type BotTexts = {
  welcome_text: string;
  flashcards_button: string;
  mcq_button: string;
  fallback_text: string;
  free_text_to_saathi: boolean;
};

export const BOT_DEFAULT_TEXTS: BotTexts = {
  welcome_text: "📚 **Welcome to FlashGyan!**\nWhat would you like to practice today?",
  flashcards_button: "🃏 Flashcards",
  mcq_button: "📝 MCQ Quiz",
  fallback_text: "Send /study to begin, or /ask <question> to ask SAATHI.",
  free_text_to_saathi: false,
};
