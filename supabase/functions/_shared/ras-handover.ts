// TASK-025: handing answer writing, SAATHI, checking and student accounts over to RAS Bandhu.
// Shared by the website and the Telegram bot, so both follow the same switch. No imports.
//
// The switch is one bot_settings row, key "ras_handover", value { on, site, bot }. It is off
// until an admin turns it on (Admin → Home → RAS Bandhu hand-over), and a missing or unreadable
// row counts as off, so FlashGyan keeps working exactly as before.

export const HANDOVER_KEY = "ras_handover";

export type RasHandover = {
  on: boolean;
  /** RAS Bandhu's address, e.g. https://rasbandhu.com (no trailing slash). */
  site: string;
  /** The RAS Bandhu bot's username, without the @. */
  bot: string;
};

export const DEFAULT_HANDOVER: RasHandover = { on: false, site: "https://rasbandhu.com", bot: "" };

/** The pages that move, each to the page of the same name on RAS Bandhu. */
export const MOVED_PAGES = ["/answer-writing", "/saathi", "/checking", "/account"] as const;

const SITE_RE = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i;
const BOT_RE = /^[A-Za-z][A-Za-z0-9_]{3,31}$/;

export const validSite = (s: string) => SITE_RE.test(s);
export const validBot = (s: string) => BOT_RE.test(s);

/** The stored value, or the default (off) when it's missing or malformed. */
export function parseHandover(v: unknown): RasHandover {
  if (!v || typeof v !== "object") return DEFAULT_HANDOVER;
  const o = v as Record<string, unknown>;
  const site = typeof o.site === "string" ? o.site.trim().replace(/\/+$/, "") : "";
  const bot = typeof o.bot === "string" ? o.bot.trim().replace(/^@/, "") : "";
  const okSite = validSite(site);
  return {
    // Never on without a valid address to send people to.
    on: o.on === true && okSite,
    site: okSite ? site : DEFAULT_HANDOVER.site,
    bot: validBot(bot) ? bot : "",
  };
}

/** Where a moved page goes on RAS Bandhu, keeping its query string (but not ?next= elsewhere). */
export function movedUrl(h: RasHandover, path: string, search = ""): string {
  const q = search && !search.startsWith("?") ? `?${search}` : search;
  return `${h.site}${path}${q}`;
}

/** The RAS Bandhu bot's link, or its website when no bot is set. */
export function botUrl(h: RasHandover): string {
  return h.bot ? `https://t.me/${h.bot}` : h.site;
}

/** The bot's reply to anything that moved (Mains answers, /check, /copy, SAATHI, reminders). */
export function movedText(h: RasHandover): string {
  const where = h.bot ? `@${h.bot}` : h.site.replace(/^https:\/\//, "");
  return (
    `RAS Mains answer writing, answer checking and SAATHI have moved to RAS Bandhu: ${where}\n` +
    `RAS Mains उत्तर लेखन, उत्तर जाँच और SAATHI अब RAS Bandhu पर हैं: ${where}\n\n` +
    "Flashcards, MCQs, current affairs and the daily quiz stay here."
  );
}

export function movedButton(h: RasHandover): { text: string; url: string } {
  return { text: h.bot ? "Open RAS Bandhu bot" : "Open RAS Bandhu", url: botUrl(h) };
}

/** Bot commands that belong to the moved features. */
export const MOVED_COMMANDS = ["ask", "answer", "check", "copy", "reminders"] as const;
/** Built-in command actions (bot_commands.builtin) that belong to the moved features. */
export const MOVED_BUILTINS = ["ask", "answer", "check"] as const;

export function isMovedCommand(name: string | null | undefined, builtin?: string | null): boolean {
  return (
    (!!name && (MOVED_COMMANDS as readonly string[]).includes(name.toLowerCase())) ||
    (!!builtin && (MOVED_BUILTINS as readonly string[]).includes(builtin))
  );
}
