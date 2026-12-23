// Server-only: a student deletes their own account (docs/SECURITY.md, "Accounts", ADR-059).
// Needs migration 20270101100000_account_deletion; before it runs nothing is deleted.
// Purchases and invoices are kept with the account link cleared (tax); everything else
// that is the student's goes: answer copies and their files, plans' credits, calls,
// re-evaluations, ratings, chats, reminders, unused link codes and, for the linked
// Telegram, its profile, bot sessions and SAATHI chat memory.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { store } from "@/lib/aw-copies.server";

// The aw_ tables aren't all in the generated types.
const db = supabaseAdmin as unknown as SupabaseClient;

export const DELETE_NOT_READY = "Deleting accounts isn't available yet. Please try again later.";
export const STAFF_CANT_DELETE =
  "Staff and admin accounts can't be deleted here. Ask the admin to remove your role first.";
const TOO_MANY = "Too many tries. Please wait an hour and try again.";

// A table or function that isn't there (its migration hasn't run).
const missing = (e: { code?: string; message?: string }) =>
  e.code === "PGRST202" ||
  e.code === "42P01" ||
  /could not find|does not exist|schema cache/i.test(e.message ?? "");

// An admin, or anyone in aw_staff (active or not), is removed by the admin instead, so
// their earnings, payouts and the copies they checked stay explained.
async function isStaffOrAdmin(userId: string): Promise<boolean> {
  const [roles, staff] = await Promise.all([
    db.from("user_roles").select("role").eq("user_id", userId).limit(1),
    db.from("aw_staff").select("user_id").eq("user_id", userId).limit(1),
  ]);
  for (const r of [roles, staff]) {
    if (r.error && !missing(r.error)) throw new Error(r.error.message);
    if (r.data?.length) return true;
  }
  return false;
}

// Three tries an hour. A limiter error lets it through: the delete is still checked.
async function allowed(userId: string): Promise<boolean> {
  const { data, error } = await db.rpc("saathi_consume_rate_limit", {
    rl_key: `delete-account:${userId}`,
    window_seconds: 3600,
    max_hits: 3,
  });
  if (error) console.error("Account delete: rate limit:", error.message);
  return error ? true : data !== false;
}

type CopyFiles = { id: string; answer_path: string | null; checked_path: string | null };

// Every stored file that is the student's: sent and checked copies, earlier checked
// copies kept by re-evaluations, and uploads not yet sent.
async function studentFiles(userId: string): Promise<string[]> {
  const { data, error } = await db
    .from("aw_copies")
    .select("id, answer_path, checked_path")
    .eq("user_id", userId)
    .limit(10_000);
  if (error && !missing(error)) throw new Error(error.message);
  const copies = (data ?? []) as CopyFiles[];
  const paths = new Set<string>();
  for (const c of copies) {
    if (c.answer_path) paths.add(c.answer_path);
    if (c.checked_path) paths.add(c.checked_path);
  }
  for (let i = 0; i < copies.length; i += 150) {
    const { data: re, error: reError } = await db
      .from("aw_reevals")
      .select("old_checked_path")
      .in(
        "copy_id",
        copies.slice(i, i + 150).map((c) => c.id),
      );
    if (reError && !missing(reError)) throw new Error(reError.message);
    for (const r of (re ?? []) as { old_checked_path: string | null }[])
      if (r.old_checked_path) paths.add(r.old_checked_path);
  }
  // Uploads are made under the student's id before a copy is sent.
  const folder = `answers/${userId}`;
  const { data: listed } = await store().list(folder, { limit: 1000 });
  for (const f of listed ?? []) if (f.name) paths.add(`${folder}/${f.name}`);
  return [...paths];
}

// Deletes the signed-in student's account. Files are listed first (their rows go with the
// account), the database clean-up runs, then the auth user is deleted, then the files.
export async function deleteMyAccount(userId: string): Promise<void> {
  if (!(await allowed(userId))) throw new Error(TOO_MANY);
  if (await isStaffOrAdmin(userId)) throw new Error(STAFF_CANT_DELETE);

  const files = await studentFiles(userId);
  const { error } = await db.rpc("aw_forget_user", { p_user: userId });
  if (error) {
    if (missing(error)) throw new Error(DELETE_NOT_READY);
    throw new Error(`Couldn't delete the account: ${error.message}`);
  }
  const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (authError) throw new Error(`Couldn't delete the account: ${authError.message}`);

  // The account is gone; a file that can't be removed now is logged, not shown.
  for (let i = 0; i < files.length; i += 100) {
    const { error: rmError } = await store().remove(files.slice(i, i + 100));
    if (rmError) console.error("Account delete: files:", rmError.message);
  }
}
