// Server-only: papers and subjects, and the extra details a copy carries
// (paper, subject, question count, which files hold which questions). They come
// from migration 20261231210000_answer_writing_subjects_chat_ratings.sql;
// before it runs, copies work as before: no subjects to pick, and each daily
// copy counts as one answer.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { istDay } from "@/lib/aw-copies";
import { WHOLE_PAPER, ratingSummary, type CopyPart, type RatingSummary } from "@/lib/aw-copy-rules";

const db = supabaseAdmin as unknown as SupabaseClient;

export const EXTRAS_MIGRATION_NEEDED =
  "Papers, subjects and question counts aren't switched on yet (run the 20261231210000_answer_writing_subjects_chat_ratings migration).";

// A table or column from the migration isn't there yet (Postgres or PostgREST).
function missing(message: string | undefined) {
  return Boolean(message && /does not exist|schema cache/i.test(message));
}

// ---------- Papers and subjects ----------

export type Subject = {
  id: string;
  paper: string;
  subject: string;
  position: number;
  active: boolean;
};

const SUBJECT_COLS = "id, paper, subject, position, active";

export async function listSubjects(all = false): Promise<{ ready: boolean; subjects: Subject[] }> {
  let q = db.from("aw_subjects").select(SUBJECT_COLS).order("position").order("subject");
  if (!all) q = q.eq("active", true);
  const { data, error } = await q;
  if (error) {
    if (missing(error.message)) return { ready: false, subjects: [] };
    throw new Error(error.message);
  }
  return { ready: true, subjects: (data ?? []) as Subject[] };
}

export type SubjectInput = {
  id?: string;
  paper: string;
  subject: string;
  position: number;
  active: boolean;
};

export async function saveSubject(input: SubjectInput): Promise<Subject> {
  const row = {
    paper: input.paper.trim(),
    subject: input.subject.trim(),
    position: input.position,
    active: input.active,
  };
  const res = input.id
    ? await db.from("aw_subjects").update(row).eq("id", input.id).select(SUBJECT_COLS).single()
    : await db.from("aw_subjects").insert(row).select(SUBJECT_COLS).single();
  if (res.error) {
    if (missing(res.error.message)) throw new Error(EXTRAS_MIGRATION_NEEDED);
    if (/duplicate key/i.test(res.error.message))
      throw new Error("That paper already has this subject.");
    throw new Error(res.error.message);
  }
  return res.data as Subject;
}

export async function deleteSubject(id: string) {
  const { error } = await db.from("aw_subjects").delete().eq("id", id);
  if (error) throw new Error(missing(error.message) ? EXTRAS_MIGRATION_NEEDED : error.message);
}

// The paper and subject a student picked, checked against the list. Before the
// migration there is no list, so nothing is kept.
// A full answer sheet may be for the whole paper.
export async function pickedSubject(
  paper: string | undefined,
  subject: string | undefined,
  wholePaperOk = false,
): Promise<{ paper: string; subject: string } | null> {
  if (!paper || !subject) return null;
  const whole = wholePaperOk && subject === WHOLE_PAPER;
  let q = db.from("aw_subjects").select("paper, subject").eq("paper", paper).eq("active", true);
  if (!whole) q = q.eq("subject", subject);
  const { data, error } = await q.limit(1);
  if (error) {
    if (missing(error.message)) return null;
    throw new Error(error.message);
  }
  const row = (data ?? [])[0] as { paper: string; subject: string } | undefined;
  if (!row) throw new Error("Pick a paper and subject from the list.");
  return whole ? { paper: row.paper, subject: WHOLE_PAPER } : row;
}

// ---------- A copy's extra details ----------

export type CopyExtras = {
  paper: string | null;
  subject: string | null;
  question_count: number;
  parts: CopyPart[];
};

export const NO_EXTRAS: CopyExtras = { paper: null, subject: null, question_count: 1, parts: [] };

export async function copyExtras(ids: string[]): Promise<Map<string, CopyExtras>> {
  const out = new Map<string, CopyExtras>();
  if (!ids.length) return out;
  const { data, error } = await db
    .from("aw_copies")
    .select("id, paper, subject, question_count, parts")
    .in("id", [...new Set(ids)]);
  if (error) {
    if (missing(error.message)) return out;
    throw new Error(error.message);
  }
  for (const r of (data ?? []) as (CopyExtras & { id: string })[]) {
    out.set(r.id, {
      paper: r.paper,
      subject: r.subject,
      question_count: r.question_count ?? 1,
      parts: Array.isArray(r.parts) ? r.parts : [],
    });
  }
  return out;
}

// Saves a copy's extra details. `required` stops with a message when the
// migration hasn't run (a copy of the student's own questions can't be
// counted without it); otherwise it is skipped quietly.
export async function setCopyExtras(
  copyId: string,
  extras: Partial<CopyExtras>,
  required = false,
): Promise<void> {
  if (!Object.keys(extras).length) return;
  const { error } = await db.from("aw_copies").update(extras).eq("id", copyId);
  if (!error) return;
  if (!missing(error.message)) throw new Error(error.message);
  if (required) throw new Error(EXTRAS_MIGRATION_NEEDED);
}

// ---------- Daily answers used today ----------

// India midnight that starts `day` (YYYY-MM-DD).
export const istMidnightOf = (day: string) => `${day}T00:00:00+05:30`;

// Questions answered in daily copies sent today (a copy counts its questions),
// besides any copy left out. Before the migration each copy counts one.
export function dailyUsedToday(userId: string, leaveOut?: string): Promise<number> {
  return dailyUsedOn(userId, istDay(), leaveOut);
}

// The same for the copies started on India day `day`: a copy counts against the
// day it was started, even when it's sent in the half hour after midnight.
export async function dailyUsedOn(userId: string, day: string, leaveOut?: string): Promise<number> {
  const since = istMidnightOf(day);
  const until = new Date(Date.parse(since) + 86_400_000).toISOString();
  const rows = (cols: string) => {
    let q = db
      .from("aw_copies")
      .select(cols)
      .eq("user_id", userId)
      .eq("kind", "daily")
      .neq("status", "draft")
      .gte("created_at", since)
      .lt("created_at", until);
    if (leaveOut) q = q.neq("id", leaveOut);
    return q;
  };
  let res = await rows("id, question_count");
  if (res.error && missing(res.error.message)) res = await rows("id");
  if (res.error) throw new Error(res.error.message);
  return ((res.data ?? []) as unknown as { question_count?: number }[]).reduce(
    (n, r) => n + (r.question_count ?? 1),
    0,
  );
}

// ---------- Ratings (reads; students rate through aw-chat.server) ----------

// Each evaluator's average stars, from ratings of copies they checked.
export async function ratingsByEvaluator(): Promise<Map<string, RatingSummary>> {
  const out = new Map<string, RatingSummary>();
  const { data, error } = await db.from("aw_ratings").select("evaluator_id, stars").limit(50_000);
  if (error) {
    if (missing(error.message)) return out;
    throw new Error(error.message);
  }
  const by = new Map<string, number[]>();
  for (const r of (data ?? []) as { evaluator_id: string | null; stars: number }[]) {
    if (!r.evaluator_id) continue;
    by.set(r.evaluator_id, [...(by.get(r.evaluator_id) ?? []), r.stars]);
  }
  for (const [id, stars] of by) out.set(id, ratingSummary(stars));
  return out;
}

export type RecentRating = {
  copy_id: string;
  code: string;
  stars: number;
  comment: string;
  evaluator_id: string | null;
  user_id: string;
  updated_at: string;
};

// The latest ratings, newest first, for mentors and the admin.
export async function recentRatings(limit = 30): Promise<RecentRating[]> {
  const { data, error } = await db
    .from("aw_ratings")
    .select("copy_id, stars, comment, evaluator_id, user_id, updated_at")
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (error) {
    if (missing(error.message)) return [];
    throw new Error(error.message);
  }
  const rows = (data ?? []) as Omit<RecentRating, "code">[];
  if (!rows.length) return [];
  const { data: codes } = await db
    .from("aw_copies")
    .select("id, code")
    .in(
      "id",
      rows.map((r) => r.copy_id),
    );
  const code = new Map(
    ((codes ?? []) as { id: string; code: string }[]).map((c) => [c.id, c.code]),
  );
  return rows.map((r) => ({ ...r, code: code.get(r.copy_id) ?? "" }));
}
