// Server-only: answer copies sent through the Telegram bot. The bot calls
// /api/aw/telegram (signed with a key made from the bot token) to list what a
// student can send and to send their pages; this makes the copy's PDF with its
// code on every page and sends it through startCopy/submitCopy, so the plan,
// daily, credit and deadline rules are the website's own.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { logEvent, startCopy, store, studentDesk, submitCopy } from "@/lib/aw-copies.server";
import { mySeries } from "@/lib/aw-series.server";
import { myAnswerWriting } from "@/lib/aw-plans.server";
import { MAX_COPY_PAGES } from "@/lib/aw-copies";
import { copyPdfFromPages } from "@/lib/aw-pdf";
import {
  AW_BOT_HEADER,
  COPY_IMAGE_MAX_BYTES,
  COPY_PDF_MAX_BYTES,
  inOrder,
  verifyAwBot,
  type AwBotFile,
  type AwBotOption,
  type AwBotReminders,
  type AwBotRequest,
  type AwBotSent,
  type AwBotTarget,
  type AwBotTargets,
} from "../../supabase/functions/_shared/aw-bot-link.ts";

const db = supabaseAdmin as unknown as SupabaseClient;

const short = (s: string, n = 40) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= n ? t : `${t.slice(0, n - 1)}…`;
};

// The website account linked to this Telegram chat (a private chat's id is the user's).
async function studentByChat(chatId: number): Promise<string | null> {
  const { data } = await db
    .from("profiles")
    .select("user_id")
    .eq("telegram_id", chatId)
    .maybeSingle();
  return (data as { user_id: string } | null)?.user_id ?? null;
}

// What the student can send now: today's questions they haven't answered (while
// answers are left), a full answer sheet (with checks left), and open tests.
export async function botTargets(chatId: number): Promise<AwBotTargets> {
  const userId = await studentByChat(chatId);
  if (!userId) return { linked: false };
  const [desk, mine] = await Promise.all([studentDesk(userId), myAnswerWriting(userId)]);
  const has_plan = mine.active.length > 0;
  if (!desk.ready) return { linked: true, ready: false, has_plan, options: [] };
  const options: AwBotOption[] = [];
  if (desk.daily_left > 0) {
    desk.questions.forEach((q, i) => {
      if (q.copy && q.copy.status !== "draft") return;
      options.push({
        target: { kind: "daily", question_id: q.id },
        label: `Today Q${i + 1}: ${short(q.title || q.body || "see the question")}`,
      });
    });
  }
  if (desk.paper_credits > 0) {
    options.push({
      target: { kind: "paper" },
      label: `Full answer sheet (${desk.paper_credits} check${desk.paper_credits === 1 ? "" : "s"} left)`,
    });
  }
  const series = await mySeries(userId).catch(() => ({ series: [] }));
  for (const s of series.series) {
    for (const t of s.tests) {
      if (t.phase !== "open" || (t.copy && t.copy.status !== "draft")) continue;
      options.push({ target: { kind: "test", test_id: t.id }, label: `Test: ${short(t.title)}` });
    }
  }
  return { linked: true, ready: true, has_plan, options };
}

async function telegramFile(token: string, f: AwBotFile): Promise<Uint8Array> {
  const meta = await fetch(`https://api.telegram.org/bot${token}/getFile`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ file_id: f.file_id }),
  });
  const path = meta.ok
    ? ((await meta.json()) as { result?: { file_path?: string } }).result?.file_path
    : null;
  if (!path) throw new Error("A page couldn't be fetched from Telegram. Please send it again.");
  const res = await fetch(`https://api.telegram.org/file/bot${token}/${path}`);
  if (!res.ok) throw new Error("A page couldn't be fetched from Telegram. Please send it again.");
  const bytes = new Uint8Array(await res.arrayBuffer());
  const max = f.kind === "pdf" ? COPY_PDF_MAX_BYTES : COPY_IMAGE_MAX_BYTES;
  if (bytes.byteLength > max) {
    throw new Error(
      f.kind === "pdf"
        ? "A PDF is over 20 MB. Please send a smaller one."
        : "A page is over 5 MB. Send it as a photo instead (not as a file).",
    );
  }
  return bytes;
}

export async function botSend(
  token: string,
  chatId: number,
  target: AwBotTarget,
  files: AwBotFile[],
): Promise<AwBotSent> {
  const userId = await studentByChat(chatId);
  if (!userId) return { ok: false, error: "Connect your FlashGyan account first." };
  if (!files.length) return { ok: false, error: "Send photos of your pages, or a PDF." };
  if (files.length > MAX_COPY_PAGES)
    return { ok: false, error: `A copy can have at most ${MAX_COPY_PAGES} pages.` };
  try {
    const started = await startCopy(userId, target);
    const pages: { kind: AwBotFile["kind"]; bytes: Uint8Array }[] = [];
    for (const f of inOrder(files))
      pages.push({ kind: f.kind, bytes: await telegramFile(token, f) });
    const pdf = await copyPdfFromPages(pages, started.code);
    const { error } = await store().upload(started.upload.path, pdf.bytes, {
      contentType: "application/pdf",
      upsert: true,
    });
    if (error) throw new Error("Your copy couldn't be saved. Please try again.");
    const copy = await submitCopy(userId, started.copy_id);
    await logEvent(copy.id, userId, "telegram", `${pdf.pages} pages sent through the bot`);
    return { ok: true, code: copy.code, pages: pdf.pages };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong." };
  }
}

export async function handleAwTelegram(request: Request): Promise<Response> {
  const token = process.env.TELEGRAM_BOT_TOKEN ?? "";
  const body = await request.text();
  if (!(await verifyAwBot(token, body, request.headers.get(AW_BOT_HEADER)))) {
    return Response.json({ error: "forbidden" }, { status: 401 });
  }
  const req = JSON.parse(body) as AwBotRequest;
  if (!Number.isSafeInteger(req.chat_id) || req.chat_id <= 0)
    return Response.json({ error: "bad request" }, { status: 400 });
  if (req.action === "targets") return Response.json(await botTargets(req.chat_id));
  if (req.action === "reminders") {
    const userId = await studentByChat(req.chat_id);
    if (!userId) return Response.json({ linked: false } satisfies AwBotReminders);
    const r = await import("@/lib/aw-reminders.server");
    const mine =
      typeof req.on === "boolean"
        ? await r.setMyReminders(userId, req.on).catch(() => r.myReminders(userId))
        : await r.myReminders(userId);
    return Response.json({ linked: true, ready: mine.ready, on: mine.on } satisfies AwBotReminders);
  }
  if (req.action === "send") {
    const t = req.target;
    const valid =
      (t?.kind === "daily" && typeof t.question_id === "string") ||
      (t?.kind === "test" && typeof t.test_id === "string") ||
      (t?.kind === "paper" && typeof t.title === "string" && t.title.trim().length >= 2);
    const files = Array.isArray(req.files) ? req.files : [];
    const filesOk = files.every(
      (f) =>
        typeof f?.file_id === "string" &&
        f.file_id.length < 300 &&
        ["photo", "jpeg", "png", "pdf"].includes(f.kind) &&
        Number.isSafeInteger(f.message_id),
    );
    if (!valid || !filesOk) return Response.json({ error: "bad request" }, { status: 400 });
    const target: AwBotTarget =
      t.kind === "paper" ? { kind: "paper", title: t.title.trim().slice(0, 160) } : t;
    return Response.json(await botSend(token, req.chat_id, target, files));
  }
  return Response.json({ error: "bad request" }, { status: 400 });
}
