// Server-only: RAS Mains answer writing questions and answer copies. Tables
// and the private aw-copies bucket come from migration
// 20261231110000_answer_writing_copies.sql; before it runs, students see no
// questions and admin pages ask for it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { PDFDocument } from "pdf-lib";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { myAnswerWriting, studentNames, type Subscription } from "@/lib/aw-plans.server";
import { testForStudent } from "@/lib/aw-series.server";
import {
  NO_EXTRAS,
  copyExtras,
  dailyUsedOn,
  dailyUsedToday,
  istMidnightOf,
  listSubjects,
  pickedSubject,
  setCopyExtras,
  type CopyExtras,
  type Subject,
} from "@/lib/aw-copy-extras.server";
import { partsProblem, totalQuestions, type CopyPart } from "@/lib/aw-copy-rules";
import type { ProgressCopy } from "@/lib/aw-progress";
import {
  MAX_COPY_BYTES,
  MAX_COPY_PAGES,
  dailyLeft,
  istDay,
  questionForPlans,
  type CopyStatus,
} from "@/lib/aw-copies";

// The aw_ tables aren't in the generated types until Lovable regenerates them.
const db = supabaseAdmin as unknown as SupabaseClient;
const BUCKET = "aw-copies";
export const store = () => supabaseAdmin.storage.from(BUCKET);

export const COPIES_MIGRATION_NEEDED =
  "Answer uploads aren't switched on yet (run the 20261231110000_answer_writing_copies migration).";

export function isMissing(message: string | undefined) {
  return Boolean(
    message &&
    /aw_(questions|copies|copy_events|subscriptions)|copy_id|schema cache|does not exist|Bucket not found/i.test(
      message,
    ),
  );
}

export function fail(error: { message: string } | null | undefined): never {
  throw new Error(
    isMissing(error?.message) ? COPIES_MIGRATION_NEEDED : (error?.message ?? "Failed"),
  );
}

export type Question = {
  id: string;
  day: string;
  title: string;
  body: string;
  file_path: string | null;
  file_type: string | null;
  marks: number;
  word_limit: number | null;
  plan_ids: string[];
  position: number;
};

export type QuestionView = Question & { file_url: string | null };

export type Copy = {
  id: string;
  code: string;
  user_id: string;
  kind: "daily" | "paper" | "test";
  question_id: string | null;
  title: string;
  subscription_id: string | null;
  status: CopyStatus;
  pages: number;
  answer_path: string | null;
  checked_path: string | null;
  marks: number | null;
  max_marks: number | null;
  feedback: string;
  submitted_at: string | null;
  checked_at: string | null;
  created_at: string;
};

const Q_COLS = "id, day, title, body, file_path, file_type, marks, word_limit, plan_ids, position";
export const COPY_COLS =
  "id, code, user_id, kind, question_id, title, subscription_id, status, pages, answer_path, checked_path, marks, max_marks, feedback, submitted_at, checked_at, created_at";

export async function signedUrl(path: string | null, seconds = 3600): Promise<string | null> {
  if (!path) return null;
  const { data } = await store().createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}

async function withFileUrls(qs: Question[]): Promise<QuestionView[]> {
  return Promise.all(qs.map(async (q) => ({ ...q, file_url: await signedUrl(q.file_path) })));
}

export async function logEvent(copyId: string, actor: string | null, action: string, note = "") {
  await db.from("aw_copy_events").insert({ copy_id: copyId, actor, action, note });
}

// ---------- Students ----------

export type CopyView = Copy & CopyExtras & { question_title: string | null };

// A student's copy: with unseen team messages and their rating.
export type StudentCopy = CopyView & {
  unread: number;
  rating: { stars: number; comment: string; updated_at: string } | null;
};

export type StudentDesk = {
  ready: boolean;
  today: string;
  // Today's questions for the student's plans, with their copy if they started one.
  questions: (QuestionView & { copy: { id: string; code: string; status: CopyStatus } | null })[];
  daily_allowance: number;
  daily_left: number;
  paper_credits: number;
  // The papers and subjects to pick from (empty before the migration).
  subjects: Pick<Subject, "paper" | "subject">[];
  // Chats and ratings are switched on (the migration has run).
  extras_ready: boolean;
  copies: StudentCopy[];
};

export async function studentDesk(userId: string): Promise<StudentDesk> {
  const today = istDay();
  const mine = await myAnswerWriting(userId);
  const empty: StudentDesk = {
    ready: mine.ready,
    today,
    questions: [],
    daily_allowance: mine.daily_answers,
    daily_left: 0,
    paper_credits: mine.paper_credits,
    subjects: [],
    extras_ready: false,
    copies: [],
  };
  if (!mine.ready) return empty;

  const [qRes, cRes] = await Promise.all([
    db.from("aw_questions").select(Q_COLS).eq("day", today).order("position"),
    db
      .from("aw_copies")
      .select(COPY_COLS)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  if (qRes.error || cRes.error) {
    if (isMissing(qRes.error?.message ?? cRes.error?.message)) return { ...empty, ready: false };
    fail(qRes.error ?? cRes.error);
  }
  const planIds = mine.active.map((s) => s.plan_id);
  const copies = (cRes.data ?? []) as Copy[];
  const todays = ((qRes.data ?? []) as Question[]).filter(
    (q) => mine.daily_answers > 0 && questionForPlans(q.plan_ids, planIds),
  );
  const byQuestion = new Map(copies.filter((c) => c.question_id).map((c) => [c.question_id!, c]));
  const sent = copies.filter((c) => c.status !== "draft");

  // Loaded when needed: the chat module reaches back into this one.
  const chat = await import("@/lib/aw-chat.server");
  const sentIds = sent.map((c) => c.id);
  const [titles, used, subjects, extras, unread, ratings] = await Promise.all([
    questionTitles(copies.map((c) => c.question_id).filter(Boolean) as string[]),
    mine.daily_answers > 0 ? dailyUsedToday(userId) : Promise.resolve(0),
    listSubjects(),
    copyExtras(sentIds),
    chat.studentUnread(userId, sentIds),
    chat.myRatings(userId, sentIds),
  ]);
  return {
    ready: true,
    today,
    questions: (await withFileUrls(todays)).map((q) => {
      const c = byQuestion.get(q.id);
      return { ...q, copy: c ? { id: c.id, code: c.code, status: c.status } : null };
    }),
    daily_allowance: mine.daily_answers,
    daily_left: dailyLeft(mine.daily_answers, used),
    paper_credits: mine.paper_credits,
    subjects: subjects.subjects.map(({ paper, subject }) => ({ paper, subject })),
    extras_ready: subjects.ready,
    copies: sent.map((c) => ({
      ...c,
      ...(extras.get(c.id) ?? NO_EXTRAS),
      unread: unread.get(c.id) ?? 0,
      rating: ratings.get(c.id) ?? null,
      // Marks and the checked file show only once a mentor has approved them.
      ...(c.status === "checked" ? {} : { marks: null, feedback: "", checked_path: null }),
      question_title: c.question_id ? (titles.get(c.question_id) ?? null) : null,
    })),
  };
}

export async function questionTitles(ids: string[]) {
  const out = new Map<string, string>();
  if (!ids.length) return out;
  const { data } = await db
    .from("aw_questions")
    .select("id, title, body")
    .in("id", [...new Set(ids)]);
  for (const q of (data ?? []) as { id: string; title: string; body: string }[]) {
    out.set(q.id, q.title || q.body.slice(0, 80));
  }
  return out;
}

// Paper credits left on each active plan, soonest-ending first, so a copy uses
// the credits that would expire first.
async function paperCreditsBySub(userId: string, active: Subscription[]) {
  if (!active.length) return [];
  const { data, error } = await db
    .from("aw_credits")
    .select("subscription_id, delta")
    .eq("user_id", userId)
    .eq("kind", "paper")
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

export type StartedCopy = {
  copy_id: string;
  code: string;
  upload: { path: string; token: string };
};

// A copy with its code and a link to upload its PDF. Nothing is spent until
// it is submitted.
export async function startCopy(
  userId: string,
  input:
    | { kind: "daily"; question_id?: string; paper?: string; subject?: string }
    | { kind: "paper"; title: string; paper?: string; subject?: string }
    | { kind: "test"; test_id: string },
): Promise<StartedCopy> {
  const mine = await myAnswerWriting(userId);
  if (!mine.ready) throw new Error(COPIES_MIGRATION_NEEDED);
  if (!mine.active.length) throw new Error("You need an active plan to send answers.");

  let subscriptionId: string;
  let existing: Copy | null = null;
  let title = input.kind === "paper" ? input.title.trim() : "";
  let maxMarks: number | null = null;
  const picked =
    input.kind === "test"
      ? null
      : await pickedSubject(input.paper, input.subject, input.kind === "paper");
  // A daily copy of the student's own questions (not one posted for today).
  const ownQuestions = input.kind === "daily" && !input.question_id;
  if (input.kind === "test") {
    // A test's answer sheet: part of the series, no credit spent.
    const t = await testForStudent(mine.active, input.test_id, null);
    const { data } = await db
      .from("aw_copies")
      .select(COPY_COLS)
      .eq("user_id", userId)
      .eq("kind", "test")
      .eq("test_id", t.test.id)
      .maybeSingle();
    existing = (data as Copy | null) ?? null;
    if (existing && existing.status !== "draft")
      throw new Error("You've already sent your answer sheet for this test.");
    subscriptionId = t.subscription_id;
    title = t.title;
    maxMarks = t.test.max_marks;
  } else if (ownQuestions) {
    if (!picked) throw new Error("Pick the paper and subject of your answers.");
    await assertDailyLeft(userId, mine);
    subscriptionId = mine.active.find((s) => s.plan.daily_answers > 0)?.id ?? "";
    if (!subscriptionId) throw new Error("Your plan doesn't include daily answers.");
    title = picked.subject;
  } else if (input.kind === "daily") {
    const q = await todaysQuestionFor(mine.active, input.question_id!);
    const { data } = await db
      .from("aw_copies")
      .select(COPY_COLS)
      .eq("user_id", userId)
      .eq("question_id", q.id)
      .maybeSingle();
    existing = (data as Copy | null) ?? null;
    if (existing && existing.status !== "draft")
      throw new Error("You've already sent this answer.");
    await assertDailyLeft(userId, mine);
    subscriptionId = mine.active.find((s) => s.plan.daily_answers > 0)!.id;
  } else {
    const credits = await paperCreditsBySub(userId, mine.active);
    if (!credits.length)
      throw new Error("You have no full answer sheet checks left on your plans.");
    subscriptionId = credits[0].sub.id;
  }

  let copy = existing;
  if (!copy) {
    const { data, error } = await db
      .from("aw_copies")
      .insert({
        user_id: userId,
        kind: input.kind,
        question_id: input.kind === "daily" ? (input.question_id ?? null) : null,
        title,
        subscription_id: subscriptionId,
        ...(input.kind === "test" ? { test_id: input.test_id, max_marks: maxMarks } : {}),
      })
      .select(COPY_COLS)
      .single();
    if (error || !data) fail(error);
    copy = data as Copy;
  }
  // Own questions can't be counted without the migration, so they need it;
  // otherwise the paper and subject are kept when they can be.
  if (picked) await setCopyExtras(copy.id, picked, ownQuestions);
  const path = `answers/${userId}/${copy.code}.pdf`;
  const up = await store().createSignedUploadUrl(path, { upsert: true });
  if (up.error || !up.data) fail(up.error);
  // Starting again restarts the clock that the midnight (or deadline) grace
  // runs from.
  await db
    .from("aw_copies")
    .update({ answer_path: path, created_at: new Date().toISOString() })
    .eq("id", copy.id);
  return { copy_id: copy.id, code: copy.code, upload: { path, token: up.data.token } };
}

// A copy started before midnight can still be sent for half an hour after.
const MIDNIGHT_GRACE_MS = 30 * 60_000;

function inGrace(day: string, startedAt?: string) {
  return Boolean(
    startedAt &&
    istDay(new Date(startedAt)) === day &&
    Date.now() - Date.parse(startedAt) < MIDNIGHT_GRACE_MS,
  );
}

async function todaysQuestionFor(
  active: Subscription[],
  questionId: string,
  startedAt?: string,
): Promise<Question> {
  const { data, error } = await db
    .from("aw_questions")
    .select(Q_COLS)
    .eq("id", questionId)
    .maybeSingle();
  if (error) fail(error);
  const q = data as Question | null;
  if (!q) throw new Error("Question not found");
  if (q.day !== istDay() && !inGrace(q.day, startedAt)) {
    throw new Error("This question was for another day. Today's questions are on the page.");
  }
  const planIds = active.filter((s) => s.plan.daily_answers > 0).map((s) => s.plan_id);
  if (!planIds.length || !questionForPlans(q.plan_ids, planIds)) {
    throw new Error("This question isn't part of your plan.");
  }
  return q;
}

// The day's daily answers left (today's, or those of the day a copy was
// started), besides the copy being sent; stops when none are. Each question in
// a daily copy uses one.
async function assertDailyLeft(
  userId: string,
  mine: Awaited<ReturnType<typeof myAnswerWriting>>,
  leaveOut?: string,
  day = istDay(),
): Promise<number> {
  const left = dailyLeft(mine.daily_answers, await dailyUsedOn(userId, day, leaveOut));
  if (left <= 0) {
    throw new Error(
      `You've sent today's ${mine.daily_answers} answer${mine.daily_answers === 1 ? "" : "s"}. More tomorrow.`,
    );
  }
  return left;
}

// A copy of the student's own questions counts for the day it was started
// (with the midnight grace), like a posted question.
function ownCopyDayOk(startedAt: string) {
  return (
    istDay(new Date(startedAt)) === istDay() || inGrace(istDay(new Date(startedAt)), startedAt)
  );
}

// The PDF is up: check it and send the copy for checking. A full answer sheet
// spends one paper credit here.
// `parts` says how many questions each file holds (daily copies; a posted
// question is always one).
export async function submitCopy(
  userId: string,
  copyId: string,
  parts?: CopyPart[],
): Promise<Copy> {
  const { data, error } = await db
    .from("aw_copies")
    .select(COPY_COLS)
    .eq("id", copyId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail(error);
  const copy = data as Copy | null;
  if (!copy || !copy.answer_path) throw new Error("Copy not found");
  if (copy.status !== "draft") return copy;

  // Moved out of reach of the upload link first, then checked, so the file that is
  // checked is the one that is sent: a new upload to the link after the check can't
  // replace it. A file left there by an earlier try that didn't finish is replaced.
  const draftPath = copy.answer_path;
  const finalPath = `copies/${copy.code}.pdf`;
  let moved = await store().move(draftPath, finalPath);
  if (moved.error && /exists/i.test(moved.error.message)) {
    await store().remove([finalPath]);
    moved = await store().move(draftPath, finalPath);
  }
  // Not moved now (no upload at the link): an earlier try may have moved it already.
  const putBack = async () => {
    if (!moved.error) await store().move(finalPath, draftPath);
  };

  let pages: number;
  let mine: Awaited<ReturnType<typeof myAnswerWriting>>;
  let counted: CopyPart[] | null = null;
  try {
    pages = await checkUploadedPdf(finalPath);
    mine = await myAnswerWriting(userId);
    if (copy.kind === "daily" && !copy.question_id) {
      if (!ownCopyDayOk(copy.created_at))
        throw new Error("This copy was started on another day. Please send it again.");
      const left = await assertDailyLeft(userId, mine, copy.id, istDay(new Date(copy.created_at)));
      counted = parts?.length ? parts : [{ pages, questions: 1 }];
      const problem = partsProblem(counted, { pages, maxQuestions: left });
      if (problem) throw new Error(problem);
    } else if (copy.kind === "daily") {
      await todaysQuestionFor(mine.active, copy.question_id ?? "", copy.created_at);
      // Counted for the day it was started, also when sent just after midnight.
      await assertDailyLeft(userId, mine, copy.id, istDay(new Date(copy.created_at)));
      counted = [{ pages, questions: 1 }];
    } else if (copy.kind === "test") {
      const { data: t } = await db.from("aw_copies").select("test_id").eq("id", copy.id).single();
      await testForStudent(
        mine.active,
        (t as { test_id: string | null } | null)?.test_id ?? "",
        copy.created_at,
      );
    } else {
      await spendPaperCredit(userId, copy, mine.active);
    }
  } catch (e) {
    // The file goes back to the draft, so the student can fix it and send again.
    await putBack();
    throw e;
  }

  // A daily copy is counted and sent in one database step, one at a time for
  // each student, so copies sent at the same moment can't all pass the limit
  // checked above. Before that migration, the steps below do it.
  if (copy.kind === "daily" && counted) {
    const sent = await sendDaily(userId, copy, pages, finalPath, counted, mine.daily_answers);
    if (sent === "daily_limit") {
      // The file goes back to the draft, so nothing is lost.
      await putBack();
      throw new Error(
        `You've sent the day's ${mine.daily_answers} answer${mine.daily_answers === 1 ? "" : "s"}. More tomorrow.`,
      );
    }
    if (sent !== "missing") {
      const { data: now } = await db
        .from("aw_copies")
        .select(COPY_COLS)
        .eq("id", copy.id)
        .maybeSingle();
      if (sent === "ok") {
        const n = totalQuestions(counted);
        await logEvent(
          copy.id,
          userId,
          "submitted",
          `${pages} page${pages === 1 ? "" : "s"}${n > 1 ? `, ${n} questions` : ""}`,
        );
      }
      return (now as Copy | null) ?? copy;
    }
  }

  // Counted before it's sent, so today's total is right the moment it is.
  if (counted) {
    await setCopyExtras(copy.id, { parts: counted, question_count: totalQuestions(counted) });
  }
  const now = new Date().toISOString();
  const { data: updated, error: upError } = await db
    .from("aw_copies")
    .update({
      status: "submitted",
      pages,
      answer_path: finalPath,
      submitted_at: now,
      updated_at: now,
    })
    .eq("id", copy.id)
    .eq("status", "draft")
    .select(COPY_COLS)
    .maybeSingle();
  if (upError) fail(upError);
  const n = counted ? totalQuestions(counted) : 0;
  await logEvent(
    copy.id,
    userId,
    "submitted",
    `${pages} page${pages === 1 ? "" : "s"}${n > 1 ? `, ${n} questions` : ""}`,
  );
  return (updated as Copy | null) ?? copy;
}

// Sends a daily copy through aw_send_daily (migration
// 20270101090000_audit_money_limits); "missing" before it runs.
async function sendDaily(
  userId: string,
  copy: Copy,
  pages: number,
  path: string,
  parts: CopyPart[],
  limit: number,
): Promise<"ok" | "daily_limit" | "already" | "missing"> {
  const { data, error } = await db.rpc("aw_send_daily", {
    p_copy: copy.id,
    p_user: userId,
    p_pages: pages,
    p_path: path,
    p_parts: parts,
    p_count: totalQuestions(parts),
    p_limit: limit,
    p_since: istMidnightOf(istDay(new Date(copy.created_at))),
  });
  if (error) {
    if (error.code === "PGRST202" || /could not find the function/i.test(error.message))
      return "missing";
    fail(error);
  }
  if (data === "ok" || data === "daily_limit" || data === "already") return data;
  throw new Error("Copy not found");
}

async function spendPaperCredit(userId: string, copy: Copy, active: Subscription[]) {
  const credits = await paperCreditsBySub(userId, active);
  const pick = credits.find((c) => c.sub.id === copy.subscription_id) ?? credits[0];
  if (!pick) throw new Error("You have no full answer sheet checks left on your plans.");
  const { error } = await db.from("aw_credits").insert({
    user_id: userId,
    subscription_id: pick.sub.id,
    kind: "paper",
    delta: -1,
    reason: "copy",
    copy_id: copy.id,
  });
  // Already spent for this copy (a repeated tap): fine.
  if (error && !/duplicate key/i.test(error.message)) fail(error);
  // Two copies sent at the same moment could both pass the check above: if the
  // plan's credits went below zero, this copy gives its credit back and stops.
  const { data: spent } = await db
    .from("aw_credits")
    .select("subscription_id")
    .eq("copy_id", copy.id)
    .maybeSingle();
  const sub = (spent as { subscription_id: string } | null)?.subscription_id;
  if ((await paperBalance(userId, sub)) < 0) {
    await db.from("aw_credits").delete().eq("copy_id", copy.id);
    throw new Error("You have no full answer sheet checks left on your plans.");
  }
}

async function paperBalance(userId: string, subId: string | undefined) {
  if (!subId) return 0;
  const { data } = await db
    .from("aw_credits")
    .select("delta")
    .eq("user_id", userId)
    .eq("kind", "paper")
    .eq("subscription_id", subId);
  return ((data ?? []) as { delta: number }[]).reduce((n, r) => n + r.delta, 0);
}

// The upload must be a PDF of a sensible size; returns its page count.
export async function checkUploadedPdf(path: string): Promise<number> {
  const { data, error } = await store().download(path);
  if (error || !data) throw new Error("The upload didn't arrive. Please try again.");
  if (data.size > MAX_COPY_BYTES) {
    await store().remove([path]);
    throw new Error("The file is too big (25 MB at most). Take photos at a lower size.");
  }
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-")
    throw new Error("The upload isn't a PDF.");
  let pages = 0;
  try {
    pages = (await PDFDocument.load(bytes, { updateMetadata: false })).getPageCount();
  } catch {
    throw new Error("The PDF couldn't be read. Please try again.");
  }
  if (pages < 1 || pages > MAX_COPY_PAGES)
    throw new Error(`A copy can have 1 to ${MAX_COPY_PAGES} pages.`);
  return pages;
}

// A link to the student's own answer or checked copy.
export async function myCopyUrl(userId: string, copyId: string, which: "answer" | "checked") {
  const { data, error } = await db
    .from("aw_copies")
    .select("answer_path, checked_path, status")
    .eq("id", copyId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail(error);
  const c = data as {
    answer_path: string | null;
    checked_path: string | null;
    status: CopyStatus;
  } | null;
  if (!c) throw new Error("Copy not found");
  const path = which === "answer" ? c.answer_path : c.status === "checked" ? c.checked_path : null;
  const url = await signedUrl(path, 600);
  if (!url) throw new Error(which === "checked" ? "Not checked yet" : "File not found");
  return { url };
}

// ---------- Admin (callers check the admin role first) ----------

export async function adminQuestions(
  from: string,
  to: string,
): Promise<{ ready: boolean; questions: QuestionView[] }> {
  const { data, error } = await db
    .from("aw_questions")
    .select(Q_COLS)
    .gte("day", from)
    .lte("day", to)
    .order("day", { ascending: false })
    .order("position");
  if (error) {
    if (isMissing(error.message)) return { ready: false, questions: [] };
    fail(error);
  }
  return { ready: true, questions: await withFileUrls((data ?? []) as Question[]) };
}

export type QuestionInput = Omit<Question, "id"> & { id?: string };

export async function saveQuestion(input: QuestionInput): Promise<Question> {
  if (!input.title.trim() && !input.body.trim() && !input.file_path) {
    throw new Error("Type the question or attach its photo or PDF.");
  }
  const { id, ...fields } = input;
  const row = { ...fields, updated_at: new Date().toISOString() };
  const q = id
    ? db.from("aw_questions").update(row).eq("id", id)
    : db.from("aw_questions").insert(row);
  const { data, error } = await q.select(Q_COLS).single();
  if (error || !data) fail(error);
  return data as Question;
}

// A question someone answered stays, so their copy keeps it.
export async function deleteQuestion(id: string) {
  const { count, error } = await db
    .from("aw_copies")
    .select("id", { count: "exact", head: true })
    .eq("question_id", id)
    .neq("status", "draft");
  if (error) fail(error);
  if (count) throw new Error("Students have answered this question, so it stays.");
  const { data } = await db.from("aw_questions").select("file_path").eq("id", id).maybeSingle();
  let path = (data as { file_path: string | null } | null)?.file_path ?? null;
  // A question copied to other days shares its file; keep it while they use it.
  if (path) {
    const { count } = await db
      .from("aw_questions")
      .select("id", { count: "exact", head: true })
      .eq("file_path", path)
      .neq("id", id);
    if (count) path = null;
  }
  // Its model answer file too (none before the model answers migration).
  const { modelPathOf } = await import("@/lib/aw-model.server");
  const modelPath = await modelPathOf(id);
  const { error: e } = await db.from("aw_questions").delete().eq("id", id);
  if (e) fail(e);
  const files = [path, modelPath].filter(Boolean) as string[];
  if (files.length) await store().remove(files);
}

// How many questions each day has, for the calendar.
export async function adminQuestionDays(
  from: string,
  to: string,
): Promise<{ ready: boolean; days: string[] }> {
  const { data, error } = await db
    .from("aw_questions")
    .select("day")
    .gte("day", from)
    .lte("day", to)
    .limit(5000);
  if (error) {
    if (isMissing(error.message)) return { ready: false, days: [] };
    fail(error);
  }
  return { ready: true, days: ((data ?? []) as { day: string }[]).map((r) => r.day) };
}

async function countOn(days: string[]) {
  const { data, error } = await db.from("aw_questions").select("day").in("day", days);
  if (error) fail(error);
  const out = new Map<string, number>();
  for (const r of (data ?? []) as { day: string }[]) out.set(r.day, (out.get(r.day) ?? 0) + 1);
  return out;
}

// Many typed questions at once, each on its own day and place.
export async function saveQuestionsBulk(
  items: { day: string; body: string }[],
  common: { marks: number; word_limit: number | null; plan_ids: string[] },
): Promise<{ added: number }> {
  if (!items.length) return { added: 0 };
  // Places come from what the days hold now, so two tabs can't collide much.
  const have = await countOn([...new Set(items.map((i) => i.day))]);
  const rows = items.map((i) => {
    const position = have.get(i.day) ?? 0;
    have.set(i.day, position + 1);
    return { day: i.day, title: "", body: i.body, position, ...common };
  });
  const { error } = await db.from("aw_questions").insert(rows);
  if (error) fail(error);
  return { added: rows.length };
}

// The same question on other days: text, file, marks and plans (not the model
// answer, which is written for each day).
export async function copyQuestion(id: string, days: string[]): Promise<{ added: number }> {
  const { data, error } = await db.from("aw_questions").select(Q_COLS).eq("id", id).maybeSingle();
  if (error) fail(error);
  const q = data as Question | null;
  if (!q) throw new Error("Question not found");
  const targets = [...new Set(days)].filter((d) => d !== q.day);
  if (!targets.length) return { added: 0 };
  const have = await countOn(targets);
  const rows = targets.map((day) => ({
    day,
    title: q.title,
    body: q.body,
    file_path: q.file_path,
    file_type: q.file_type,
    marks: q.marks,
    word_limit: q.word_limit,
    plan_ids: q.plan_ids,
    position: have.get(day) ?? 0,
  }));
  const { error: e } = await db.from("aw_questions").insert(rows);
  if (e) fail(e);
  return { added: rows.length };
}

export async function questionUploadUrl(ext: "pdf" | "jpg" | "png" | "webp") {
  const path = `questions/${crypto.randomUUID()}.${ext}`;
  const up = await store().createSignedUploadUrl(path);
  if (up.error || !up.data) fail(up.error);
  return { path, token: up.data.token };
}

export type AdminCopy = CopyView & { student: string };

export async function adminCopies(
  status: CopyStatus | "all",
): Promise<{ ready: boolean; copies: AdminCopy[] }> {
  let q = db
    .from("aw_copies")
    .select(COPY_COLS)
    .order("submitted_at", { ascending: false })
    .limit(300);
  q = status === "all" ? q.neq("status", "draft") : q.eq("status", status);
  const { data, error } = await q;
  if (error) {
    if (isMissing(error.message)) return { ready: false, copies: [] };
    fail(error);
  }
  const copies = (data ?? []) as Copy[];
  const [names, titles, extras] = await Promise.all([
    studentNames([...new Set(copies.map((c) => c.user_id))]),
    questionTitles(copies.map((c) => c.question_id).filter(Boolean) as string[]),
    copyExtras(copies.map((c) => c.id)),
  ]);
  return {
    ready: true,
    copies: copies.map((c) => ({
      ...c,
      ...(extras.get(c.id) ?? NO_EXTRAS),
      student: names.get(c.user_id) ?? c.user_id.slice(0, 8),
      question_title: c.question_id ? (titles.get(c.question_id) ?? null) : null,
    })),
  };
}

export async function adminCopyUrl(copyId: string, which: "answer" | "checked") {
  const { data, error } = await db
    .from("aw_copies")
    .select("answer_path, checked_path")
    .eq("id", copyId)
    .maybeSingle();
  if (error) fail(error);
  const c = data as { answer_path: string | null; checked_path: string | null } | null;
  const url = await signedUrl(
    which === "answer" ? (c?.answer_path ?? null) : (c?.checked_path ?? null),
    600,
  );
  if (!url) throw new Error("File not found");
  return { url };
}

// ---------- A student's progress, for staff and the admin ----------

export type StudentProgress = {
  student: string;
  copies: ProgressCopy[];
  subjects: { paper: string; subject: string }[];
};

// Everything the progress panel needs about one student: their sent copies
// (marks only once checked) and the subjects list. Callers check access first.
export async function studentProgress(studentId: string): Promise<StudentProgress> {
  const { data, error } = await db
    .from("aw_copies")
    .select("id, code, kind, status, marks, max_marks, submitted_at, checked_at")
    .eq("user_id", studentId)
    .neq("status", "draft")
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) fail(error);
  const rows = (data ?? []) as (ProgressCopy & { id: string })[];
  const [extras, names, list] = await Promise.all([
    copyExtras(rows.map((r) => r.id)),
    studentNames([studentId]),
    listSubjects(),
  ]);
  return {
    student: names.get(studentId) ?? "Student",
    subjects: list.subjects.map(({ paper, subject }) => ({ paper, subject })),
    copies: rows.map(({ id, ...r }) => {
      const x = extras.get(id);
      return {
        ...r,
        ...(r.status === "checked" ? {} : { marks: null }),
        paper: x?.paper ?? null,
        subject: x?.subject ?? null,
      };
    }),
  };
}
