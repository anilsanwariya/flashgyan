// Rules for copies' question counts, chat and ratings, shared by the server,
// the browser and the Deno tests (no imports).

// ---------- Question counts ----------

// One file of a copy: how many pages it became and how many questions it
// holds. 0 questions means it continues the question before it.
export type CopyPart = { pages: number; questions: number };

export const MAX_QUESTIONS_PER_FILE = 10;

// A full answer sheet can cover a whole paper rather than one subject.
export const WHOLE_PAPER = "Whole paper";

export function totalQuestions(parts: CopyPart[]): number {
  return parts.reduce((n, p) => n + p.questions, 0);
}

// Why these parts can't make the copy, or null when they can.
export function partsProblem(
  parts: CopyPart[],
  opts: { pages: number; maxQuestions: number },
): string | null {
  if (!parts.length) return "Add at least one photo or PDF.";
  for (const p of parts) {
    if (!Number.isInteger(p.pages) || p.pages < 1) return "Every file needs at least one page.";
    if (!Number.isInteger(p.questions) || p.questions < 0 || p.questions > MAX_QUESTIONS_PER_FILE)
      return `A file can hold 0 to ${MAX_QUESTIONS_PER_FILE} questions.`;
  }
  if (parts[0].questions < 1) return "The first file must start a question.";
  const total = totalQuestions(parts);
  if (total > opts.maxQuestions)
    return `That's ${total} questions, and you have ${opts.maxQuestions} left today.`;
  if (parts.reduce((n, p) => n + p.pages, 0) !== opts.pages)
    return "The pages don't match the files. Please send again.";
  return null;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// "Pages 1–2: 1 question · Page 3: continues · Pages 4–7: 2 questions".
export function partsText(parts: CopyPart[]): string {
  let page = 1;
  return parts
    .map((p) => {
      const from = page;
      const to = page + p.pages - 1;
      page = to + 1;
      const where = from === to ? `Page ${from}` : `Pages ${from}–${to}`;
      return `${where}: ${p.questions ? plural(p.questions, "question") : "continues"}`;
    })
    .join(" · ");
}

// ---------- Chat ----------

// A copy's chat stays open this long after it's checked.
export const CHAT_DAYS = 14;
export const CHAT_MAX_CHARS = 2000;
// Messages a copy can have in all, so a chat can't run away.
export const CHAT_MAX_MESSAGES = 200;

export function chatClosesAt(c: { status: string; checked_at: string | null }): Date | null {
  if (c.status !== "checked" || !c.checked_at) return null;
  return new Date(Date.parse(c.checked_at) + CHAT_DAYS * 86_400_000);
}

// Open from sending until CHAT_DAYS after the copy comes back; never for a
// draft or a copy that couldn't be checked.
export function chatOpen(
  c: { status: string; checked_at: string | null },
  now: Date = new Date(),
): boolean {
  if (c.status === "draft" || c.status === "rejected") return false;
  const closes = chatClosesAt(c);
  return !closes || closes.getTime() > now.getTime();
}

// The Telegram note a student gets when the team writes.
export function chatNotice(code: string, from: string, body: string, link: string): string {
  const text = body.length > 600 ? `${body.slice(0, 600)}…` : body;
  return `💬 ${from} wrote about ${code}:\n\n${text}\n\nReply on the website: ${link}`;
}

// ---------- Ratings ----------

// A student can rate (and change the rating) for this long after the copy
// comes back.
export const RATING_DAYS = 7;

export function canRate(
  c: { status: string; checked_at: string | null },
  now: Date = new Date(),
): boolean {
  if (c.status !== "checked" || !c.checked_at) return false;
  return now.getTime() < Date.parse(c.checked_at) + RATING_DAYS * 86_400_000;
}

export type RatingSummary = { average: number | null; count: number };

// Average stars to one decimal.
export function ratingSummary(stars: number[]): RatingSummary {
  if (!stars.length) return { average: null, count: 0 };
  const avg = stars.reduce((n, s) => n + s, 0) / stars.length;
  return { average: Math.round(avg * 10) / 10, count: stars.length };
}
