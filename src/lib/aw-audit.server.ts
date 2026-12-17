// Server-only: the AI audit of a checked copy, run by a mentor before approving.
// The checked PDF (the answer with the evaluator's marks and comments) and the
// marks and feedback go to SAATHI's model, which says whether the checking is
// thorough and the marks fit. Kept on the copy (migration
// 20261231150000_answer_writing_audit); before that it is shown but not kept.
import type { SupabaseClient } from "@supabase/supabase-js";
import { saathiComplete } from "../../supabase/functions/_shared/saathi-core.ts";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { logEvent, store } from "@/lib/aw-copies.server";
import { requireStaff } from "@/lib/aw-staff.server";
import { auditMessages, auditProblem, parseAudit, type Audit } from "@/lib/aw-audit";
import { PRECHECK_MAX_BYTES, questionText, toBase64 } from "@/lib/aw-precheck";
import { callerFrom, copyIdFrom, eventStream } from "@/lib/aw-ai-stream.server";

const db = supabaseAdmin as unknown as SupabaseClient;

export type AuditEvent =
  | { type: "stage"; stage: "reading" }
  | { type: "ping" }
  | { type: "done"; audit: Audit; saved: boolean }
  | { type: "error"; message: string };

type CopyRow = {
  id: string;
  kind: "daily" | "paper";
  status: string;
  question_id: string | null;
  subscription_id: string | null;
  checked_path: string | null;
  marks: number | null;
  max_marks: number | null;
  feedback: string;
};

async function prepare(userId: string, copyId: string) {
  await requireStaff(userId, true);
  const { data, error } = await db
    .from("aw_copies")
    .select(
      "id, kind, status, question_id, subscription_id, checked_path, marks, max_marks, feedback",
    )
    .eq("id", copyId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const copy = data as CopyRow | null;
  if (!copy) throw new Error("Copy not found");
  // A daily copy of the student's own questions (none posted) can hold several,
  // so it's read like a full answer sheet.
  if (copy.kind === "daily" && !copy.question_id) copy.kind = "paper";

  const [{ data: sub }, { data: q }] = await Promise.all([
    copy.subscription_id
      ? db.from("aw_subscriptions").select("plan").eq("id", copy.subscription_id).maybeSingle()
      : Promise.resolve({ data: null }),
    copy.question_id
      ? db.from("aw_questions").select("title, body").eq("id", copy.question_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const plan = (sub as { plan: { ai_audit?: boolean } } | null)?.plan;
  const rules = {
    status: copy.status,
    planHasAudit: Boolean(plan?.ai_audit),
    hasChecked: Boolean(copy.checked_path),
    maxBytes: PRECHECK_MAX_BYTES,
  };
  const before = auditProblem({ ...rules, bytes: null });
  if (before) throw new Error(before);

  const { data: file, error: fileError } = await store().download(copy.checked_path!);
  if (fileError || !file) throw new Error("The checked copy couldn't be opened.");
  const tooBig = auditProblem({ ...rules, bytes: file.size });
  if (tooBig) throw new Error(tooBig);
  return {
    copy,
    question: q ? questionText(q as { title: string; body: string }) : "",
    pdf: toBase64(new Uint8Array(await file.arrayBuffer())),
  };
}

const FAILED = "SAATHI couldn't audit this copy this time. Try again in a minute.";

export async function handleAwAudit(request: Request): Promise<Response> {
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
  const { copy } = prepared;

  return eventStream<AuditEvent>(
    "audit",
    async (emit) => {
      emit({ type: "stage", stage: "reading" });
      const messages = auditMessages({
        kind: copy.kind,
        question: prepared.question,
        marks: copy.marks ?? 0,
        maxMarks: copy.max_marks ?? 0,
        feedback: copy.feedback,
      });
      const pdf = [{ media_type: "application/pdf" as const, data: prepared.pdf }];
      const ask = () => saathiComplete("", messages, request.signal, pdf);
      // One retry when the reply can't be read.
      const audit = parseAudit(await ask()) ?? parseAudit(await ask());
      if (!audit) {
        emit({ type: "error", message: FAILED });
        return;
      }
      const { error } = await db
        .from("aw_copies")
        .update({ ai_audit: audit, ai_audit_at: audit.at })
        .eq("id", copy.id);
      await logEvent(copy.id, userId, "ai_audit", `${audit.finding}, ${audit.thoroughness}/10`);
      emit({ type: "done", audit, saved: !error });
    },
    (emit) => emit({ type: "error", message: FAILED }),
  );
}
