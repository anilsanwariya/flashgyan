// Server-only: the answer writing overview for the admin. It only reads, and
// each part stands alone, so a part whose migration hasn't run is left out
// (null) instead of failing the page.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { seriesPlanIds } from "@/lib/aw-plans.server";
import { teamWork, type TeamMember } from "@/lib/aw-staff.server";
import { TURNAROUND_HOURS } from "@/lib/aw-copies";
import { isRunning } from "@/lib/aw-renewal";
import {
  dailyTotals,
  istMonthStart,
  turnaround,
  type DayTotal,
  type Turnaround,
} from "@/lib/aw-dashboard";

const db = supabaseAdmin as unknown as SupabaseClient;

export type PlanSales = { name: string; series: boolean; count: number; paise: number };

export type AwOverview = {
  at: string;
  sales: {
    month_paise: number;
    month_count: number;
    // The same days of last month, to compare like with like.
    last_month_to_date_paise: number;
    last_month_paise: number;
    refunds_month: number;
    free_month: number;
    new_students_month: number;
    active_students: number;
    days: DayTotal[];
    top: PlanSales[];
  } | null;
  copies: {
    waiting: number;
    checking: number;
    with_mentor: number;
    late: number;
    checked_week: number;
    turnaround: Turnaround;
  } | null;
  reevals_open: number | null;
  calls_to_set: number | null;
  tests_open: number | null;
  team: TeamMember[] | null;
};

type SaleRow = {
  id: string;
  // null once the student deleted their account (ADR-059).
  user_id: string;
  plan_id: string;
  plan: { name: string } | null;
  status: string;
  source: string;
  amount_paise: number;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  paid_at?: string | null;
};

const paid = (s: SaleRow) =>
  s.source === "razorpay" && (s.status === "active" || s.status === "expired");

async function salesPart(now: Date): Promise<AwOverview["sales"]> {
  const read = (cols: string) =>
    db
      .from("aw_subscriptions")
      .select(cols)
      .neq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(20_000);
  const cols =
    "id, user_id, plan_id, plan, status, source, amount_paise, starts_at, ends_at, created_at";
  // paid_at comes with the renewal migration.
  let { data, error } = await read(`${cols}, paid_at`);
  if (error && /paid_at/i.test(error.message)) ({ data, error } = await read(cols));
  if (error) return null;
  const rows = (data ?? []) as unknown as SaleRow[];
  const series = await seriesPlanIds();
  // When it was bought: a renewal starts later than that.
  const at = (s: SaleRow) => s.paid_at ?? s.starts_at ?? s.created_at;
  const monthStart = istMonthStart(now).getTime();
  const lastStart = istMonthStart(now, 1).getTime();
  const sameDayLast = lastStart + (now.getTime() - monthStart);
  const inMonth = (s: SaleRow) => Date.parse(at(s)) >= monthStart;
  const inLast = (s: SaleRow) => {
    const t = Date.parse(at(s));
    return t >= lastStart && t < monthStart;
  };

  const month = rows.filter((s) => paid(s) && inMonth(s));
  const last = rows.filter((s) => paid(s) && inLast(s));
  const firstStart = new Map<string, number>();
  for (const s of rows) {
    // A deleted account's purchases still count as sales, not as a student.
    if (!s.user_id) continue;
    const t = Date.parse(at(s));
    if (!firstStart.has(s.user_id) || t < firstStart.get(s.user_id)!) firstStart.set(s.user_id, t);
  }
  const active = new Set(rows.filter((s) => s.user_id && isRunning(s, now)).map((s) => s.user_id));
  const top = new Map<string, PlanSales>();
  for (const s of month) {
    const row = top.get(s.plan_id) ?? {
      name: s.plan?.name ?? "Plan",
      series: series.has(s.plan_id),
      count: 0,
      paise: 0,
    };
    row.count += 1;
    row.paise += s.amount_paise;
    top.set(s.plan_id, row);
  }
  const sum = (list: SaleRow[]) => list.reduce((n, s) => n + s.amount_paise, 0);
  return {
    month_paise: sum(month),
    month_count: month.length,
    last_month_to_date_paise: sum(last.filter((s) => Date.parse(at(s)) < sameDayLast)),
    last_month_paise: sum(last),
    refunds_month: rows.filter((s) => s.status === "refunded" && inMonth(s)).length,
    free_month: rows.filter((s) => s.source === "coupon" && inMonth(s)).length,
    new_students_month: [...firstStart.values()].filter((t) => t >= monthStart).length,
    active_students: active.size,
    days: dailyTotals(
      rows
        .filter((s) => paid(s) && Date.parse(at(s)) >= now.getTime() - 31 * 86_400_000)
        .map((s) => ({ at: at(s), paise: s.amount_paise })),
      30,
      now,
    ),
    top: [...top.values()].sort((a, b) => b.paise - a.paise || b.count - a.count).slice(0, 6),
  };
}

// A head-only count query, filtered by `where`.
function headCount(table: string) {
  return db.from(table).select("id", { count: "exact", head: true });
}

async function count(
  table: string,
  where: (q: ReturnType<typeof headCount>) => unknown,
): Promise<number | null> {
  const q = headCount(table);
  const { count: n, error } = (await where(q)) as { count: number | null; error: unknown };
  return error ? null : (n ?? 0);
}

async function copiesPart(now: Date): Promise<AwOverview["copies"]> {
  const lateBefore = new Date(now.getTime() - TURNAROUND_HOURS * 3_600_000).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const monthAgo = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const [waiting, checking, review, late, week, recent] = await Promise.all([
    count("aw_copies", (q) => q.eq("status", "submitted")),
    count("aw_copies", (q) => q.eq("status", "checking")),
    count("aw_copies", (q) => q.eq("status", "review")),
    count("aw_copies", (q) =>
      q.in("status", ["submitted", "checking", "review"]).lt("submitted_at", lateBefore),
    ),
    count("aw_copies", (q) => q.eq("status", "checked").gte("checked_at", weekAgo)),
    db
      .from("aw_copies")
      .select("submitted_at, checked_at")
      .eq("status", "checked")
      .gte("checked_at", monthAgo)
      .limit(10_000),
  ]);
  if (waiting === null || recent.error) return null;
  return {
    waiting,
    checking: checking ?? 0,
    with_mentor: review ?? 0,
    late: late ?? 0,
    checked_week: week ?? 0,
    turnaround: turnaround(
      (recent.data ?? []) as { submitted_at: string | null; checked_at: string | null }[],
      TURNAROUND_HOURS,
    ),
  };
}

export async function awOverview(): Promise<AwOverview> {
  const now = new Date();
  const nowIso = now.toISOString();
  const [sales, copies, reevals, calls, tests, team] = await Promise.all([
    salesPart(now),
    copiesPart(now),
    count("aw_reevals", (q) => q.eq("status", "open")),
    count("aw_calls", (q) => q.eq("status", "requested")),
    count("aw_tests", (q) => q.lte("opens_at", nowIso).gt("due_at", nowIso)),
    teamWork().catch(() => null),
  ]);
  return {
    at: nowIso,
    sales,
    copies,
    reevals_open: reevals,
    calls_to_set: calls,
    tests_open: tests,
    team: team?.filter((m) => m.active) ?? null,
  };
}
