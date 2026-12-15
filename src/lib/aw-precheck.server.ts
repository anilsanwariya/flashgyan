// Server-only: the AI pre-check of an answer copy. SAATHI reads the copy's PDF
// (the handwriting), then marks it against the question the way it marks
// answers sent to /check, so an evaluator starts from a first read. The result
// is kept on the copy (migration 20261231140000_answer_writing_precheck); before
// that migration runs it is shown but not kept. Students never see it.
//
// A pre-check takes a minute or more, so it streams PrecheckEvent lines with
// pings, like /api/saathi/check.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  checkAnswer,
  lengthNote,
  type CheckResult,
} from "../../supabase/functions/_shared/saathi-check.ts";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { saathiRpc } from "@/lib/saathi-ask.server";
import { logEvent, store } from "@/lib/aw-copies.server";
import { requireStaff } from "@/lib/aw-staff.server";
import { precheckProblem, questionText, toBase64 } from "@/lib/aw-precheck";
import { callerFrom, copyIdFrom, eventStream } from "@/lib/aw-ai-stream.server";

const db = supabaseAdmin as unknown as SupabaseClient;

export type Precheck = {
  result: CheckResult;
  transcript: string | null;
  // The word count against the limit, as a sentence.
  length: string;
  at: string;
};

export type PrecheckEvent =
  | { type: "stage"; stage: "reading" | "checking" }
  | { type: "ping" }
  | { type: "done"; precheck: Precheck; saved: boolean }
  | { type: "error"; message: string };

type CopyRow = {
  id: string;
  code: string;
  kind: "daily" | "paper";
  status: string;
  question_id: string | null;
  subscription_id: string | null;
  answer_path: string | null;
  evaluator_id: string | null;
};

// What to pre-check: the copy, its question and the PDF. Throws a message for staff.
async function prepare(userId: string, copyId: string) {
  const me = await requireStaff(userId);
  const { data, error } = await db
    .from("aw_copies")
    .select("id, code, kind, status, question_id, subscription_id, answer_path, evaluator_id")
    .eq("id", copyId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const copy = data as CopyRow | null;
  if (!copy || copy.status === "draft" || !copy.answer_path) throw new Error("Copy not found");
  if (me.role !== "mentor" && copy.evaluator_id !== userId)
    throw new Error("Take this copy first.");

  const [{ data: sub }, { data: q }] = await Promise.all([
    copy.subscription_id
      ? db.from("aw_subscriptions").select("plan").eq("id", copy.subscription_id).maybeSingle()
      : Promise.resolve({ data: null }),
    copy.question_id
      ? db
          .from("aw_questions")
          .select("title, body, marks")
          .eq("id", copy.question_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const plan = (sub as { plan: { ai_precheck?: boolean } } | null)?.plan;
  const question = q as { title: string; body: string; marks: number } | null;
  const text = question ? questionText(question) : "";
  const before = precheckProblem({
    kind: copy.kind,
    planHasPrecheck: Boolean(plan?.ai_precheck),
    questionText: text,
    bytes: null,
  });
  if (before) throw new Error(before);

  const { data: file, error: fileError } = await store().download(copy.answer_path);
  if (fileError || !file) throw new Error("The copy's file couldn't be opened.");
  const tooBig = precheckProblem({
    kind: copy.kind,
    planHasPrecheck: true,
    questionText: text,
    bytes: file.size,
  });
  if (tooBig) throw new Error(tooBig);
  const pdf = toBase64(new Uint8Array(await file.arrayBuffer()));
  return { copy, question: text, marks: question?.marks ?? null, pdf };
}

const FAILED: Record<"unreadable" | "too_short" | "failed", string> = {
  unreadable: "SAATHI couldn't read the handwriting in this copy. Check it by hand.",
  too_short: "The answer is too short for an AI pre-check.",
  failed: "SAATHI couldn't check this copy this time. Try again in a minute.",
};

export async function handleAwPrecheck(request: Request): Promise<Response> {
  const userId = await callerFrom(request);
  if (userId instanceof Response) return userId;
  const copyId = await copyIdFrom(request);
  if (copyId instanceof Response) return copyId;

  let prepared: Awaited<ReturnType<typeof prepare>>;
  try {
    prepared = await prepare(userId, copyId);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }

  return eventStream<PrecheckEvent>(
    "pre-check",
    async (emit) => {
      const outcome = await checkAnswer({
        apiKey: process.env.LOVABLE_API_KEY ?? "",
        rpc: saathiRpc,
        question: prepared.question,
        marks: prepared.marks,
        images: [{ media_type: "application/pdf", data: prepared.pdf }],
        signal: request.signal,
        onStage: (stage) => emit({ type: "stage", stage }),
      });
      if (!outcome.ok) {
        emit({ type: "error", message: FAILED[outcome.reason] });
        return;
      }
      const r = outcome.result;
      const precheck: Precheck = {
        result: r,
        transcript: outcome.transcript,
        length: lengthNote(r.words, r.wordLimit, r.language === "Hindi"),
        at: new Date().toISOString(),
      };
      const { error } = await db
        .from("aw_copies")
        .update({ ai_precheck: precheck, ai_precheck_at: precheck.at })
        .eq("id", prepared.copy.id);
      await logEvent(prepared.copy.id, userId, "ai_precheck", `${r.awarded}/${r.outOf}`);
      emit({ type: "done", precheck, saved: !error });
    },
    (emit) => emit({ type: "error", message: FAILED.failed }),
  );
}
