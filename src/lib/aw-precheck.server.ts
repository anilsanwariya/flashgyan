// Server-only: the AI pre-check of an answer copy, so an evaluator starts from a
// first read. A daily answer: SAATHI reads the copy's PDF (the handwriting),
// then marks it against the question the way it marks answers sent to /check.
// A full answer sheet (a full paper, or a test series sheet with the test's
// question paper): SAATHI reads every answer and suggests marks per question
// (aw-sheet-check.ts). The result is kept on the copy (migration
// 20261231140000_answer_writing_precheck); before that migration runs it is
// shown but not kept. Students never see it.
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
import { saathiComplete } from "../../supabase/functions/_shared/saathi-core.ts";
import { saathiRpc } from "@/lib/saathi-ask.server";
import { logEvent, store } from "@/lib/aw-copies.server";
import { requireStaff } from "@/lib/aw-staff.server";
import { precheckProblem, questionText, toBase64 } from "@/lib/aw-precheck";
import { parseSheet, sheetMessages, type SheetPrecheck } from "@/lib/aw-sheet-check";
import { callerFrom, copyIdFrom, eventStream } from "@/lib/aw-ai-stream.server";

const db = supabaseAdmin as unknown as SupabaseClient;

// A daily answer's pre-check (kept before full sheets had one, so `kind` may be missing).
export type DailyPrecheck = {
  kind?: "daily";
  result: CheckResult;
  transcript: string | null;
  // The word count against the limit, as a sentence.
  length: string;
  at: string;
};

export type Precheck = DailyPrecheck | SheetPrecheck;

export type PrecheckEvent =
  | { type: "stage"; stage: "reading" | "checking" }
  | { type: "ping" }
  | { type: "done"; precheck: Precheck; saved: boolean }
  | { type: "error"; message: string };

type CopyRow = {
  id: string;
  code: string;
  kind: "daily" | "paper" | "test";
  title: string;
  max_marks: number | null;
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
    .select(
      "id, code, kind, title, max_marks, status, question_id, subscription_id, answer_path, evaluator_id",
    )
    .eq("id", copyId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const copy = data as CopyRow | null;
  if (!copy || copy.status === "draft" || !copy.answer_path) throw new Error("Copy not found");
  if (me.role !== "mentor" && copy.evaluator_id !== userId)
    throw new Error("Take this copy first.");
  // A daily copy of the student's own questions (none posted) can hold several,
  // so it's read like a full answer sheet.
  if (copy.kind === "daily" && !copy.question_id) copy.kind = "paper";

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
  // A test's question paper goes first, so SAATHI marks against it.
  const paper = copy.kind === "test" ? await testPaper(copy.id) : null;
  const tooBig = precheckProblem({
    kind: copy.kind,
    planHasPrecheck: true,
    questionText: text,
    bytes: file.size + (paper?.length ?? 0),
  });
  if (tooBig) throw new Error(tooBig);
  const pdfs = [paper, new Uint8Array(await file.arrayBuffer())]
    .filter((b): b is Uint8Array => b !== null)
    .map((b) => ({ media_type: "application/pdf" as const, data: toBase64(b) }));
  return { copy, question: text, marks: question?.marks ?? null, pdfs, withPaper: !!paper };
}

// The question paper of a test copy's test, or null when it has none.
async function testPaper(copyId: string): Promise<Uint8Array | null> {
  const { data: c } = await db.from("aw_copies").select("test_id").eq("id", copyId).maybeSingle();
  const testId = (c as { test_id: string | null } | null)?.test_id;
  if (!testId) return null;
  const { data: t } = await db.from("aw_tests").select("paper_path").eq("id", testId).maybeSingle();
  const path = (t as { paper_path: string | null } | null)?.paper_path;
  if (!path) return null;
  const { data: file } = await store().download(path);
  return file ? new Uint8Array(await file.arrayBuffer()) : null;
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

  if (prepared.copy.kind !== "daily") return sheetStream(request, userId, prepared);

  return eventStream<PrecheckEvent>(
    "pre-check",
    async (emit) => {
      const outcome = await checkAnswer({
        apiKey: process.env.LOVABLE_API_KEY ?? "",
        rpc: saathiRpc,
        question: prepared.question,
        marks: prepared.marks,
        images: prepared.pdfs,
        signal: request.signal,
        onStage: (stage) => emit({ type: "stage", stage }),
      });
      if (!outcome.ok) {
        emit({ type: "error", message: FAILED[outcome.reason] });
        return;
      }
      const r = outcome.result;
      const precheck: DailyPrecheck = {
        kind: "daily",
        result: r,
        transcript: outcome.transcript,
        length: lengthNote(r.words, r.wordLimit, r.language === "Hindi"),
        at: new Date().toISOString(),
      };
      await keep(prepared.copy.id, userId, precheck, `${r.awarded}/${r.outOf}`, emit);
    },
    (emit) => emit({ type: "error", message: FAILED.failed }),
  );
}

const SHEET_FAILED =
  "SAATHI couldn't read this answer sheet this time. Try again in a minute, or check it by hand.";

// A full answer sheet: one read of every answer, with one retry when the reply
// can't be read.
function sheetStream(
  request: Request,
  userId: string,
  prepared: Awaited<ReturnType<typeof prepare>>,
): Response {
  const { copy } = prepared;
  return eventStream<PrecheckEvent>(
    "sheet pre-check",
    async (emit) => {
      emit({ type: "stage", stage: "reading" });
      const messages = sheetMessages({
        withPaper: prepared.withPaper,
        maxMarks: copy.kind === "test" ? copy.max_marks : null,
        title: copy.title,
      });
      const opts = {
        maxMarks: copy.kind === "test" ? copy.max_marks : null,
        withPaper: prepared.withPaper,
      };
      const ask = () =>
        saathiComplete("", messages, request.signal, prepared.pdfs, { maxTokens: 16000 });
      const sheet = parseSheet(await ask(), opts) ?? parseSheet(await ask(), opts);
      if (!sheet) {
        emit({ type: "error", message: SHEET_FAILED });
        return;
      }
      const total = `${sheet.awarded}${sheet.out_of !== null ? `/${sheet.out_of}` : ""}`;
      await keep(copy.id, userId, sheet, `${total}, ${sheet.questions.length} questions`, emit);
    },
    (emit) => emit({ type: "error", message: SHEET_FAILED }),
  );
}

// Keeps the result on the copy (when the migration has run) and sends it.
async function keep(
  copyId: string,
  userId: string,
  precheck: Precheck,
  note: string,
  emit: (e: PrecheckEvent) => void,
) {
  const { error } = await db
    .from("aw_copies")
    .update({ ai_precheck: precheck, ai_precheck_at: precheck.at })
    .eq("id", copyId);
  await logEvent(copyId, userId, "ai_precheck", note);
  emit({ type: "done", precheck, saved: !error });
}
