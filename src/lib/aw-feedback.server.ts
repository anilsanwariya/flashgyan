// Server-only: ready-made feedback for checking copies. The team's comments
// (no owner) are kept by the admin and mentors; each staff member keeps their
// own. The table comes from migration 20261231250000_answer_writing_feedback.sql;
// before it runs, the checking page shows no comments and asks for it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireStaff } from "@/lib/aw-staff.server";
import { listSubjects, type Subject } from "@/lib/aw-copy-extras.server";
import { MAX_OWN, MAX_TEAM, type Snippet } from "@/lib/aw-feedback";

const db = supabaseAdmin as unknown as SupabaseClient;
const COLS = "id, owner_id, body, paper, subject, position";

export const FEEDBACK_MIGRATION_NEEDED =
  "Ready-made feedback isn't switched on yet (run the 20261231250000_answer_writing_feedback migration).";

const missing = (message: string | undefined) =>
  Boolean(message && /aw_feedback|does not exist|schema cache/i.test(message));

function fail(error: { message: string } | null | undefined): never {
  if (missing(error?.message)) throw new Error(FEEDBACK_MIGRATION_NEEDED);
  throw new Error(error?.message ?? "Something went wrong");
}

export type FeedbackList = {
  ready: boolean;
  snippets: Snippet[];
  // Whether this person may change the team's comments.
  team_editor: boolean;
  subjects: Subject[];
};

async function read(ownerId: string | null): Promise<{ ready: boolean; snippets: Snippet[] }> {
  let q = db.from("aw_feedback").select(COLS);
  q = ownerId ? q.or(`owner_id.is.null,owner_id.eq.${ownerId}`) : q.is("owner_id", null);
  const { data, error } = await q
    .order("position")
    .order("created_at")
    .limit(MAX_TEAM + MAX_OWN);
  if (error) {
    if (missing(error.message)) return { ready: false, snippets: [] };
    fail(error);
  }
  return { ready: true, snippets: (data ?? []) as Snippet[] };
}

// The team's comments and a staff member's own.
export async function staffFeedback(userId: string): Promise<FeedbackList> {
  const me = await requireStaff(userId);
  const [list, subjects] = await Promise.all([read(userId), listSubjects()]);
  return { ...list, team_editor: me.role === "mentor", subjects: subjects.subjects };
}

// The admin edits the team's comments only.
export async function adminFeedback(): Promise<FeedbackList> {
  const [list, subjects] = await Promise.all([read(null), listSubjects()]);
  return { ...list, team_editor: true, subjects: subjects.subjects };
}

export type SnippetInput = {
  id?: string;
  body: string;
  paper: string | null;
  subject: string | null;
  // A new comment for the team (mentors and the admin) or one's own.
  team: boolean;
};

// Who is asking: a staff member (mentor or not), or the admin.
type Actor = { userId: string; admin: boolean };

async function canEditTeam(a: Actor) {
  if (a.admin) return true;
  return (await requireStaff(a.userId)).role === "mentor";
}

async function existing(id: string): Promise<Snippet> {
  const { data, error } = await db.from("aw_feedback").select(COLS).eq("id", id).maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("That comment isn't there any more.");
  return data as Snippet;
}

// Checks the caller may change this comment: the team's need a mentor or the
// admin; an own comment only its owner (never the admin).
async function mayChange(a: Actor, s: Snippet) {
  if (s.owner_id === null) {
    if (!(await canEditTeam(a)))
      throw new Error("Only mentors and the admin change team comments.");
  } else if (a.admin || s.owner_id !== a.userId) {
    throw new Error("That comment isn't yours.");
  }
}

export async function saveSnippet(a: Actor, input: SnippetInput): Promise<Snippet> {
  if (!a.admin) await requireStaff(a.userId);
  const body = input.body.trim();
  const paper = input.paper?.trim() || null;
  const subject = paper ? input.subject?.trim() || null : null;
  const now = new Date().toISOString();

  if (input.id) {
    const s = await existing(input.id);
    await mayChange(a, s);
    const { data, error } = await db
      .from("aw_feedback")
      .update({ body, paper, subject, updated_at: now })
      .eq("id", s.id)
      .select(COLS)
      .single();
    if (error || !data) fail(error);
    return data as Snippet;
  }

  const team = a.admin || input.team;
  if (team && !(await canEditTeam(a)))
    throw new Error("Only mentors and the admin add team comments.");
  const owner = team ? null : a.userId;
  let count = db.from("aw_feedback").select("position").order("position", { ascending: false });
  count = owner ? count.eq("owner_id", owner) : count.is("owner_id", null);
  const { data: rows, error: countError } = await count.limit(MAX_TEAM + 1);
  if (countError) fail(countError);
  const list = (rows ?? []) as { position: number }[];
  if (list.length >= (team ? MAX_TEAM : MAX_OWN))
    throw new Error(`There can be at most ${team ? MAX_TEAM : MAX_OWN} comments in this list.`);
  const { data, error } = await db
    .from("aw_feedback")
    .insert({
      owner_id: owner,
      body,
      paper,
      subject,
      position: (list[0]?.position ?? 0) + 1,
      created_by: a.userId,
    })
    .select(COLS)
    .single();
  if (error || !data) fail(error);
  return data as Snippet;
}

export async function deleteSnippet(a: Actor, id: string): Promise<void> {
  if (!a.admin) await requireStaff(a.userId);
  const s = await existing(id);
  await mayChange(a, s);
  const { error } = await db.from("aw_feedback").delete().eq("id", id);
  if (error) fail(error);
}
