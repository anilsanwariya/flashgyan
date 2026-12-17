// Server-only: model answers for daily questions (migration
// 20261231170000_answer_writing_model_answers). Read apart from the question
// columns, so every page keeps working before the migration runs: until then
// there are simply no model answers, and saving one asks for the migration.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { myAnswerWriting } from "@/lib/aw-plans.server";
import { isMissing, signedUrl, store } from "@/lib/aw-copies.server";
import { istDay, questionForPlans } from "@/lib/aw-copies";
import { hasModel, modelListStart, modelVisible, type ModelAnswer } from "@/lib/aw-model";

const db = supabaseAdmin as unknown as SupabaseClient;

export const MODELS_MIGRATION_NEEDED =
  "Model answers aren't switched on yet (run the 20261231170000_answer_writing_model_answers migration).";

const missingColumn = (m: string | undefined) =>
  isMissing(m) || /model_(answer|path|type)/.test(m ?? "");

type Row = {
  id: string;
  model_answer: string;
  model_path: string | null;
  model_type: "pdf" | "image" | null;
};

const toModel = (r: Row): ModelAnswer => ({
  text: r.model_answer ?? "",
  path: r.model_path,
  type: r.model_type,
});

// A model answer as a page shows it: the text and a short-lived file link.
export type ModelView = { text: string; type: "pdf" | "image" | null; url: string | null };

export async function modelView(m: ModelAnswer): Promise<ModelView> {
  return { text: m.text, type: m.type, url: await signedUrl(m.path) };
}

// The model answers of these questions (only those that have one), or null
// before the migration has run.
export async function modelsFor(ids: string[]): Promise<Map<string, ModelAnswer> | null> {
  const out = new Map<string, ModelAnswer>();
  if (!ids.length) return out;
  const { data, error } = await db
    .from("aw_questions")
    .select("id, model_answer, model_path, model_type")
    .in("id", [...new Set(ids)]);
  if (error) {
    if (missingColumn(error.message)) return null;
    throw new Error(error.message);
  }
  for (const r of (data ?? []) as Row[]) {
    const m = toModel(r);
    if (hasModel(m)) out.set(r.id, m);
  }
  return out;
}

// ---------- Students ----------

export type StudentModel = {
  question_id: string;
  day: string;
  title: string;
  body: string;
  marks: number;
  // The student's copy of this question, if they sent one.
  copy_code: string | null;
  model: ModelView;
};

// The model answers a student may see: questions for their plans from the
// last 30 days that have one, and that they have answered or whose day has
// ended. Newest first.
export async function studentModels(
  userId: string,
): Promise<{ ready: boolean; models: StudentModel[] }> {
  const mine = await myAnswerWriting(userId);
  if (!mine.ready || mine.daily_answers <= 0) return { ready: mine.ready, models: [] };
  const today = istDay();
  const { data, error } = await db
    .from("aw_questions")
    .select("id, day, title, body, marks, plan_ids, model_answer, model_path, model_type")
    .gte("day", modelListStart(today))
    .lte("day", today)
    .order("day", { ascending: false })
    .order("position");
  if (error) {
    if (missingColumn(error.message)) return { ready: false, models: [] };
    throw new Error(error.message);
  }
  const planIds = mine.active.map((s) => s.plan_id);
  const qs = (
    (data ?? []) as (Row & {
      day: string;
      title: string;
      body: string;
      marks: number;
      plan_ids: string[];
    })[]
  ).filter((q) => hasModel(toModel(q)) && questionForPlans(q.plan_ids, planIds));
  if (!qs.length) return { ready: true, models: [] };

  const { data: copies } = await db
    .from("aw_copies")
    .select("question_id, code, status")
    .eq("user_id", userId)
    .eq("kind", "daily")
    .neq("status", "draft")
    .in(
      "question_id",
      qs.map((q) => q.id),
    );
  const sent = new Map(
    ((copies ?? []) as { question_id: string; code: string }[]).map((c) => [c.question_id, c.code]),
  );

  const visible = qs.filter((q) => modelVisible({ day: q.day, today, sent: sent.has(q.id) }));
  return {
    ready: true,
    models: await Promise.all(
      visible.map(async (q) => ({
        question_id: q.id,
        day: q.day,
        title: q.title,
        body: q.body,
        marks: q.marks,
        copy_code: sent.get(q.id) ?? null,
        model: await modelView(toModel(q)),
      })),
    ),
  };
}

// ---------- Admin (callers check the admin role first) ----------

export async function adminModels(
  ids: string[],
): Promise<{ ready: boolean; models: Record<string, ModelAnswer & { url: string | null }> }> {
  const found = await modelsFor(ids);
  if (!found) return { ready: false, models: {} };
  const models: Record<string, ModelAnswer & { url: string | null }> = {};
  for (const [id, m] of found) models[id] = { ...m, url: await signedUrl(m.path) };
  return { ready: true, models };
}

// Saves (or, with no text and no file, clears) a question's model answer, and
// removes a file it replaces.
export async function saveModel(input: {
  question_id: string;
  text: string;
  path: string | null;
  type: "pdf" | "image" | null;
}) {
  const { data: old, error: readError } = await db
    .from("aw_questions")
    .select("id, model_path")
    .eq("id", input.question_id)
    .maybeSingle();
  if (readError) {
    if (missingColumn(readError.message)) throw new Error(MODELS_MIGRATION_NEEDED);
    throw new Error(readError.message);
  }
  if (!old) throw new Error("Question not found");
  const { error } = await db
    .from("aw_questions")
    .update({
      model_answer: input.text.trim(),
      model_path: input.path,
      model_type: input.path ? input.type : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.question_id);
  if (error) {
    if (missingColumn(error.message)) throw new Error(MODELS_MIGRATION_NEEDED);
    throw new Error(error.message);
  }
  const oldPath = (old as { model_path: string | null }).model_path;
  if (oldPath && oldPath !== input.path) await store().remove([oldPath]);
  return { ok: true };
}

// The model answer file of a question being deleted, so it can be removed too.
export async function modelPathOf(questionId: string): Promise<string | null> {
  const { data, error } = await db
    .from("aw_questions")
    .select("model_path")
    .eq("id", questionId)
    .maybeSingle();
  if (error) return null;
  return (data as { model_path: string | null } | null)?.model_path ?? null;
}
