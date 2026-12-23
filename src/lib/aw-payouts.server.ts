// Server-only: paying evaluators and mentors. The admin picks a period, sees
// what each person earned in it and hasn't been paid, downloads it as CSV,
// pays outside the site, then marks it paid with a UPI or bank reference.
// The payout record comes from migration 20261231230000_answer_writing_payouts.sql;
// before it runs, marking paid still works (it just keeps no payout history).
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { studentNames } from "@/lib/aw-plans.server";
import { copyExtras } from "@/lib/aw-copy-extras.server";
import {
  groupPayouts,
  istDayOf,
  periodRange,
  type PayoutLine,
  type PayoutStaff,
  type PayoutWork,
  type Period,
} from "@/lib/aw-payouts";

const db = supabaseAdmin as unknown as SupabaseClient;

const missing = (message: string | undefined) =>
  /aw_payouts|payout_id|does not exist|schema cache/i.test(message ?? "");

function fail(error: { message: string } | null | undefined): never {
  throw new Error(error?.message ?? "Something went wrong");
}

type Earning = {
  id: string;
  staff_id: string;
  copy_id: string | null;
  call_id: string | null;
  amount_paise: number;
  created_at: string;
};

const EARNING_COLS = "id, staff_id, copy_id, call_id, amount_paise, created_at";

async function inPieces<T>(
  ids: string[],
  read: (
    piece: string[],
  ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 150) {
    const { data, error } = await read(unique.slice(i, i + 150));
    if (error) fail(error);
    out.push(...((data ?? []) as T[]));
  }
  return out;
}

type Person = { name: string; role: string; phone: string; account: string };

// A short id for someone without a name; a deleted account has none (ADR-059).
const shortId = (id: string | null) => (id ? id.slice(0, 8) : "Deleted account");

async function people(ids: (string | null)[]): Promise<Map<string, Person>> {
  const unique = [...new Set(ids)].filter((id): id is string => Boolean(id));
  const [rows, accounts] = await Promise.all([
    inPieces<{ user_id: string; name: string; role: string; phone: string }>(unique, (piece) =>
      db.from("aw_staff").select("user_id, name, role, phone").in("user_id", piece),
    ),
    studentNames(unique),
  ]);
  const byId = new Map(rows.map((r) => [r.user_id, r]));
  return new Map(
    unique.map((id) => {
      const r = byId.get(id);
      const account = accounts.get(id) ?? id.slice(0, 8);
      return [
        id,
        { name: r?.name || account, role: r?.role ?? "", phone: r?.phone ?? "", account },
      ];
    }),
  );
}

// Each earning with what it was for: the copy's code and kind (and question
// count for a daily copy), or the call's topic.
async function toLines(earnings: Earning[], known?: Map<string, Person>): Promise<PayoutLine[]> {
  const copyIds = earnings.flatMap((e) => (e.copy_id ? [e.copy_id] : []));
  const callIds = earnings.flatMap((e) => (e.call_id ? [e.call_id] : []));
  const [copies, calls, who] = await Promise.all([
    inPieces<{ id: string; code: string; kind: string }>(copyIds, (piece) =>
      db.from("aw_copies").select("id, code, kind").in("id", piece),
    ),
    inPieces<{ id: string; topic: string }>(callIds, (piece) =>
      db.from("aw_calls").select("id, topic").in("id", piece),
    ),
    known ?? people(earnings.map((e) => e.staff_id)),
  ]);
  const extras = new Map<string, number>();
  const uniqueCopies = [...new Set(copyIds)];
  for (let i = 0; i < uniqueCopies.length; i += 150) {
    for (const [id, x] of await copyExtras(uniqueCopies.slice(i, i + 150)))
      extras.set(id, x.question_count);
  }
  const copy = new Map(copies.map((c) => [c.id, c]));
  const call = new Map(calls.map((c) => [c.id, c]));
  return earnings.map((e) => {
    const c = e.copy_id ? copy.get(e.copy_id) : undefined;
    const work: PayoutWork = e.call_id
      ? "call"
      : c?.kind === "daily" || c?.kind === "test"
        ? c.kind
        : "paper";
    const p = who.get(e.staff_id);
    return {
      earning_id: e.id,
      staff_id: e.staff_id,
      staff_name: p?.name ?? shortId(e.staff_id),
      role: p?.role ?? "",
      at: e.created_at,
      work,
      ref: e.call_id
        ? (call.get(e.call_id)?.topic ?? "Call").slice(0, 80)
        : (c?.code ?? "Copy removed"),
      questions: work === "daily" ? (extras.get(e.copy_id ?? "") ?? 1) : 1,
      amount_paise: e.amount_paise,
    };
  });
}

// Pages through, since the database hands back at most 1,000 rows at a time.
const PAGE = 1000;
const MAX_ROWS = 20_000;

async function allRows<T>(
  read: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await read(from, from + PAGE - 1);
    if (error) fail(error);
    out.push(...((data ?? []) as T[]));
    if ((data ?? []).length < PAGE) break;
  }
  return out;
}

function unpaidIn(start: string, end: string, staffId?: string): Promise<Earning[]> {
  return allRows<Earning>((from, to) => {
    let q = db
      .from("aw_earnings")
      .select(EARNING_COLS)
      .is("paid_at", null)
      .not("staff_id", "is", null)
      .gte("created_at", start)
      .lt("created_at", end);
    if (staffId) q = q.eq("staff_id", staffId);
    return q.order("created_at").order("id").range(from, to);
  });
}

function range(p: Period) {
  const r = periodRange(p);
  if ("error" in r) throw new Error(r.error);
  return r;
}

export type PayoutPreview = {
  period: Period;
  staff: PayoutStaff[];
  lines: PayoutLine[];
  total_paise: number;
  // Unpaid earnings from before the period, so nothing is forgotten.
  older_unpaid_paise: number;
  // When it was read: paying it marks only earnings from up to then.
  as_of: string;
};

export async function payoutPreview(p: Period): Promise<PayoutPreview> {
  const { start, end } = range(p);
  const asOf = new Date().toISOString();
  const [earnings, older] = await Promise.all([
    unpaidIn(start, end),
    allRows<{ amount_paise: number }>((from, to) =>
      db
        .from("aw_earnings")
        .select("amount_paise")
        .is("paid_at", null)
        .not("staff_id", "is", null)
        .lt("created_at", start)
        .order("id")
        .range(from, to),
    ),
  ]);
  const who = await people(earnings.map((e) => e.staff_id));
  const lines = await toLines(earnings, who);
  const staff = groupPayouts(lines, who);
  return {
    period: p,
    staff,
    lines,
    total_paise: staff.reduce((n, s) => n + s.amount_paise, 0),
    older_unpaid_paise: older.reduce((n, r) => n + r.amount_paise, 0),
    as_of: asOf,
  };
}

export type PaidOut = { staff_id: string; name: string; items: number; amount_paise: number };

// Marks one person's unpaid earnings in the period as paid, with a payout
// record when the migration has run. Earnings already marked paid (another
// admin at the same moment) are left alone, and the record shows only what
// this call marked. With asOf (when the admin's screen was read), earnings
// that came in after it aren't marked: the admin is paying what they saw.
async function payOne(
  staffId: string,
  p: Period,
  start: string,
  end: string,
  reference: string,
  adminId: string | null,
  asOf?: string,
): Promise<{ items: number; amount_paise: number }> {
  const cutoff = asOf ? Date.parse(asOf) : NaN;
  const earnings = (await unpaidIn(start, end, staffId)).filter(
    (e) => Number.isNaN(cutoff) || Date.parse(e.created_at) <= cutoff,
  );
  if (!earnings.length) return { items: 0, amount_paise: 0 };

  let payoutId: string | null = null;
  const { data: payout, error: payoutError } = await db
    .from("aw_payouts")
    .insert({
      staff_id: staffId,
      period_from: p.from,
      period_to: p.to,
      amount_paise: earnings.reduce((n, e) => n + e.amount_paise, 0),
      items: earnings.length,
      reference,
      paid_by: adminId,
    })
    .select("id")
    .single();
  if (payoutError) {
    if (!missing(payoutError.message)) fail(payoutError);
  } else {
    payoutId = (payout as { id: string }).id;
  }

  const paidAt = new Date().toISOString();
  const marked = await inPieces<{ amount_paise: number }>(
    earnings.map((e) => e.id),
    (piece) =>
      db
        .from("aw_earnings")
        .update(payoutId ? { paid_at: paidAt, payout_id: payoutId } : { paid_at: paidAt })
        .in("id", piece)
        .eq("staff_id", staffId)
        .is("paid_at", null)
        .select("amount_paise"),
  );
  const done = {
    items: marked.length,
    amount_paise: marked.reduce((n, r) => n + r.amount_paise, 0),
  };
  if (payoutId) {
    if (!done.items) await db.from("aw_payouts").delete().eq("id", payoutId);
    else if (done.items !== earnings.length)
      await db
        .from("aw_payouts")
        .update({ items: done.items, amount_paise: done.amount_paise })
        .eq("id", payoutId);
  }
  return done;
}

export async function payOut(
  input: Period & { staff_ids: string[]; reference: string; as_of?: string },
  adminId: string,
): Promise<{ paid: PaidOut[]; total_paise: number }> {
  const { start, end } = range(input);
  const who = await people(input.staff_ids);
  const paid: PaidOut[] = [];
  for (const id of [...new Set(input.staff_ids)]) {
    const r = await payOne(id, input, start, end, input.reference.trim(), adminId, input.as_of);
    if (r.items) paid.push({ staff_id: id, name: who.get(id)?.name ?? id.slice(0, 8), ...r });
  }
  return { paid, total_paise: paid.reduce((n, r) => n + r.amount_paise, 0) };
}

// Everything a person has earned and not been paid, whatever the date.
export async function payAll(
  staffId: string,
  adminId: string | null,
  asOf?: string,
): Promise<{ paise: number; copies: number }> {
  const { data, error } = await db
    .from("aw_earnings")
    .select("created_at")
    .eq("staff_id", staffId)
    .is("paid_at", null)
    .order("created_at")
    .limit(1);
  if (error) fail(error);
  const first = (data ?? [])[0] as { created_at: string } | undefined;
  if (!first) return { paise: 0, copies: 0 };
  const now = new Date();
  const p: Period = { from: istDayOf(new Date(first.created_at)), to: istDayOf(now) };
  // The day after today, in case an earning lands while this runs.
  const end = new Date(now.getTime() + 2 * 86_400_000).toISOString();
  const start = new Date(first.created_at).toISOString();
  const r = await payOne(staffId, p, start, end, "", adminId, asOf);
  return { paise: r.amount_paise, copies: r.items };
}

export type PayoutRecord = {
  id: string;
  staff_id: string;
  name: string;
  period_from: string;
  period_to: string;
  amount_paise: number;
  items: number;
  reference: string;
  paid_at: string;
};

const PAYOUT_COLS = "id, staff_id, period_from, period_to, amount_paise, items, reference, paid_at";

async function named(rows: Omit<PayoutRecord, "name">[]): Promise<PayoutRecord[]> {
  const who = await people(rows.map((r) => r.staff_id));
  return rows.map((r) => ({ ...r, name: who.get(r.staff_id)?.name ?? shortId(r.staff_id) }));
}

// The admin's recent payouts; ready is false until the migration runs.
export async function payoutHistory(): Promise<{ ready: boolean; payouts: PayoutRecord[] }> {
  const { data, error } = await db
    .from("aw_payouts")
    .select(PAYOUT_COLS)
    .order("paid_at", { ascending: false })
    .limit(60);
  if (error) {
    if (missing(error.message)) return { ready: false, payouts: [] };
    fail(error);
  }
  return { ready: true, payouts: await named((data ?? []) as Omit<PayoutRecord, "name">[]) };
}

// The copies and calls one payout covered, for downloading again.
export async function payoutLines(
  payoutId: string,
): Promise<{ payout: PayoutRecord; lines: PayoutLine[] }> {
  const { data, error } = await db
    .from("aw_payouts")
    .select(PAYOUT_COLS)
    .eq("id", payoutId)
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("That payout isn't there any more.");
  const [payout] = await named([data as Omit<PayoutRecord, "name">]);
  const earnings = await allRows<Earning>((from, to) =>
    db
      .from("aw_earnings")
      .select(EARNING_COLS)
      .eq("payout_id", payoutId)
      .order("created_at")
      .order("id")
      .range(from, to),
  );
  return { payout, lines: await toLines(earnings) };
}

// A staff member's own recent payouts, for the checking page; empty until
// the migration runs.
export async function myPayouts(staffId: string): Promise<Omit<PayoutRecord, "name">[]> {
  const { data, error } = await db
    .from("aw_payouts")
    .select(PAYOUT_COLS)
    .eq("staff_id", staffId)
    .order("paid_at", { ascending: false })
    .limit(12);
  if (error) {
    if (missing(error.message)) return [];
    fail(error);
  }
  return (data ?? []) as Omit<PayoutRecord, "name">[];
}
