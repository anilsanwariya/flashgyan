// Server-only: answer writing reminders on Telegram, sent from the background
// tick (every fifth minute). Each reminder is claimed in aw_reminders before
// it's sent, so it goes out once however often the tick runs. Tables come from
// migration 20261231220000_answer_writing_reminders.sql; before it runs, no
// reminder is sent.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { seriesPlanIds, type Plan } from "@/lib/aw-plans.server";
import { questionForPlans } from "@/lib/aw-copies";
import { isRunning, renewedAfter } from "@/lib/aw-renewal";
import {
  EVENING_WINDOW_HOURS,
  MORNING_WINDOW_HOURS,
  cleanSettings,
  eveningText,
  inWindow,
  istDayOf,
  morningText,
  planEndText,
  planEndingSoon,
  testDueSoon,
  testText,
  type ReminderKind,
  type ReminderSettings,
} from "@/lib/aw-reminders";

const db = supabaseAdmin as unknown as SupabaseClient;
const SETTINGS_KEY = "aw_reminders";
// One step sends at most this many, within this time; the rest go next tick.
const MAX_SENDS = 120;
const BUDGET_MS = 25_000;

function missing(message: string | undefined) {
  return Boolean(message && /does not exist|schema cache/i.test(message));
}

export const REMINDERS_MIGRATION_NEEDED =
  "Reminders aren't switched on yet (run the 20261231220000_answer_writing_reminders migration).";

// Reads filtered by a long list of ids, in pieces small enough for a URL.
async function inPieces<T>(
  ids: string[],
  read: (
    piece: string[],
  ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await read(ids.slice(i, i + 150));
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
  }
  return out;
}

const siteUrl = () => (process.env.SITE_URL || "https://www.flashgyan.com").replace(/\/$/, "");

// ---------- Settings ----------

export async function reminderSettings(): Promise<ReminderSettings> {
  const { data } = await db
    .from("bot_settings")
    .select("value")
    .eq("key", SETTINGS_KEY)
    .maybeSingle();
  return cleanSettings((data as { value?: unknown } | null)?.value);
}

export async function saveReminderSettings(s: ReminderSettings): Promise<ReminderSettings> {
  const clean = cleanSettings(s);
  const { error } = await db
    .from("bot_settings")
    .upsert({ key: SETTINGS_KEY, value: clean }, { onConflict: "key" });
  if (error) throw new Error(error.message);
  return clean;
}

// The admin's view: the settings and what was sent in the last week.
export type ReminderAdmin = {
  ready: boolean;
  bot: boolean;
  settings: ReminderSettings;
  week: Record<ReminderKind, number>;
  turned_off: number;
};

export async function reminderAdmin(): Promise<ReminderAdmin> {
  const settings = await reminderSettings();
  const week: Record<ReminderKind, number> = { morning: 0, evening: 0, test: 0, plan_end: 0 };
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [sent, off] = await Promise.all([
    db.from("aw_reminders").select("kind").gte("sent_at", since).limit(50_000),
    db
      .from("aw_reminder_prefs")
      .select("user_id", { count: "exact", head: true })
      .eq("enabled", false),
  ]);
  const bot = Boolean(process.env.TELEGRAM_BOT_TOKEN);
  if (sent.error || off.error) {
    if (missing(sent.error?.message ?? off.error?.message))
      return { ready: false, bot, settings, week, turned_off: 0 };
    throw new Error((sent.error ?? off.error)!.message);
  }
  for (const r of (sent.data ?? []) as { kind: ReminderKind }[]) week[r.kind] += 1;
  return { ready: true, bot, settings, week, turned_off: off.count ?? 0 };
}

// ---------- A student's choice ----------

export type MyReminders = { ready: boolean; linked: boolean; on: boolean };

export async function myReminders(userId: string): Promise<MyReminders> {
  const [pref, profile] = await Promise.all([
    db.from("aw_reminder_prefs").select("enabled").eq("user_id", userId).maybeSingle(),
    db.from("profiles").select("telegram_id").eq("user_id", userId).maybeSingle(),
  ]);
  const linked = Boolean((profile.data as { telegram_id: number | null } | null)?.telegram_id);
  if (pref.error) {
    if (missing(pref.error.message)) return { ready: false, linked, on: false };
    throw new Error(pref.error.message);
  }
  return {
    ready: true,
    linked,
    on: (pref.data as { enabled: boolean } | null)?.enabled ?? true,
  };
}

export async function setMyReminders(userId: string, on: boolean): Promise<MyReminders> {
  const { error } = await db
    .from("aw_reminder_prefs")
    .upsert(
      { user_id: userId, enabled: on, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
  if (error) throw new Error(missing(error.message) ? REMINDERS_MIGRATION_NEEDED : error.message);
  return myReminders(userId);
}

// ---------- Sending ----------

type ActiveSub = {
  id: string;
  user_id: string;
  plan_id: string;
  plan: Plan;
  status: string;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
};

type Outbox = {
  user_id: string;
  kind: ReminderKind;
  ref: string;
  text: string;
  // The message's button; "Open answer writing" when not set.
  button?: { text: string; url: string };
};

// Claims the reminder, then sends it. A failure other than the student having
// blocked the bot gives the claim back, so the next tick tries again.
async function deliver(
  token: string,
  chatId: number,
  o: Outbox,
): Promise<"sent" | "skip" | "stop"> {
  const claim = await db
    .from("aw_reminders")
    .insert({ user_id: o.user_id, kind: o.kind, ref: o.ref });
  if (claim.error) {
    if (/duplicate key/i.test(claim.error.message)) return "skip";
    if (missing(claim.error.message)) return "stop";
    throw new Error(claim.error.message);
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: o.text,
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: [
          [o.button ?? { text: "Open answer writing", url: `${siteUrl()}/answer-writing` }],
        ],
      },
    }),
  }).catch(() => null);
  if (res?.ok || res?.status === 403 || res?.status === 400) return "sent";
  await db
    .from("aw_reminders")
    .delete()
    .eq("user_id", o.user_id)
    .eq("kind", o.kind)
    .eq("ref", o.ref);
  return res?.status === 429 ? "stop" : "skip";
}

// Questions answered in today's daily copies, per student.
async function usedToday(userIds: string[], today: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!userIds.length) return out;
  const rows = (cols: string) =>
    inPieces<{ user_id: string; question_count?: number }>(userIds, (piece) =>
      db
        .from("aw_copies")
        .select(cols)
        .eq("kind", "daily")
        .neq("status", "draft")
        .gte("created_at", `${today}T00:00:00+05:30`)
        .in("user_id", piece)
        .limit(20_000),
    );
  let list: { user_id: string; question_count?: number }[];
  try {
    list = await rows("user_id, question_count");
  } catch (e) {
    // Before the subjects migration each copy counts one.
    if (!missing((e as Error).message)) throw e;
    list = await rows("user_id");
  }
  for (const r of list) out.set(r.user_id, (out.get(r.user_id) ?? 0) + (r.question_count ?? 1));
  return out;
}

// Unused full sheet checks and calls, per plan bought.
async function creditsLeft(
  subIds: string[],
): Promise<Map<string, { paper: number; call: number }>> {
  const out = new Map<string, { paper: number; call: number }>();
  if (!subIds.length) return out;
  const rows = await inPieces<{ subscription_id: string; kind: "paper" | "call"; delta: number }>(
    subIds,
    (piece) =>
      db
        .from("aw_credits")
        .select("subscription_id, kind, delta")
        .in("subscription_id", piece)
        .limit(50_000),
  );
  for (const r of rows) {
    const c = out.get(r.subscription_id) ?? { paper: 0, call: 0 };
    c[r.kind] += r.delta;
    out.set(r.subscription_id, c);
  }
  return out;
}

// Works out the reminders due now and sends them. Returns how many went out.
export async function remindersStep(now: Date = new Date()): Promise<number> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return 0;
  const settings = await reminderSettings();
  if (!settings.enabled) return 0;
  const morning = inWindow(now, settings.morning, MORNING_WINDOW_HOURS);
  const evening = inWindow(now, settings.evening, EVENING_WINDOW_HOURS);
  const today = istDayOf(now);

  // Quick stop before the migration.
  const probe = await db.from("aw_reminders").select("user_id").limit(1);
  if (probe.error) {
    if (missing(probe.error.message)) return 0;
    throw new Error(probe.error.message);
  }

  const { data: subData, error: subError } = await db
    .from("aw_subscriptions")
    .select("id, user_id, plan_id, plan, status, starts_at, ends_at, created_at")
    .eq("status", "active")
    .not("user_id", "is", null)
    .gt("ends_at", now.toISOString())
    .limit(20_000);
  if (subError) {
    if (missing(subError.message)) return 0;
    throw new Error(subError.message);
  }
  // Renewals bought to start later count only for "already renewed".
  const bought = (subData ?? []) as ActiveSub[];
  const subs = bought.filter((s) => isRunning(s, now));
  if (!subs.length) return 0;

  // Only students with Telegram linked who haven't turned reminders off.
  const userIds = [...new Set(subs.map((s) => s.user_id))];
  const [profiles, prefs] = await Promise.all([
    inPieces<{ user_id: string; telegram_id: number }>(userIds, (piece) =>
      db
        .from("profiles")
        .select("user_id, telegram_id")
        .in("user_id", piece)
        .not("telegram_id", "is", null),
    ),
    inPieces<{ user_id: string }>(userIds, (piece) =>
      db.from("aw_reminder_prefs").select("user_id").eq("enabled", false).in("user_id", piece),
    ),
  ]);
  const off = new Set(prefs.map((p) => p.user_id));
  const chat = new Map<string, number>();
  for (const p of profiles) if (!off.has(p.user_id)) chat.set(p.user_id, p.telegram_id);
  if (!chat.size) return 0;

  const series = await seriesPlanIds();
  const outbox: Outbox[] = [];

  // Daily answers: the morning note and, if nothing was sent, the evening nudge.
  if (morning || evening) {
    const allowance = new Map<string, number>();
    const planIds = new Map<string, string[]>();
    for (const s of subs) {
      const n = s.plan.daily_answers ?? 0;
      if (n <= 0 || !chat.has(s.user_id)) continue;
      allowance.set(s.user_id, (allowance.get(s.user_id) ?? 0) + n);
      planIds.set(s.user_id, [...(planIds.get(s.user_id) ?? []), s.plan_id]);
    }
    const students = [...allowance.keys()];
    const used = await usedToday(students, today);
    const { data: qs } = morning
      ? await db
          .from("aw_questions")
          .select("title, body, plan_ids")
          .eq("day", today)
          .order("position")
      : { data: [] };
    const questions = (qs ?? []) as { title: string; body: string; plan_ids: string[] }[];
    for (const u of students) {
      const left = Math.max(0, allowance.get(u)! - (used.get(u) ?? 0));
      if (morning && left > 0) {
        const mine = questions
          .filter((q) => questionForPlans(q.plan_ids ?? [], planIds.get(u)!))
          .map((q) => (q.title || q.body).replace(/\s+/g, " ").trim().slice(0, 90));
        outbox.push({
          user_id: u,
          kind: "morning",
          ref: today,
          text: morningText({ answers: left, questions: mine }),
        });
      }
      if (evening && !used.get(u)) {
        outbox.push({ user_id: u, kind: "evening", ref: today, text: eveningText({ left }) });
      }
    }
  }

  // Tests closing soon with no answer sheet sent.
  const seriesSubs = subs.filter((s) => series.has(s.plan_id) && chat.has(s.user_id));
  if (seriesSubs.length) {
    const { data: sRows } = await db
      .from("aw_series")
      .select("id, name, plan_id")
      .in("plan_id", [...new Set(seriesSubs.map((s) => s.plan_id))]);
    const seriesRows = (sRows ?? []) as { id: string; name: string; plan_id: string }[];
    if (seriesRows.length) {
      const { data: tRows } = await db
        .from("aw_tests")
        .select("id, series_id, title, opens_at, due_at")
        .in(
          "series_id",
          seriesRows.map((s) => s.id),
        )
        .lte("opens_at", now.toISOString())
        .gt("due_at", now.toISOString());
      const tests = (
        (tRows ?? []) as {
          id: string;
          series_id: string;
          title: string;
          opens_at: string;
          due_at: string;
        }[]
      ).filter((t) => testDueSoon(t, now));
      if (tests.length) {
        const { data: sentRows } = await db
          .from("aw_copies")
          .select("user_id, test_id")
          .eq("kind", "test")
          .neq("status", "draft")
          .in(
            "test_id",
            tests.map((t) => t.id),
          );
        const sent = new Set(
          ((sentRows ?? []) as { user_id: string; test_id: string }[]).map(
            (r) => `${r.user_id}|${r.test_id}`,
          ),
        );
        for (const t of tests) {
          const s = seriesRows.find((x) => x.id === t.series_id)!;
          const takers = new Set(
            seriesSubs.filter((x) => x.plan_id === s.plan_id).map((x) => x.user_id),
          );
          for (const u of takers) {
            if (sent.has(`${u}|${t.id}`)) continue;
            outbox.push({
              user_id: u,
              kind: "test",
              ref: t.id,
              text: testText({ title: t.title, series: s.name, due_at: t.due_at }),
            });
          }
        }
      }
    }
  }

  // Plans ending soon and not renewed: unused checks or calls, and a renew button.
  const ending = subs.filter(
    (s) =>
      !series.has(s.plan_id) &&
      chat.has(s.user_id) &&
      planEndingSoon(s.ends_at, now) &&
      !renewedAfter(s, bought),
  );
  if (ending.length) {
    const credits = await creditsLeft(ending.map((s) => s.id));
    for (const s of ending) {
      const c = credits.get(s.id) ?? { paper: 0, call: 0 };
      outbox.push({
        user_id: s.user_id,
        kind: "plan_end",
        ref: s.id,
        text: planEndText({
          plan: s.plan.name,
          ends_at: s.ends_at!,
          paper: Math.max(0, c.paper),
          calls: Math.max(0, c.call),
        }),
        button: { text: "Renew my plan", url: `${siteUrl()}/answer-writing#renew` },
      });
    }
  }

  if (!outbox.length) return 0;
  // Skip what was already sent, in one read.
  const refs = [...new Set(outbox.map((o) => o.ref))];
  const done = await inPieces<{ user_id: string; kind: string; ref: string }>(
    [...new Set(outbox.map((o) => o.user_id))],
    (piece) =>
      db.from("aw_reminders").select("user_id, kind, ref").in("user_id", piece).in("ref", refs),
  );
  const already = new Set(done.map((d) => `${d.user_id}|${d.kind}|${d.ref}`));
  const t0 = Date.now();
  let sentCount = 0;
  for (const o of outbox) {
    if (already.has(`${o.user_id}|${o.kind}|${o.ref}`)) continue;
    if (sentCount >= MAX_SENDS || Date.now() - t0 > BUDGET_MS) break;
    const r = await deliver(token, chat.get(o.user_id)!, o);
    if (r === "stop") break;
    if (r === "sent") sentCount++;
  }
  return sentCount;
}
