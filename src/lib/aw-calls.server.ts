// Server-only: mentorship calls for RAS Mains answer writing. The table comes
// from migration 20261231130000_answer_writing_calls.sql; before it runs,
// students see "calls open soon" and mentors and the admin are asked for it.
//
// A student asks for a call with a topic, times that suit them and a phone
// number, spending one call credit. A mentor sets the time, with a meeting
// link or "I'll phone you", and afterwards marks it done (with notes for the
// student, and pay for the mentor) or missed. A call cancelled before it
// happens, by either side, gives the credit back.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { myAnswerWriting, studentNames, type Subscription } from "@/lib/aw-plans.server";
import { requireStaff, siteUrl, tellStudent } from "@/lib/aw-staff.server";
import {
  MAX_OPEN_CALLS,
  callTimeProblem,
  indianMobile,
  istTimeText,
  meetingLinkOk,
  type CallMode,
  type CallStatus,
} from "@/lib/aw-calls";

const db = supabaseAdmin as unknown as SupabaseClient;

export const CALLS_MIGRATION_NEEDED =
  "Mentorship calls aren't switched on yet (run the 20261231130000_answer_writing_calls migration).";

function isMissing(message: string | undefined) {
  return Boolean(
    message &&
    /aw_(calls|staff|credits|subscriptions)|call_id|rate_call_paise|schema cache|does not exist/i.test(
      message,
    ),
  );
}

function fail(error: { message: string } | null | undefined): never {
  throw new Error(
    isMissing(error?.message) ? CALLS_MIGRATION_NEEDED : (error?.message ?? "Failed"),
  );
}

export type Call = {
  id: string;
  user_id: string;
  subscription_id: string | null;
  topic: string;
  preferred: string;
  phone: string;
  status: CallStatus;
  mentor_id: string | null;
  scheduled_at: string | null;
  mode: CallMode | null;
  link: string;
  notes: string;
  cancel_reason: string;
  done_at: string | null;
  created_at: string;
};

const CALL_COLS =
  "id, user_id, subscription_id, topic, preferred, phone, status, mentor_id, scheduled_at, mode, link, notes, cancel_reason, done_at, created_at";

export type CallView = Call & { mentor: string | null; student: string };

async function views(calls: Call[], withStudents: boolean): Promise<CallView[]> {
  const mentorIds = [...new Set(calls.map((c) => c.mentor_id).filter(Boolean) as string[])];
  const { data } = mentorIds.length
    ? await db.from("aw_staff").select("user_id, name").in("user_id", mentorIds)
    : { data: [] };
  const mentors = new Map(
    ((data ?? []) as { user_id: string; name: string }[]).map((m) => [m.user_id, m.name]),
  );
  const students = withStudents
    ? await studentNames([...new Set(calls.map((c) => c.user_id))])
    : new Map<string, string>();
  return calls.map((c) => ({
    ...c,
    mentor: c.mentor_id ? (mentors.get(c.mentor_id) ?? "Your mentor") : null,
    student: students.get(c.user_id) ?? "",
  }));
}

async function loadCall(id: string): Promise<Call> {
  const { data, error } = await db.from("aw_calls").select(CALL_COLS).eq("id", id).maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("Call not found");
  return data as Call;
}

// ---------- Students ----------

export type StudentCalls = { ready: boolean; credits: number; calls: CallView[] };

export async function studentCalls(userId: string): Promise<StudentCalls> {
  const mine = await myAnswerWriting(userId);
  if (!mine.ready) return { ready: false, credits: 0, calls: [] };
  const { data, error } = await db
    .from("aw_calls")
    .select(CALL_COLS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) {
    if (isMissing(error.message)) return { ready: false, credits: mine.call_credits, calls: [] };
    fail(error);
  }
  return {
    ready: true,
    credits: mine.call_credits,
    calls: await views((data ?? []) as Call[], false),
  };
}

// Call credits left on each active plan, soonest-ending first.
async function callCreditsBySub(userId: string, active: Subscription[]) {
  if (!active.length) return [];
  const { data, error } = await db
    .from("aw_credits")
    .select("subscription_id, delta")
    .eq("user_id", userId)
    .eq("kind", "call")
    .in(
      "subscription_id",
      active.map((s) => s.id),
    );
  if (error) fail(error);
  const left = new Map<string, number>();
  for (const r of (data ?? []) as { subscription_id: string; delta: number }[]) {
    left.set(r.subscription_id, (left.get(r.subscription_id) ?? 0) + r.delta);
  }
  return [...active]
    .sort((a, b) => Date.parse(a.ends_at ?? "") - Date.parse(b.ends_at ?? ""))
    .map((s) => ({ sub: s, left: left.get(s.id) ?? 0 }))
    .filter((x) => x.left > 0);
}

const NO_CREDITS = "You have no mentorship calls left on your plans.";

export async function requestCall(
  userId: string,
  input: { topic: string; preferred: string; phone: string },
): Promise<Call> {
  const phone = indianMobile(input.phone);
  if (!phone) throw new Error("Enter a 10-digit Indian mobile number.");
  const mine = await myAnswerWriting(userId);
  if (!mine.ready) throw new Error(CALLS_MIGRATION_NEEDED);
  const credits = await callCreditsBySub(userId, mine.active);
  if (!credits.length) throw new Error(NO_CREDITS);

  const { count, error: countError } = await db
    .from("aw_calls")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .in("status", ["requested", "scheduled"]);
  if (countError) fail(countError);
  if ((count ?? 0) >= MAX_OPEN_CALLS)
    throw new Error(`You can have ${MAX_OPEN_CALLS} calls waiting at a time.`);

  const sub = credits[0].sub;
  const { data, error } = await db
    .from("aw_calls")
    .insert({
      user_id: userId,
      subscription_id: sub.id,
      topic: input.topic.trim(),
      preferred: input.preferred.trim(),
      phone,
    })
    .select(CALL_COLS)
    .single();
  if (error || !data) fail(error);
  const call = data as Call;

  const { error: spendError } = await db.from("aw_credits").insert({
    user_id: userId,
    subscription_id: sub.id,
    kind: "call",
    delta: -1,
    reason: "call",
    call_id: call.id,
  });
  // Two requests at the same moment could both pass the check: if the plan's
  // calls went below zero, this one gives its credit back and is removed.
  const { data: all } = await db
    .from("aw_credits")
    .select("delta")
    .eq("user_id", userId)
    .eq("kind", "call")
    .eq("subscription_id", sub.id);
  const balance = ((all ?? []) as { delta: number }[]).reduce((n, r) => n + r.delta, 0);
  if (spendError || balance < 0) {
    await db.from("aw_credits").delete().eq("call_id", call.id);
    await db.from("aw_calls").delete().eq("id", call.id);
    if (spendError) fail(spendError);
    throw new Error(NO_CREDITS);
  }
  return call;
}

// Gives the call's credit back.
async function refund(callId: string) {
  await db.from("aw_credits").delete().eq("call_id", callId);
}

// The student cancels a call no mentor has set a time for yet.
export async function cancelMyCall(userId: string, callId: string) {
  const { data, error } = await db
    .from("aw_calls")
    .update({
      status: "cancelled",
      cancel_reason: "Cancelled by you",
      updated_at: new Date().toISOString(),
    })
    .eq("id", callId)
    .eq("user_id", userId)
    .eq("status", "requested")
    .select("id")
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("A mentor has already set a time. Ask them to move or cancel it.");
  await refund(callId);
}

// ---------- Mentors ----------

export type MentorCalls = {
  ready: boolean;
  requested: CallView[];
  mine: CallView[];
  recent: CallView[];
};

export async function mentorCalls(userId: string): Promise<MentorCalls> {
  await requireStaff(userId, true);
  const [reqRes, mineRes, recentRes] = await Promise.all([
    db.from("aw_calls").select(CALL_COLS).eq("status", "requested").order("created_at").limit(100),
    db
      .from("aw_calls")
      .select(CALL_COLS)
      .eq("mentor_id", userId)
      .eq("status", "scheduled")
      .order("scheduled_at"),
    db
      .from("aw_calls")
      .select(CALL_COLS)
      .eq("mentor_id", userId)
      .in("status", ["done", "missed", "cancelled"])
      .order("updated_at", { ascending: false })
      .limit(20),
  ]);
  const error = reqRes.error ?? mineRes.error ?? recentRes.error;
  if (error) {
    if (isMissing(error.message)) return { ready: false, requested: [], mine: [], recent: [] };
    fail(error);
  }
  return {
    ready: true,
    requested: await views((reqRes.data ?? []) as Call[], true),
    mine: await views((mineRes.data ?? []) as Call[], true),
    recent: await views((recentRes.data ?? []) as Call[], true),
  };
}

// A mentor sets (or moves) the time of a call.
export async function scheduleCall(
  userId: string,
  input: { call_id: string; scheduled_at: string; mode: CallMode; link: string },
): Promise<Call> {
  await requireStaff(userId, true);
  const problem = callTimeProblem(input.scheduled_at);
  if (problem) throw new Error(problem);
  const link = input.mode === "video" ? input.link.trim() : "";
  if (input.mode === "video" && !meetingLinkOk(link))
    throw new Error("Add the meeting link (https://…), or choose a phone call.");

  const call = await loadCall(input.call_id);
  const moving = call.status === "scheduled";
  if (!(call.status === "requested" || (moving && call.mentor_id === userId)))
    throw new Error("Another mentor has this call.");

  const at = new Date(input.scheduled_at).toISOString();
  const { data, error } = await db
    .from("aw_calls")
    .update({
      status: "scheduled",
      mentor_id: userId,
      scheduled_at: at,
      mode: input.mode,
      link,
      updated_at: new Date().toISOString(),
    })
    .eq("id", call.id)
    .eq("status", call.status)
    // Two mentors picking the same request: one wins.
    .or(moving ? `mentor_id.eq.${userId}` : "mentor_id.is.null")
    .select(CALL_COLS)
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("Another mentor just took this call.");
  const how =
    input.mode === "video" ? `Join here: ${link}` : `Your mentor will phone you on ${call.phone}.`;
  await tellStudent(
    call.user_id,
    `📞 Your mentorship call is ${moving ? "moved to" : "set for"} ${istTimeText(at)} (India time).\n` +
      `${how}\nDetails: ${siteUrl()}/answer-writing`,
  ).catch((e) => console.warn("answer writing: call message failed", (e as Error).message));
  return data as Call;
}

// After the call: done (notes for the student; the mentor is paid) or missed
// (the student didn't come; the credit is used).
export async function finishCall(
  userId: string,
  input: { call_id: string; outcome: "done" | "missed"; notes: string },
): Promise<Call> {
  const me = await requireStaff(userId, true);
  const call = await loadCall(input.call_id);
  if (call.status !== "scheduled" || call.mentor_id !== userId)
    throw new Error("This isn't one of your scheduled calls.");
  if (call.scheduled_at && Date.parse(call.scheduled_at) > Date.now())
    throw new Error("The call hasn't happened yet.");
  const now = new Date().toISOString();
  const { data, error } = await db
    .from("aw_calls")
    .update({
      status: input.outcome,
      notes: input.notes.trim(),
      done_at: now,
      updated_at: now,
    })
    .eq("id", call.id)
    .eq("status", "scheduled")
    .select(CALL_COLS)
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("This call was just changed.");
  if (input.outcome === "done") {
    const rate = await callRate(me.user_id);
    await db
      .from("aw_earnings")
      .upsert(
        { staff_id: userId, call_id: call.id, amount_paise: rate },
        { onConflict: "call_id", ignoreDuplicates: true },
      );
    if (input.notes.trim()) {
      await tellStudent(
        call.user_id,
        `📝 Notes from your mentorship call are on ${siteUrl()}/answer-writing`,
      ).catch(() => undefined);
    }
  }
  return data as Call;
}

async function callRate(staffId: string): Promise<number> {
  const { data } = await db
    .from("aw_staff")
    .select("rate_call_paise")
    .eq("user_id", staffId)
    .maybeSingle();
  return (data as { rate_call_paise: number } | null)?.rate_call_paise ?? 0;
}

// A mentor cancels a call before it happens; the student gets the credit back.
export async function mentorCancelCall(
  userId: string,
  input: { call_id: string; reason: string },
): Promise<void> {
  await requireStaff(userId, true);
  const reason = input.reason.trim();
  if (!reason) throw new Error("Tell the student why.");
  const call = await loadCall(input.call_id);
  if (!(call.status === "requested" || (call.status === "scheduled" && call.mentor_id === userId)))
    throw new Error("This call can't be cancelled by you.");
  const { data, error } = await db
    .from("aw_calls")
    .update({
      status: "cancelled",
      cancel_reason: reason,
      mentor_id: call.mentor_id ?? userId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", call.id)
    .eq("status", call.status)
    .select("id")
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("This call was just changed.");
  await refund(call.id);
  await tellStudent(
    call.user_id,
    `Your mentorship call was cancelled: ${reason}\nThe call is back on your plan; ask for another at ${siteUrl()}/answer-writing`,
  ).catch(() => undefined);
}

// ---------- Admin (callers check the admin role first) ----------

export async function adminCalls(
  status: CallStatus | "all",
): Promise<{ ready: boolean; calls: CallView[] }> {
  let q = db
    .from("aw_calls")
    .select(CALL_COLS)
    .order("created_at", { ascending: false })
    .limit(300);
  if (status !== "all") q = q.eq("status", status);
  const { data, error } = await q;
  if (error) {
    if (isMissing(error.message)) return { ready: false, calls: [] };
    fail(error);
  }
  return { ready: true, calls: await views((data ?? []) as Call[], true) };
}
