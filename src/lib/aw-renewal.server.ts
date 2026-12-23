// Server-only: plan renewals for the admin. Students whose plan ends within a
// week with nothing bought after it, students whose plan ended in the last 30
// days who have no plan now, and how many renewed in the last 30 days. Test
// series are left out (they're bought once).
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { seriesPlanIds, studentNames } from "@/lib/aw-plans.server";
import { renewalLists, type RenewSub } from "@/lib/aw-renewal";

const db = supabaseAdmin as unknown as SupabaseClient;
// Rows shown in each list; the totals count all.
const SHOWN = 100;

export type RenewalRow = { user_id: string; student: string; plan: string; ends_at: string };

export type RenewalAdmin = {
  ready: boolean;
  due: RenewalRow[];
  due_total: number;
  lapsed: RenewalRow[];
  lapsed_total: number;
  renewed: number;
};

export async function renewalAdmin(now = new Date()): Promise<RenewalAdmin> {
  const empty = { due: [], due_total: 0, lapsed: [], lapsed_total: 0, renewed: 0 };
  const since = new Date(now.getTime() - 400 * 86_400_000).toISOString();
  const { data, error } = await db
    .from("aw_subscriptions")
    .select("id, user_id, plan_id, plan, status, starts_at, ends_at, created_at")
    .in("status", ["active"])
    .not("user_id", "is", null)
    .gte("ends_at", since)
    .limit(20_000);
  if (error) {
    if (/does not exist|schema cache/i.test(error.message)) return { ready: false, ...empty };
    throw new Error(error.message);
  }
  const series = await seriesPlanIds();
  const rows = ((data ?? []) as (RenewSub & { plan: { name: string } | null })[]).filter(
    (r) => !series.has(r.plan_id),
  );
  const lists = renewalLists(rows, now);
  const due = lists.due.slice(0, SHOWN);
  const lapsed = lists.lapsed.slice(0, SHOWN);
  const names = await studentNames([...new Set([...due, ...lapsed].map((s) => s.user_id))]);
  const planName = new Map(rows.map((r) => [r.id, r.plan?.name ?? "Plan"]));
  const row = (s: RenewSub): RenewalRow => ({
    user_id: s.user_id,
    student: names.get(s.user_id) ?? s.user_id.slice(0, 8),
    plan: planName.get(s.id) ?? "Plan",
    ends_at: s.ends_at!,
  });
  return {
    ready: true,
    due: due.map(row),
    due_total: lists.due.length,
    lapsed: lapsed.map(row),
    lapsed_total: lists.lapsed.length,
    renewed: lists.renewed,
  };
}
