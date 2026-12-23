// Server-only: re-evaluation requests for checked answer copies. The table
// comes from migration 20261231200000_answer_writing_reevaluations.sql; before
// it runs, students aren't offered re-evaluation and mentors see none.
//
// Flow: a student asks once per checked copy, with a reason, within
// REEVAL_DAYS of getting it back. Any mentor looks again and keeps or changes
// the marks, with a reply and optionally a new checked PDF. The copy's marks
// change in place (test ranks follow), and the student hears on Telegram.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { checkUploadedPdf, logEvent, store } from "@/lib/aw-copies.server";
import { marksValid } from "@/lib/aw-copies";
import {
  cards,
  requireStaff,
  sendFile,
  STAFF_COPY_COLS,
  telegramChat,
  telegramText,
  type CopyCard,
  type StaffCopy,
} from "@/lib/aw-staff.server";
import {
  REEVAL_REPLY_MIN,
  reasonProblem,
  reevalDeadline,
  reevalMessage,
  reevalProblem,
  type ReevalStatus,
  type ReevalView,
} from "@/lib/aw-reeval";

const db = supabaseAdmin as unknown as SupabaseClient;

export const REEVAL_MIGRATION_NEEDED =
  "Re-evaluation isn't switched on yet (run the 20261231200000_answer_writing_reevaluations migration).";

function isMissing(message: string | undefined) {
  return Boolean(message && /aw_reevals|schema cache|does not exist/i.test(message));
}

function fail(error: { message: string } | null | undefined): never {
  throw new Error(
    isMissing(error?.message) ? REEVAL_MIGRATION_NEEDED : (error?.message ?? "Failed"),
  );
}

type ReevalRow = {
  id: string;
  copy_id: string;
  user_id: string;
  reason: string;
  status: ReevalStatus;
  old_marks: number | null;
  max_marks: number | null;
  new_marks: number | null;
  reply: string;
  mentor_id: string | null;
  old_checked_path: string | null;
  created_at: string;
  decided_at: string | null;
};

const REEVAL_COLS =
  "id, copy_id, user_id, reason, status, old_marks, max_marks, new_marks, reply, mentor_id, old_checked_path, created_at, decided_at";

const num = (n: number | string | null) => (n === null ? null : Number(n));

function view(r: ReevalRow): ReevalView {
  return {
    status: r.status,
    reason: r.reason,
    created_at: r.created_at,
    old_marks: num(r.old_marks),
    new_marks: num(r.new_marks),
    max_marks: num(r.max_marks),
    reply: r.reply,
    decided_at: r.decided_at,
  };
}

// ---------- Students ----------

export type MyReevals = {
  ready: boolean;
  // Requests made, by copy id.
  requests: Record<string, ReevalView>;
  // Checked copies that can still be sent for re-evaluation, with the last
  // moment to ask.
  open_until: Record<string, string>;
};

export async function myReevals(userId: string): Promise<MyReevals> {
  const since = new Date(Date.now() - 400 * 86_400_000).toISOString();
  const [reqRes, copyRes] = await Promise.all([
    db
      .from("aw_reevals")
      .select(REEVAL_COLS)
      .eq("user_id", userId)
      .gte("created_at", since)
      .limit(500),
    db
      .from("aw_copies")
      .select("id, status, checked_at")
      .eq("user_id", userId)
      .eq("status", "checked")
      .gte("checked_at", new Date(Date.now() - 8 * 86_400_000).toISOString()),
  ]);
  if (reqRes.error) {
    if (isMissing(reqRes.error.message)) return { ready: false, requests: {}, open_until: {} };
    fail(reqRes.error);
  }
  if (copyRes.error) fail(copyRes.error);
  const requests: Record<string, ReevalView> = {};
  for (const r of (reqRes.data ?? []) as ReevalRow[]) requests[r.copy_id] = view(r);
  const open_until: Record<string, string> = {};
  const now = new Date();
  for (const c of (copyRes.data ?? []) as { id: string; status: string; checked_at: string }[]) {
    if (reevalProblem(c, { asked: Boolean(requests[c.id]), now })) continue;
    open_until[c.id] = reevalDeadline(c.checked_at)!.toISOString();
  }
  return { ready: true, requests, open_until };
}

export async function requestReeval(
  userId: string,
  copyId: string,
  reason: string,
): Promise<ReevalView> {
  const bad = reasonProblem(reason);
  if (bad) throw new Error(bad);
  const { data: copy, error } = await db
    .from("aw_copies")
    .select("id, status, checked_at, marks, max_marks")
    .eq("id", copyId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail(error);
  if (!copy) throw new Error("Copy not found");
  const c = copy as {
    id: string;
    status: string;
    checked_at: string | null;
    marks: number | null;
    max_marks: number | null;
  };
  const { count, error: countError } = await db
    .from("aw_reevals")
    .select("id", { count: "exact", head: true })
    .eq("copy_id", c.id);
  if (countError) fail(countError);
  const problem = reevalProblem(c, { asked: Boolean(count), now: new Date() });
  if (problem) throw new Error(problem);

  const { data, error: insError } = await db
    .from("aw_reevals")
    .insert({
      copy_id: c.id,
      user_id: userId,
      reason: reason.trim(),
      old_marks: c.marks,
      max_marks: c.max_marks,
    })
    .select(REEVAL_COLS)
    .single();
  if (insError) {
    // The unique copy_id: a double tap.
    if (/duplicate key/i.test(insError.message))
      throw new Error("You've already asked for a re-evaluation of this copy.");
    fail(insError);
  }
  await logEvent(c.id, userId, "reeval_requested", reason.trim().slice(0, 500));
  return view(data as ReevalRow);
}

// ---------- Mentors ----------

export type ReevalCard = {
  id: string;
  reason: string;
  created_at: string;
  old_marks: number | null;
  // The caller checked or approved this copy: another mentor should answer.
  own: boolean;
  copy: CopyCard;
};

// Open requests, oldest first; null before the migration runs.
export async function openReevals(userId: string): Promise<ReevalCard[] | null> {
  await requireStaff(userId, true);
  const { data, error } = await db
    .from("aw_reevals")
    .select(REEVAL_COLS)
    .eq("status", "open")
    .order("created_at")
    .limit(100);
  if (error) {
    if (isMissing(error.message)) return null;
    fail(error);
  }
  const rows = (data ?? []) as ReevalRow[];
  if (!rows.length) return [];
  const { data: copies, error: cErr } = await db
    .from("aw_copies")
    .select(STAFF_COPY_COLS)
    .in(
      "id",
      rows.map((r) => r.copy_id),
    );
  if (cErr) fail(cErr);
  const byId = new Map(
    (await cards((copies ?? []) as StaffCopy[])).map((c) => [c.id, { ...c, late: false }]),
  );
  return rows
    .filter((r) => byId.has(r.copy_id))
    .map((r) => ({
      id: r.id,
      reason: r.reason,
      created_at: r.created_at,
      old_marks: num(r.old_marks),
      own: [byId.get(r.copy_id)!.evaluator_id, byId.get(r.copy_id)!.reviewer_id].includes(userId),
      copy: byId.get(r.copy_id)!,
    }));
}

async function openRow(reevalId: string): Promise<ReevalRow> {
  const { data, error } = await db
    .from("aw_reevals")
    .select(REEVAL_COLS)
    .eq("id", reevalId)
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("Request not found");
  const r = data as ReevalRow;
  if (r.status !== "open") throw new Error("This request has already been answered.");
  return r;
}

// Whether a checked PDF is already the copy's, or was kept by an earlier answer.
async function pathInUse(copyId: string, path: string): Promise<boolean> {
  const [copy, earlier] = await Promise.all([
    db.from("aw_copies").select("id").eq("id", copyId).eq("checked_path", path).limit(1),
    db.from("aw_reevals").select("id").eq("old_checked_path", path).limit(1),
  ]);
  // When it can't be told, it's treated as in use and kept.
  if (copy.error || earlier.error) return true;
  return Boolean(copy.data?.length || earlier.data?.length);
}

async function copyCode(copyId: string): Promise<{ code: string; max_marks: number | null }> {
  const { data, error } = await db
    .from("aw_copies")
    .select("code, max_marks")
    .eq("id", copyId)
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("Copy not found");
  const c = data as { code: string; max_marks: number | string | null };
  return { code: c.code, max_marks: num(c.max_marks) };
}

// A fresh pair of eyes: the mentor who checked or approved a copy doesn't
// answer its request, unless no other mentor is active.
async function notOwnCopy(userId: string, copyId: string) {
  const { data, error } = await db
    .from("aw_copies")
    .select("evaluator_id, reviewer_id")
    .eq("id", copyId)
    .maybeSingle();
  if (error) fail(error);
  const c = data as { evaluator_id: string | null; reviewer_id: string | null } | null;
  if (!c || (c.evaluator_id !== userId && c.reviewer_id !== userId)) return;
  const { count, error: e } = await db
    .from("aw_staff")
    .select("user_id", { count: "exact", head: true })
    .eq("role", "mentor")
    .eq("active", true)
    .neq("user_id", userId);
  if (e) fail(e);
  if (count) throw new Error("You checked or approved this copy, so another mentor answers it.");
}

// A link to upload a new checked PDF for a request.
export async function reevalUploadUrl(userId: string, reevalId: string) {
  await requireStaff(userId, true);
  const r = await openRow(reevalId);
  await notOwnCopy(userId, r.copy_id);
  const { code } = await copyCode(r.copy_id);
  const path = `checked/${code}-r${Date.now()}.pdf`;
  const up = await store().createSignedUploadUrl(path);
  if (up.error || !up.data) throw new Error(up.error?.message ?? "Couldn't start the upload");
  return { path, token: up.data.token, code };
}

// Answers a request: the marks after looking again (the same to keep them),
// a reply for the student, and optionally a new checked PDF.
export async function decideReeval(
  userId: string,
  input: { reeval_id: string; marks: number; reply: string; checked_path: string | null },
) {
  await requireStaff(userId, true);
  const reply = input.reply.trim();
  if (reply.length < REEVAL_REPLY_MIN)
    throw new Error("Write a reply for the student: what you looked at and why.");
  const r = await openRow(input.reeval_id);
  await notOwnCopy(userId, r.copy_id);
  const copy = await copyCode(r.copy_id);
  const max = copy.max_marks ?? num(r.max_marks);
  if (max === null || !marksValid(input.marks, max))
    throw new Error(`Marks must be between 0 and ${max ?? "the total"}, in whole or half marks.`);

  const path = input.checked_path;
  // Only a new upload is removed when this fails: never a file the copy (or an
  // earlier answer) already uses, whose path a mentor could send again.
  let ownUpload = Boolean(path);
  const dropUpload = () =>
    path && ownUpload
      ? store()
          .remove([path])
          .then(() => undefined)
      : Promise.resolve();
  if (path) {
    if (!path.startsWith(`checked/${copy.code}-r`) || !path.endsWith(".pdf"))
      throw new Error("That upload belongs to another copy.");
    ownUpload = !(await pathInUse(r.copy_id, path));
    try {
      await checkUploadedPdf(path);
    } catch (e) {
      await dropUpload();
      throw e;
    }
  }

  const { data: before } = await db
    .from("aw_copies")
    .select("checked_path, marks")
    .eq("id", r.copy_id)
    .maybeSingle();
  const prev = before as { checked_path: string | null; marks: number | null } | null;
  const now = new Date().toISOString();
  // Answered once: two mentors at the same moment, one wins.
  const { data: done, error } = await db
    .from("aw_reevals")
    .update({
      status: "done",
      new_marks: input.marks,
      max_marks: max,
      reply,
      mentor_id: userId,
      old_checked_path: path ? (prev?.checked_path ?? null) : null,
      decided_at: now,
    })
    .eq("id", r.id)
    .eq("status", "open")
    .select(REEVAL_COLS)
    .maybeSingle();
  if (error) {
    await dropUpload();
    fail(error);
  }
  if (!done) {
    await dropUpload();
    throw new Error("Another mentor just answered this request.");
  }
  const { error: copyError } = await db
    .from("aw_copies")
    .update({
      marks: input.marks,
      ...(path ? { checked_path: path } : {}),
      updated_at: now,
    })
    .eq("id", r.copy_id);
  if (copyError) fail(copyError);
  await logEvent(
    r.copy_id,
    userId,
    "reevaluated",
    `${num(prev?.marks ?? r.old_marks) ?? "?"} → ${input.marks}/${max}`,
  );
  const decided = done as ReevalRow;
  await notifyReeval(decided, copy.code, path).catch((e) =>
    console.warn("answer writing: re-evaluation message failed", (e as Error).message),
  );
  return view(decided);
}

async function notifyReeval(r: ReevalRow, code: string, newPath: string | null) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = token ? await telegramChat(r.user_id) : null;
  if (!token || !chatId) return;
  await telegramText(
    token,
    chatId,
    reevalMessage({
      code,
      old_marks: num(r.old_marks),
      new_marks: num(r.new_marks),
      max_marks: num(r.max_marks),
      reply: r.reply,
      newCopy: Boolean(newPath),
    }),
  );
  if (newPath)
    await sendFile(token, chatId, newPath, `${code}-rechecked.pdf`, `${code} (re-evaluated)`);
}

// ---------- Admin ----------

export type AdminReeval = ReevalView & {
  id: string;
  copy_id: string;
  code: string;
  student: string;
  mentor: string | null;
};

export async function adminReevals(
  status: ReevalStatus | "all",
): Promise<{ ready: boolean; reevals: AdminReeval[] }> {
  let q = db.from("aw_reevals").select(REEVAL_COLS).order("created_at", { ascending: false });
  if (status !== "all") q = q.eq("status", status);
  const { data, error } = await q.limit(200);
  if (error) {
    if (isMissing(error.message)) return { ready: false, reevals: [] };
    fail(error);
  }
  const rows = (data ?? []) as ReevalRow[];
  const { studentNames } = await import("@/lib/aw-plans.server");
  const [names, codes] = await Promise.all([
    studentNames([
      ...new Set([
        ...rows.map((r) => r.user_id),
        ...(rows.map((r) => r.mentor_id).filter(Boolean) as string[]),
      ]),
    ]),
    rows.length
      ? db
          .from("aw_copies")
          .select("id, code")
          .in(
            "id",
            rows.map((r) => r.copy_id),
          )
      : Promise.resolve({ data: [] }),
  ]);
  const codeOf = new Map(
    ((codes.data ?? []) as { id: string; code: string }[]).map((c) => [c.id, c.code]),
  );
  return {
    ready: true,
    reevals: rows.map((r) => ({
      ...view(r),
      id: r.id,
      copy_id: r.copy_id,
      code: codeOf.get(r.copy_id) ?? "",
      student: names.get(r.user_id) ?? r.user_id.slice(0, 8),
      mentor: r.mentor_id ? (names.get(r.mentor_id) ?? null) : null,
    })),
  };
}
