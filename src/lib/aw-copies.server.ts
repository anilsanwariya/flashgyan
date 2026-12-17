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

export type CopyView = Copy & { question_title: string | null };

export type StudentDesk = {
  ready: boolean;
  today: string;
  // Today's questions for the student's plans, with their copy if they started one.
  questions: (QuestionView & { copy: { id: string; code: string; status: CopyStatus } | null })[];
  daily_allowance: number;
  daily_left: number;
  paper_credits: number;
  copies: CopyView[];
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
  const answered = todays.filter((q) => {
    const c = byQuestion.get(q.id);
    return c && c.status !== "draft";
  }).length;

  const titles = await questionTitles(copies.map((c) => c.question_id).filter(Boolean) as string[]);
  return {
    ready: true,
    today,
    questions: (await withFileUrls(todays)).map((q) => {
      const c = byQuestion.get(q.id);
      return { ...q, copy: c ? { id: c.id, code: c.code, status: c.status } : null };
    }),
    daily_allowance: mine.daily_answers,
    daily_left: dailyLeft(mine.daily_answers, answered),
    paper_credits: mine.paper_credits,
    copies: copies
      .filter((c) => c.status !== "draft")
      .map((c) => ({
        ...c,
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
    | { kind: "daily"; question_id: string }
    | { kind: "paper"; title: string }
    | { kind: "test"; test_id: string },
): Promise<StartedCopy> {
  const mine = await myAnswerWriting(userId);
  if (!mine.ready) throw new Error(COPIES_MIGRATION_NEEDED);
  if (!mine.active.length) throw new Error("You need an active plan to send answers.");

  let subscriptionId: string;
  let existing: Copy | null = null;
  let title = input.kind === "paper" ? input.title.trim() : "";
  let maxMarks: number | null = null;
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
  } else if (input.kind === "daily") {
    const q = await todaysQuestionFor(mine.active, input.question_id);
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
        question_id: input.kind === "daily" ? input.question_id : null,
        title,
        subscription_id: subscriptionId,
        ...(input.kind === "test" ? { test_id: input.test_id, max_marks: maxMarks } : {}),
      })
      .select(COPY_COLS)
      .single();
    if (error || !data) fail(error);
    copy = data as Copy;
  }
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

async function assertDailyLeft(userId: string, mine: Awaited<ReturnType<typeof myAnswerWriting>>) {
  const { data: qs } = await db.from("aw_questions").select("id").eq("day", istDay());
  const ids = ((qs ?? []) as { id: string }[]).map((q) => q.id);
  let answered = 0;
  if (ids.length) {
    const { count } = await db
      .from("aw_copies")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .neq("status", "draft")
      .in("question_id", ids);
    answered = count ?? 0;
  }
  if (dailyLeft(mine.daily_answers, answered) <= 0) {
    throw new Error(
      `You've sent today's ${mine.daily_answers} answer${mine.daily_answers === 1 ? "" : "s"}. New questions come tomorrow.`,
    );
  }
}

// The PDF is up: check it and send the copy for checking. A full answer sheet
// spends one paper credit here.
export async function submitCopy(userId: string, copyId: string): Promise<Copy> {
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

  const pages = await checkUploadedPdf(copy.answer_path);
  const mine = await myAnswerWriting(userId);
  if (copy.kind === "daily") {
    const q = await todaysQuestionFor(mine.active, copy.question_id ?? "", copy.created_at);
    // Just after midnight it still counts for its own day, which was checked when it started.
    if (q.day === istDay()) await assertDailyLeft(userId, mine);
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

  // Moved out of reach of the upload link, so a sent copy can't be replaced.
  const finalPath = `copies/${copy.code}.pdf`;
  const moved = await store().move(copy.answer_path, finalPath);
  if (moved.error && !/exists/i.test(moved.error.message)) fail(moved.error);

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
  await logEvent(copy.id, userId, "submitted", `${pages} page${pages === 1 ? "" : "s"}`);
  return (updated as Copy | null) ?? copy;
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
  const path = (data as { file_path: string | null } | null)?.file_path;
  // Its model answer file too (none before the model answers migration).
  const { modelPathOf } = await import("@/lib/aw-model.server");
  const modelPath = await modelPathOf(id);
  const { error: e } = await db.from("aw_questions").delete().eq("id", id);
  if (e) fail(e);
  const files = [path, modelPath].filter(Boolean) as string[];
  if (files.length) await store().remove(files);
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
  const [names, titles] = await Promise.all([
    studentNames([...new Set(copies.map((c) => c.user_id))]),
    questionTitles(copies.map((c) => c.question_id).filter(Boolean) as string[]),
  ]);
  return {
    ready: true,
    copies: copies.map((c) => ({
      ...c,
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
