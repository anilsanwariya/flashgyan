// Server-only: evaluators and mentors checking RAS Mains answer copies. Tables
// come from migration 20261231120000_answer_writing_staff.sql; before it runs,
// the checking page and the admin Staff section ask for it.
//
// Flow: a submitted copy waits in the queue; an evaluator takes it (theirs for
// LOCK_HOURS), downloads it, checks it on paper or in a notes app, uploads the
// checked PDF (matched by the copy code), gives marks and feedback and sends it
// to a mentor. The mentor approves it (the student sees it, the evaluator earns
// their rate) or sends it back with a note. A mentor's own checking needs no
// second approval.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Precheck } from "@/lib/aw-precheck.server";
import { modelsFor, modelView, type ModelView } from "@/lib/aw-model.server";
import type { Audit } from "@/lib/aw-audit";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { studentNames, findStudent } from "@/lib/aw-plans.server";
import {
  NO_EXTRAS,
  copyExtras,
  ratingsByEvaluator,
  recentRatings,
  type CopyExtras,
  type RecentRating,
} from "@/lib/aw-copy-extras.server";
import type { RatingSummary } from "@/lib/aw-copy-rules";
import {
  COPY_COLS,
  checkUploadedPdf,
  logEvent,
  questionTitles,
  studentProgress,
  type StudentProgress,
  store,
  type Copy,
} from "@/lib/aw-copies.server";
import { LOCK_HOURS, MAX_HELD, isLate, isTakeable, marksValid } from "@/lib/aw-copies";
import type { PayoutRecord } from "@/lib/aw-payouts.server";
import { checkedCaption } from "../../supabase/functions/_shared/aw-bot-link.ts";

const db = supabaseAdmin as unknown as SupabaseClient;

export const STAFF_MIGRATION_NEEDED =
  "Checking isn't switched on yet (run the 20261231120000_answer_writing_staff migration).";

function isMissing(message: string | undefined) {
  return Boolean(
    message &&
    /aw_(staff|earnings|copies|copy_events)|evaluator_id|locked_until|reviewer_id|review_note|sent_back|taken_at|schema cache|does not exist/i.test(
      message,
    ),
  );
}

function fail(error: { message: string } | null | undefined): never {
  throw new Error(
    isMissing(error?.message) ? STAFF_MIGRATION_NEEDED : (error?.message ?? "Failed"),
  );
}

export type StaffRole = "evaluator" | "mentor";

export type MyPayout = Omit<PayoutRecord, "name" | "staff_id">;

export type Staff = {
  user_id: string;
  role: StaffRole;
  name: string;
  phone: string;
  rate_daily_paise: number;
  rate_paper_paise: number;
  active: boolean;
  created_at: string;
};

const STAFF_COLS =
  "user_id, role, name, phone, rate_daily_paise, rate_paper_paise, active, created_at";

export type StaffCopy = Copy & {
  evaluator_id: string | null;
  locked_until: string | null;
  taken_at: string | null;
  reviewer_id: string | null;
  review_note: string;
  sent_back: number;
};

export const STAFF_COPY_COLS = `${COPY_COLS}, evaluator_id, locked_until, taken_at, reviewer_id, review_note, sent_back`;

export type CopyCard = StaffCopy &
  CopyExtras & {
    student: string;
    question_title: string | null;
    question_marks: number | null;
    evaluator: string | null;
    late: boolean;
    // The AI pre-check, if one was run and kept, and whether one can be run
    // (on a plan that includes it).
    ai_precheck: Precheck | null;
    precheck_on: boolean;
    // The AI audit of the checking, and whether the plan includes it.
    ai_audit: Audit | null;
    audit_on: boolean;
    // A daily question's model answer, to check against.
    model: ModelView | null;
  };

export async function staffRow(userId: string): Promise<Staff | null> {
  const { data, error } = await db
    .from("aw_staff")
    .select(STAFF_COLS)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail(error);
  return (data as Staff | null) ?? null;
}

// The caller's staff record; throws unless they are active staff (a mentor
// when `mentor` is set).
export async function requireStaff(userId: string, mentor = false): Promise<Staff> {
  const me = await staffRow(userId);
  if (!me || !me.active) throw new Error("This page is for answer checking staff.");
  if (mentor && me.role !== "mentor") throw new Error("Only mentors can do this.");
  return me;
}

async function questionMarks(ids: string[]) {
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const { data } = await db
    .from("aw_questions")
    .select("id, marks")
    .in("id", [...new Set(ids)]);
  for (const q of (data ?? []) as { id: string; marks: number }[]) out.set(q.id, q.marks);
  return out;
}

export async function cards(copies: StaffCopy[]): Promise<CopyCard[]> {
  const qIds = copies.map((c) => c.question_id).filter(Boolean) as string[];
  const people = [
    ...new Set([
      ...copies.map((c) => c.user_id),
      ...(copies.map((c) => c.evaluator_id).filter(Boolean) as string[]),
    ]),
  ];
  const ids = copies.map((c) => c.id);
  const [names, titles, marks, staffNames, prechecks, audits, plans, models, extras] =
    await Promise.all([
      studentNames(people),
      questionTitles(qIds),
      questionMarks(qIds),
      staffNameMap(),
      storedAi<Precheck>(ids, "ai_precheck"),
      storedAi<Audit>(ids, "ai_audit"),
      planAiOptions(copies.map((c) => c.subscription_id).filter(Boolean) as string[]),
      modelsFor(qIds).catch(() => null),
      copyExtras(ids),
    ]);
  const views = new Map<string, ModelView>();
  for (const [id, m] of models ?? []) views.set(id, await modelView(m));
  return copies.map((c) => {
    const plan = plans.get(c.subscription_id ?? "");
    return {
      ...c,
      ...(extras.get(c.id) ?? NO_EXTRAS),
      student: names.get(c.user_id) ?? c.user_id.slice(0, 8),
      question_title: c.question_id ? (titles.get(c.question_id) ?? null) : null,
      question_marks: c.question_id ? (marks.get(c.question_id) ?? null) : null,
      evaluator: c.evaluator_id
        ? staffNames.get(c.evaluator_id) || names.get(c.evaluator_id) || null
        : null,
      late: c.status !== "checked" && c.status !== "rejected" && isLate(c.submitted_at),
      ai_precheck: prechecks.get(c.id) ?? null,
      precheck_on: Boolean(plan?.ai_precheck),
      ai_audit: audits.get(c.id) ?? null,
      audit_on: Boolean(plan?.ai_audit),
      model: c.question_id ? (views.get(c.question_id) ?? null) : null,
    };
  });
}

// The AI options of each subscription's plan (as bought).
async function planAiOptions(
  subIds: string[],
): Promise<Map<string, { ai_precheck?: boolean; ai_audit?: boolean }>> {
  if (!subIds.length) return new Map();
  const { data } = await db
    .from("aw_subscriptions")
    .select("id, plan")
    .in("id", [...new Set(subIds)]);
  return new Map(
    (
      (data ?? []) as {
        id: string;
        plan: { ai_precheck?: boolean; ai_audit?: boolean } | null;
      }[]
    ).map((s) => [s.id, s.plan ?? {}]),
  );
}

// A kept AI result (pre-check or audit) for each copy that has one; none before
// its migration runs, and each column is read on its own so one missing column
// doesn't hide the other.
async function storedAi<T>(
  copyIds: string[],
  column: "ai_precheck" | "ai_audit",
): Promise<Map<string, T>> {
  const out = new Map<string, T>();
  if (!copyIds.length) return out;
  const { data, error } = await db
    .from("aw_copies")
    .select(`id, ${column}`)
    .in("id", copyIds)
    .not(column, "is", null);
  if (error) return out;
  for (const r of (data ?? []) as unknown as Record<string, unknown>[]) {
    out.set(r.id as string, r[column] as T);
  }
  return out;
}

export async function staffNameMap() {
  const { data } = await db.from("aw_staff").select("user_id, name");
  return new Map(
    ((data ?? []) as { user_id: string; name: string }[]).map((s) => [s.user_id, s.name]),
  );
}

async function loadCopy(copyId: string): Promise<StaffCopy> {
  const { data, error } = await db
    .from("aw_copies")
    .select(STAFF_COPY_COLS)
    .eq("id", copyId)
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("Copy not found");
  return data as StaffCopy;
}

// ---------- The checking desk ----------

export type TeamMember = {
  user_id: string;
  name: string;
  role: StaffRole;
  active: boolean;
  checking: number;
  in_review: number;
  done: number;
  done_week: number;
  late: number;
  // Students' stars for the copies they checked.
  rating: RatingSummary;
};

export type TeamRating = RecentRating & { evaluator: string | null; student: string };

export type StaffDesk = {
  ready: boolean;
  me: Staff | null;
  queue: CopyCard[];
  queue_total: number;
  mine: CopyCard[];
  // Mentors: copies waiting for approval, and the team's work.
  review: CopyCard[];
  team: TeamMember[];
  // Mentors: the latest ratings, with comments.
  ratings: TeamRating[];
  earned: { unpaid_paise: number; paid_paise: number; copies: number };
  // Their recent payouts (empty until the payouts migration runs).
  payouts: MyPayout[];
  // The staff member's own average from students' ratings.
  my_rating: RatingSummary;
};

const EMPTY_DESK: StaffDesk = {
  ready: true,
  me: null,
  queue: [],
  queue_total: 0,
  mine: [],
  review: [],
  team: [],
  ratings: [],
  earned: { unpaid_paise: 0, paid_paise: 0, copies: 0 },
  payouts: [],
  my_rating: { average: null, count: 0 },
};

export async function staffDesk(userId: string): Promise<StaffDesk> {
  let me: Staff | null;
  try {
    me = await staffRow(userId);
  } catch (e) {
    if ((e as Error).message === STAFF_MIGRATION_NEEDED) return { ...EMPTY_DESK, ready: false };
    throw e;
  }
  if (!me || !me.active) return { ...EMPTY_DESK, me };

  const nowIso = new Date().toISOString();
  const [queueRes, mineRes, earnRes, ratings, payouts] = await Promise.all([
    db
      .from("aw_copies")
      .select(STAFF_COPY_COLS, { count: "exact" })
      .or(`status.eq.submitted,and(status.eq.checking,locked_until.lt.${nowIso})`)
      .order("submitted_at")
      .limit(60),
    db
      .from("aw_copies")
      .select(STAFF_COPY_COLS)
      .eq("evaluator_id", userId)
      .in("status", ["checking", "review"])
      .order("taken_at"),
    db.from("aw_earnings").select("amount_paise, paid_at").eq("staff_id", userId),
    ratingsByEvaluator(),
    import("@/lib/aw-payouts.server").then((m) => m.myPayouts(userId)),
  ]);
  if (queueRes.error) fail(queueRes.error);
  if (mineRes.error) fail(mineRes.error);
  if (earnRes.error) fail(earnRes.error);

  const earnings = (earnRes.data ?? []) as { amount_paise: number; paid_at: string | null }[];
  const mineCopies = ((mineRes.data ?? []) as StaffCopy[]).filter(
    // A copy whose lock ran out is back in the queue, unless it's with a mentor.
    (c) => c.status === "review" || !isTakeable(c),
  );
  const desk: StaffDesk = {
    ready: true,
    me,
    queue: await cards((queueRes.data ?? []) as StaffCopy[]),
    queue_total: queueRes.count ?? 0,
    mine: await cards(mineCopies),
    review: [],
    team: [],
    ratings: [],
    my_rating: ratings.get(userId) ?? { average: null, count: 0 },
    earned: {
      unpaid_paise: earnings.filter((e) => !e.paid_at).reduce((n, e) => n + e.amount_paise, 0),
      paid_paise: earnings.filter((e) => e.paid_at).reduce((n, e) => n + e.amount_paise, 0),
      copies: earnings.length,
    },
    payouts,
  };
  if (me.role === "mentor") {
    const { data, error } = await db
      .from("aw_copies")
      .select(STAFF_COPY_COLS)
      .eq("status", "review")
      .order("updated_at")
      .limit(100);
    if (error) fail(error);
    desk.review = await cards((data ?? []) as StaffCopy[]);
    desk.team = await teamWork(ratings);
    desk.ratings = await teamRatings();
  }
  return desk;
}

// Each staff member's current, waiting and finished copies.
export async function teamWork(given?: Map<string, RatingSummary>): Promise<TeamMember[]> {
  const ratings = given ?? (await ratingsByEvaluator());
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [staffRes, copiesRes] = await Promise.all([
    db.from("aw_staff").select(STAFF_COLS).order("name"),
    db
      .from("aw_copies")
      .select("evaluator_id, status, locked_until, submitted_at, checked_at")
      .not("evaluator_id", "is", null)
      .in("status", ["checking", "review", "checked"])
      .limit(10_000),
  ]);
  if (staffRes.error) fail(staffRes.error);
  if (copiesRes.error) fail(copiesRes.error);
  const rows = (copiesRes.data ?? []) as {
    evaluator_id: string;
    status: string;
    locked_until: string | null;
    submitted_at: string | null;
    checked_at: string | null;
  }[];
  const now = new Date();
  return ((staffRes.data ?? []) as Staff[]).map((s) => {
    const own = rows.filter((r) => r.evaluator_id === s.user_id);
    const checking = own.filter(
      (r) =>
        r.status === "checking" && r.locked_until && Date.parse(r.locked_until) > now.getTime(),
    );
    const inReview = own.filter((r) => r.status === "review");
    const done = own.filter((r) => r.status === "checked");
    return {
      user_id: s.user_id,
      name: s.name || s.user_id.slice(0, 8),
      role: s.role,
      active: s.active,
      checking: checking.length,
      in_review: inReview.length,
      done: done.length,
      done_week: done.filter((r) => r.checked_at && r.checked_at >= weekAgo).length,
      late: [...checking, ...inReview].filter((r) => isLate(r.submitted_at, now)).length,
      rating: ratings.get(s.user_id) ?? { average: null, count: 0 },
    };
  });
}

// The latest ratings with who checked and who rated.
export async function teamRatings(): Promise<TeamRating[]> {
  const rows = await recentRatings();
  if (!rows.length) return [];
  const [staff, names] = await Promise.all([
    staffNameMap(),
    studentNames([...new Set(rows.map((r) => r.user_id))]),
  ]);
  return rows.map((r) => ({
    ...r,
    evaluator: r.evaluator_id ? (staff.get(r.evaluator_id) ?? null) : null,
    student: names.get(r.user_id) ?? r.user_id.slice(0, 8),
  }));
}

// Takes a copy from the queue for LOCK_HOURS.
export async function takeCopy(userId: string, copyId: string): Promise<StaffCopy> {
  await requireStaff(userId);
  const { count, error: countError } = await db
    .from("aw_copies")
    .select("id", { count: "exact", head: true })
    .eq("evaluator_id", userId)
    .eq("status", "checking")
    .gt("locked_until", new Date().toISOString());
  if (countError) fail(countError);
  if ((count ?? 0) >= MAX_HELD)
    throw new Error(`Finish a copy first: you can hold ${MAX_HELD} at a time.`);

  const now = new Date();
  const nowIso = now.toISOString();
  const { data, error } = await db
    .from("aw_copies")
    .update({
      status: "checking",
      evaluator_id: userId,
      taken_at: nowIso,
      locked_until: new Date(now.getTime() + LOCK_HOURS * 3_600_000).toISOString(),
      updated_at: nowIso,
    })
    .eq("id", copyId)
    // Only if nobody else holds it (two people tapping at once: one wins).
    .or(`status.eq.submitted,and(status.eq.checking,locked_until.lt.${nowIso})`)
    .select(STAFF_COPY_COLS)
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("Someone else took this copy. Pick another.");
  await logEvent(copyId, userId, "taken");
  return data as StaffCopy;
}

// Puts a held copy back in the queue.
export async function releaseCopy(userId: string, copyId: string) {
  await requireStaff(userId);
  const { data, error } = await db
    .from("aw_copies")
    .update({
      status: "submitted",
      evaluator_id: null,
      locked_until: null,
      taken_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", copyId)
    .eq("evaluator_id", userId)
    .eq("status", "checking")
    .select("id, checked_path")
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("This copy isn't with you.");
  const row = data as { checked_path: string | null };
  if (row.checked_path) {
    await store().remove([row.checked_path]);
    await db.from("aw_copies").update({ checked_path: null }).eq("id", copyId);
  }
  await logEvent(copyId, userId, "released");
}

// The checker's own copy, still being checked and still theirs.
async function heldCopy(userId: string, copyId: string): Promise<StaffCopy> {
  const copy = await loadCopy(copyId);
  if (copy.evaluator_id !== userId || copy.status !== "checking")
    throw new Error("This copy isn't with you.");
  if (isTakeable(copy))
    throw new Error("Your time on this copy ran out. Take it again from the queue.");
  return copy;
}

// A download link for the answer (or the checked copy). Staff can open the
// copies they hold; mentors can open any sent copy.
export async function staffCopyUrl(userId: string, copyId: string, which: "answer" | "checked") {
  const me = await requireStaff(userId);
  const copy = await loadCopy(copyId);
  if (copy.status === "draft") throw new Error("Copy not found");
  if (me.role !== "mentor" && copy.evaluator_id !== userId)
    throw new Error("Take this copy first.");
  const path = which === "answer" ? copy.answer_path : copy.checked_path;
  // Saved as AW-001234.pdf (checked: AW-001234-checked.pdf), so notes apps keep the code.
  const { data } = path
    ? await store().createSignedUrl(path, 900, {
        download: which === "answer" ? `${copy.code}.pdf` : `${copy.code}-checked.pdf`,
      })
    : { data: null };
  const url = data?.signedUrl;
  if (!url) throw new Error(which === "checked" ? "No checked copy yet" : "File not found");
  return { url, code: copy.code };
}

// A link to upload the checked PDF of a held copy.
export async function checkedUploadUrl(userId: string, copyId: string) {
  await requireStaff(userId);
  const copy = await heldCopy(userId, copyId);
  const path = `checked/${copy.code}-${Date.now()}.pdf`;
  const up = await store().createSignedUploadUrl(path);
  if (up.error || !up.data) fail(up.error);
  return { path, token: up.data.token, code: copy.code };
}

// Puts an uploaded checked PDF on its copy, replacing any earlier upload.
export async function attachChecked(userId: string, copyId: string, path: string) {
  await requireStaff(userId);
  const copy = await heldCopy(userId, copyId);
  if (!path.startsWith(`checked/${copy.code}-`) || !path.endsWith(".pdf"))
    throw new Error("That upload belongs to another copy.");
  let pages: number;
  try {
    pages = await checkUploadedPdf(path);
  } catch (e) {
    await store().remove([path]);
    throw e;
  }
  const { error } = await db
    .from("aw_copies")
    .update({ checked_path: path, updated_at: new Date().toISOString() })
    .eq("id", copy.id);
  if (error) fail(error);
  if (copy.checked_path && copy.checked_path !== path) await store().remove([copy.checked_path]);
  await logEvent(copy.id, userId, "checked_uploaded", `${pages} pages`);
  return { code: copy.code, pages };
}

// The maximum marks for a copy: the question's for a daily answer, the
// test's for a test series answer sheet (kept on the copy when it started),
// otherwise what the checker enters (a full paper's total).
async function maxMarksFor(copy: StaffCopy, entered: number | null): Promise<number> {
  if (copy.kind === "test" && copy.max_marks) return Number(copy.max_marks);
  if (copy.kind === "daily" && copy.question_id) {
    const marks = await questionMarks([copy.question_id]);
    const m = marks.get(copy.question_id);
    if (m) return m;
  }
  if (entered == null) throw new Error("Enter the paper's total marks.");
  return entered;
}

// Sends a checked copy on: to a mentor, or straight to the student when the
// checker is a mentor.
export async function submitCheck(
  userId: string,
  input: { copy_id: string; marks: number; max_marks: number | null; feedback: string },
): Promise<StaffCopy> {
  const me = await requireStaff(userId);
  const copy = await heldCopy(userId, input.copy_id);
  if (!copy.checked_path) throw new Error("Upload the checked copy first.");
  const max = await maxMarksFor(copy, input.max_marks);
  if (!marksValid(input.marks, max))
    throw new Error(`Marks must be between 0 and ${max}, in whole or half marks.`);

  const now = new Date().toISOString();
  const { data, error } = await db
    .from("aw_copies")
    .update({
      status: "review",
      marks: input.marks,
      max_marks: max,
      feedback: input.feedback.trim(),
      updated_at: now,
    })
    .eq("id", copy.id)
    .eq("evaluator_id", userId)
    .eq("status", "checking")
    .select(STAFF_COPY_COLS)
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("This copy isn't with you.");
  await logEvent(copy.id, userId, "sent_for_review", `${input.marks}/${max}`);
  if (me.role === "mentor") return approve(userId, data as StaffCopy, "");
  return data as StaffCopy;
}

// Mentors: approve a checked copy, or send it back to its checker.
export async function reviewCopy(
  userId: string,
  input: { copy_id: string; approve: boolean; note: string },
): Promise<StaffCopy> {
  await requireStaff(userId, true);
  const copy = await loadCopy(input.copy_id);
  if (copy.status !== "review") throw new Error("This copy isn't waiting for approval.");
  if (input.approve) return approve(userId, copy, input.note.trim());

  const note = input.note.trim();
  if (!note) throw new Error("Say what needs fixing.");
  const now = new Date();
  const { data, error } = await db
    .from("aw_copies")
    .update({
      status: "checking",
      review_note: note,
      reviewer_id: userId,
      sent_back: copy.sent_back + 1,
      // A fresh day to fix it.
      locked_until: new Date(now.getTime() + LOCK_HOURS * 3_600_000).toISOString(),
      updated_at: now.toISOString(),
    })
    .eq("id", copy.id)
    .eq("status", "review")
    .select(STAFF_COPY_COLS)
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("Someone else just reviewed this copy.");
  await logEvent(copy.id, userId, "sent_back", note);
  return data as StaffCopy;
}

async function approve(userId: string, copy: StaffCopy, note: string): Promise<StaffCopy> {
  const now = new Date().toISOString();
  const { data, error } = await db
    .from("aw_copies")
    .update({
      status: "checked",
      checked_at: now,
      reviewer_id: userId,
      review_note: note,
      locked_until: null,
      updated_at: now,
    })
    .eq("id", copy.id)
    .eq("status", "review")
    .select(STAFF_COPY_COLS)
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("Someone else just reviewed this copy.");
  const approved = data as StaffCopy;
  await logEvent(copy.id, userId, "approved", note);

  if (approved.evaluator_id) {
    const checker = await staffRow(approved.evaluator_id);
    // A daily copy pays the daily rate for each question in it.
    const questions =
      approved.kind === "daily"
        ? ((await copyExtras([approved.id])).get(approved.id)?.question_count ?? 1)
        : 1;
    const amount = checker
      ? approved.kind === "daily"
        ? checker.rate_daily_paise * questions
        : checker.rate_paper_paise
      : 0;
    // One payment per copy, even if it's approved twice.
    await db
      .from("aw_earnings")
      .upsert(
        { staff_id: approved.evaluator_id, copy_id: approved.id, amount_paise: amount },
        { onConflict: "copy_id", ignoreDuplicates: true },
      );
  }
  await notifyStudent(approved).catch((e) =>
    console.warn("answer writing: checked-copy message failed", (e as Error).message),
  );
  return approved;
}

// Sends the student their checked copy on Telegram, if they use it: the PDF
// with the marks and feedback, then a daily question's model answer. Falls
// back to a message with a link when the file can't be sent.
async function notifyStudent(copy: StaffCopy) {
  const chatId = await telegramChat(copy.user_id);
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!chatId || !token) return;
  const { caption, rest } = checkedCaption({
    code: copy.code,
    daily: copy.kind === "daily",
    marks: copy.marks,
    maxMarks: copy.max_marks,
    feedback: copy.feedback,
  });
  const sent = copy.checked_path
    ? await sendFile(token, chatId, copy.checked_path, `${copy.code}-checked.pdf`, caption)
    : false;
  if (!sent) {
    await tellStudent(
      copy.user_id,
      `${caption}
See the checked copy: ${siteUrl()}/answer-writing`,
    );
    return;
  }
  if (rest) await telegramText(token, chatId, `📝 Feedback on ${copy.code}:\n\n${rest}`);
  if (copy.kind === "daily" && copy.question_id) {
    const m = (await modelsFor([copy.question_id]).catch(() => null))?.get(copy.question_id);
    if (m?.text.trim()) {
      const text = m.text.trim();
      await telegramText(
        token,
        chatId,
        `📘 Model answer\n\n${text.length > 3500 ? `${text.slice(0, 3500)}…\n\nThe full answer: ${siteUrl()}/answer-writing` : text}`,
      );
    }
    if (m?.path) {
      const ext = m.path.split(".").pop() ?? "pdf";
      await sendFile(token, chatId, m.path, `model-answer.${ext}`, "📘 Model answer");
    }
  }
}

export async function telegramChat(userId: string): Promise<number | null> {
  const { data } = await db
    .from("profiles")
    .select("telegram_id")
    .eq("user_id", userId)
    .maybeSingle();
  return (data as { telegram_id: number | null } | null)?.telegram_id ?? null;
}

export async function telegramText(token: string, chatId: number, text: string) {
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
  });
  if (!res.ok) throw new Error(`Telegram ${res.status}`);
}

// Uploads a file from the copies bucket to the chat (Telegram takes up to 50 MB).
export async function sendFile(
  token: string,
  chatId: number,
  path: string,
  name: string,
  caption: string,
): Promise<boolean> {
  const { data, error } = await store().download(path);
  if (error || !data || data.size > 49 * 1024 * 1024) return false;
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("caption", caption);
  form.append("document", data, name);
  const res = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) console.warn("answer writing: Telegram file", res.status, await res.text());
  return res.ok;
}

export function siteUrl() {
  return (process.env.SITE_URL || "https://www.flashgyan.com").replace(/\/$/, "");
}

// Sends a student a Telegram message, if they use Telegram and the bot is set up.
export async function tellStudent(userId: string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  const chatId = await telegramChat(userId);
  if (chatId) await telegramText(token, chatId, text);
}

// ---------- Admin (callers check the admin role first) ----------

export type StaffAdminRow = Staff & {
  account: string;
  // null until the calls migration runs.
  rate_call_paise: number | null;
  unpaid_paise: number;
  paid_paise: number;
  work: TeamMember | null;
};

export async function adminStaff(): Promise<{
  ready: boolean;
  staff: StaffAdminRow[];
  // When it was read: marking paid marks only earnings from up to then.
  as_of?: string;
}> {
  const asOf = new Date().toISOString();
  const { data, error } = await db.from("aw_staff").select(STAFF_COLS).order("created_at");
  if (error) {
    if (isMissing(error.message)) return { ready: false, staff: [] };
    fail(error);
  }
  const staff = (data ?? []) as Staff[];
  const [names, earnRes, work, callRates] = await Promise.all([
    studentNames(staff.map((s) => s.user_id)),
    db.from("aw_earnings").select("staff_id, amount_paise, paid_at").limit(50_000),
    teamWork(),
    db.from("aw_staff").select("user_id, rate_call_paise"),
  ]);
  if (earnRes.error) fail(earnRes.error);
  const callRate = new Map(
    callRates.error
      ? []
      : ((callRates.data ?? []) as { user_id: string; rate_call_paise: number }[]).map((r) => [
          r.user_id,
          r.rate_call_paise,
        ]),
  );
  const earnings = (earnRes.data ?? []) as {
    staff_id: string;
    amount_paise: number;
    paid_at: string | null;
  }[];
  return {
    ready: true,
    as_of: asOf,
    staff: staff.map((s) => {
      const own = earnings.filter((e) => e.staff_id === s.user_id);
      return {
        ...s,
        account: names.get(s.user_id) ?? s.user_id.slice(0, 8),
        rate_call_paise: callRate.get(s.user_id) ?? null,
        unpaid_paise: own.filter((e) => !e.paid_at).reduce((n, e) => n + e.amount_paise, 0),
        paid_paise: own.filter((e) => e.paid_at).reduce((n, e) => n + e.amount_paise, 0),
        work: work.find((w) => w.user_id === s.user_id) ?? null,
      };
    }),
  };
}

export type StaffInput = {
  // An existing staff member, or someone found by email / Telegram for a new one.
  user_id?: string;
  account?: string;
  role: StaffRole;
  name: string;
  phone: string;
  rate_daily_paise: number;
  rate_paper_paise: number;
  // Needs the calls migration; left alone before it runs.
  rate_call_paise?: number;
  active: boolean;
};

export async function saveStaff(input: StaffInput): Promise<Staff> {
  const userId =
    input.user_id ??
    (
      await findStudent(input.account ?? "").catch((e: Error) => {
        throw new Error(e.message.replace("The student signs up", "They sign up"));
      })
    ).user_id;
  const { data, error } = await db
    .from("aw_staff")
    .upsert(
      {
        user_id: userId,
        role: input.role,
        name: input.name.trim(),
        phone: input.phone.trim(),
        rate_daily_paise: input.rate_daily_paise,
        rate_paper_paise: input.rate_paper_paise,
        active: input.active,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    )
    .select(STAFF_COLS)
    .single();
  if (error || !data) fail(error);
  if (input.rate_call_paise !== undefined) {
    const { error: rateError } = await db
      .from("aw_staff")
      .update({ rate_call_paise: input.rate_call_paise })
      .eq("user_id", userId);
    if (rateError && !/rate_call_paise|schema cache/i.test(rateError.message)) fail(rateError);
  }
  if (!input.active) {
    // Copies they hold go back to the queue.
    await db
      .from("aw_copies")
      .update({ status: "submitted", evaluator_id: null, locked_until: null, taken_at: null })
      .eq("evaluator_id", userId)
      .eq("status", "checking");
  }
  return data as Staff;
}

// Marks everything a staff member has earned so far as paid (a payout from
// their first unpaid day to today).
export async function markPaid(
  staffId: string,
  adminId: string | null = null,
  asOf?: string,
): Promise<{ paise: number; copies: number }> {
  const { payAll } = await import("@/lib/aw-payouts.server");
  return payAll(staffId, adminId, asOf);
}

// A copy's student's progress, for the evaluator holding it or any mentor.
export async function progressForCopy(userId: string, copyId: string): Promise<StudentProgress> {
  const me = await requireStaff(userId);
  const copy = await loadCopy(copyId);
  if (me.role !== "mentor" && copy.evaluator_id !== userId)
    throw new Error("Take this copy first.");
  return studentProgress(copy.user_id);
}
