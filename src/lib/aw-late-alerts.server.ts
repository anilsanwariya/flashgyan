// Server-only: late-copy alerts on Telegram, sent from the background tick
// (every fifth minute). A copy not yet back with its student is flagged once
// it passes the admin's hours (36 by default) and again once it is late (two
// days). Active mentors get every flagged copy in one message; the evaluator
// holding a copy gets their own. Each copy and stage is claimed in
// aw_late_alerts before sending, so it goes once. The table comes from
// migration 20261231240000_answer_writing_late_alerts.sql; before it runs,
// nothing is sent.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isTakeable, type CopyStatus } from "@/lib/aw-copies";
import { siteUrl } from "@/lib/aw-staff.server";
import {
  LATE_HOURS,
  cleanLateSettings,
  hoursWaiting,
  lateAlertText,
  stageFor,
  type LateItem,
  type LateSettings,
  type LateStage,
} from "@/lib/aw-late-alerts";

const db = supabaseAdmin as unknown as SupabaseClient;
const SETTINGS_KEY = "aw_late_alerts";
const WAITING = ["submitted", "checking", "review"];

const missing = (message: string | undefined) =>
  Boolean(message && /aw_late_alerts|does not exist|schema cache/i.test(message));

export async function lateSettings(): Promise<LateSettings> {
  const { data } = await db
    .from("bot_settings")
    .select("value")
    .eq("key", SETTINGS_KEY)
    .maybeSingle();
  return cleanLateSettings((data as { value?: unknown } | null)?.value);
}

export async function saveLateSettings(s: LateSettings): Promise<LateSettings> {
  const clean = cleanLateSettings(s);
  const { error } = await db
    .from("bot_settings")
    .upsert({ key: SETTINGS_KEY, value: clean }, { onConflict: "key" });
  if (error) throw new Error(error.message);
  return clean;
}

type WaitingCopy = {
  id: string;
  code: string;
  kind: string;
  status: CopyStatus;
  evaluator_id: string | null;
  locked_until: string | null;
  submitted_at: string | null;
};

// Copies not yet back with their student, sent at least `hours` ago.
async function waitingSince(hours: number, now: Date): Promise<WaitingCopy[]> {
  const { data, error } = await db
    .from("aw_copies")
    .select("id, code, kind, status, evaluator_id, locked_until, submitted_at")
    .in("status", WAITING)
    .lte("submitted_at", new Date(now.getTime() - hours * 3_600_000).toISOString())
    .order("submitted_at")
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []) as WaitingCopy[];
}

async function sentStages(ids: string[]): Promise<Map<string, Set<LateStage>> | null> {
  const out = new Map<string, Set<LateStage>>();
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await db
      .from("aw_late_alerts")
      .select("copy_id, stage")
      .in("copy_id", ids.slice(i, i + 150));
    if (error) {
      if (missing(error.message)) return null;
      throw new Error(error.message);
    }
    for (const r of (data ?? []) as { copy_id: string; stage: LateStage }[]) {
      out.set(r.copy_id, (out.get(r.copy_id) ?? new Set()).add(r.stage));
    }
  }
  return out;
}

type Person = { user_id: string; name: string; role: string; chat: number | null };

async function staffWithChats(): Promise<Person[]> {
  const { data, error } = await db
    .from("aw_staff")
    .select("user_id, name, role")
    .eq("active", true);
  if (error) throw new Error(error.message);
  const staff = (data ?? []) as { user_id: string; name: string; role: string }[];
  if (!staff.length) return [];
  const { data: profiles } = await db
    .from("profiles")
    .select("user_id, telegram_id")
    .in(
      "user_id",
      staff.map((s) => s.user_id),
    );
  const chat = new Map(
    ((profiles ?? []) as { user_id: string; telegram_id: number | null }[]).map((p) => [
      p.user_id,
      p.telegram_id,
    ]),
  );
  return staff.map((s) => ({ ...s, chat: chat.get(s.user_id) ?? null }));
}

async function send(token: string, chatId: number, text: string): Promise<"ok" | "gone" | "fail"> {
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: [[{ text: "Open the checking page", url: `${siteUrl()}/checking` }]],
      },
    }),
  }).catch(() => null);
  if (res?.ok) return "ok";
  // Blocked the bot or never started it: nothing to retry.
  if (res?.status === 403 || res?.status === 400) return "gone";
  return "fail";
}

export async function lateAlertsStep(now = new Date()): Promise<{ sent: number }> {
  const settings = await lateSettings();
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!settings.enabled || !token) return { sent: 0 };

  const copies = await waitingSince(settings.warn_hours, now);
  if (!copies.length) return { sent: 0 };
  const sent = await sentStages(copies.map((c) => c.id));
  if (!sent) return { sent: 0 };

  const due = copies.flatMap((c) => {
    const stage = stageFor(c.submitted_at, settings.warn_hours, now);
    const had = sent.get(c.id);
    if (!stage || had?.has("late") || had?.has(stage)) return [];
    return [{ copy: c, stage }];
  });
  if (!due.length) return { sent: 0 };

  const staff = await staffWithChats();
  const mentors = staff.filter((s) => s.role === "mentor" && s.chat);
  const withChat = new Set(staff.filter((s) => s.chat).map((s) => s.user_id));
  const heldBy = (c: WaitingCopy) =>
    c.status === "checking" && c.evaluator_id && !isTakeable(c, now) ? c.evaluator_id : null;
  // Only copies someone will hear about; the rest wait until a mentor links Telegram.
  const reachable = mentors.length
    ? due
    : due.filter(({ copy }) => withChat.has(heldBy(copy) ?? ""));
  if (!reachable.length) return { sent: 0 };

  const { data: claimed, error } = await db
    .from("aw_late_alerts")
    .upsert(
      reachable.map((d) => ({ copy_id: d.copy.id, stage: d.stage })),
      { onConflict: "copy_id,stage", ignoreDuplicates: true },
    )
    .select("copy_id, stage");
  if (error) {
    if (missing(error.message)) return { sent: 0 };
    throw new Error(error.message);
  }
  const mine = new Set(
    ((claimed ?? []) as { copy_id: string; stage: LateStage }[]).map(
      (r) => `${r.copy_id}:${r.stage}`,
    ),
  );
  const names = new Map(staff.map((s) => [s.user_id, s.name]));
  const items = reachable
    .filter((d) => mine.has(`${d.copy.id}:${d.stage}`))
    .map(({ copy, stage }) => {
      const holder = heldBy(copy);
      const held = Boolean(holder);
      return {
        holder,
        item: {
          code: copy.code,
          kind: copy.kind,
          stage,
          hours: hoursWaiting(copy.submitted_at!, now),
          where: copy.status === "review" ? "review" : held ? "checking" : "queue",
          evaluator: holder ? (names.get(holder) ?? null) : null,
        } satisfies LateItem,
        key: { copy_id: copy.id, stage },
      };
    });
  if (!items.length) return { sent: 0 };

  let delivered = 0;
  let failed = 0;
  const mentorIds = new Set(mentors.map((m) => m.user_id));
  for (const m of mentors) {
    const r = await send(token, m.chat!, lateAlertText(items.map((i) => i.item)));
    if (r === "ok") delivered += 1;
    else if (r === "fail") failed += 1;
  }
  for (const s of staff) {
    if (!s.chat || mentorIds.has(s.user_id)) continue;
    const theirs = items.filter((i) => i.holder === s.user_id).map((i) => i.item);
    if (!theirs.length) continue;
    const r = await send(token, s.chat, lateAlertText(theirs, true));
    if (r === "ok") delivered += 1;
    else if (r === "fail") failed += 1;
  }
  // Telegram was down for everyone: give the claims back for the next tick.
  if (!delivered && failed) {
    for (const i of items) {
      await db
        .from("aw_late_alerts")
        .delete()
        .eq("copy_id", i.key.copy_id)
        .eq("stage", i.key.stage);
    }
    return { sent: 0 };
  }
  return { sent: delivered };
}

// ---------- The admin's view ----------

export type LateAlertAdmin = {
  ready: boolean;
  bot: boolean;
  settings: LateSettings;
  // Copies flagged in the last 7 days.
  week: { warn: number; late: number };
  // Waiting right now, past the warning hours and past two days.
  now: { warn: number; late: number };
  // Active mentors who would get nothing (no linked Telegram).
  mentors_without_telegram: string[];
};

export async function lateAlertAdmin(): Promise<LateAlertAdmin> {
  const settings = await lateSettings();
  const bot = Boolean(process.env.TELEGRAM_BOT_TOKEN);
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [weekRes, copies, staff] = await Promise.all([
    db.from("aw_late_alerts").select("stage").gte("sent_at", since).limit(5000),
    waitingSince(settings.warn_hours, new Date()),
    staffWithChats(),
  ]);
  const week = { warn: 0, late: 0 };
  let ready = true;
  if (weekRes.error) {
    if (!missing(weekRes.error.message)) throw new Error(weekRes.error.message);
    ready = false;
  } else {
    for (const r of (weekRes.data ?? []) as { stage: LateStage }[]) week[r.stage] += 1;
  }
  const lateCutoff = Date.now() - LATE_HOURS * 3_600_000;
  const late = copies.filter((c) => c.submitted_at && Date.parse(c.submitted_at) <= lateCutoff);
  return {
    ready,
    bot,
    settings,
    week,
    now: { warn: copies.length - late.length, late: late.length },
    mentors_without_telegram: staff
      .filter((s) => s.role === "mentor" && !s.chat)
      .map((s) => s.name || s.user_id.slice(0, 8)),
  };
}
