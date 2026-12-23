// Server-only: RAS Mains answer writing plans, purchases through Razorpay and
// students' credits. Tables come from migration
// 20261231100000_answer_writing_plans.sql; before it runs, plans are empty and
// purchases say the migration is needed.
import { Buffer } from "buffer";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  checkoutSignatureValid,
  paidPaymentFromWebhook,
  webhookSignatureValid,
} from "@/lib/razorpay";
import { isPlaceholderEmail } from "../../supabase/functions/_shared/tg-link.ts";
import {
  afterPaid,
  claimCouponUse,
  quoteCoupon,
  salesExtras,
  unclaimCouponUse,
} from "@/lib/aw-invoice.server";
import { isRunning, isUpcoming, renewalStart } from "@/lib/aw-renewal";

// The aw_ tables aren't in the generated types until Lovable regenerates them.
const db = supabaseAdmin as unknown as SupabaseClient;

// Checkouts a student can start an hour (each makes a Razorpay order).
const ORDERS_PER_HOUR = 10;
// Razorpay's webhook bodies are a few KB; anything far larger isn't one.
const WEBHOOK_MAX_BYTES = 256 * 1024;
const AMOUNT_MISMATCH = "Amount doesn't match";

// Counts one checkout; false once a student has started ORDERS_PER_HOUR this
// hour. A limiter error lets the checkout through.
async function orderAllowed(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc(
    "saathi_consume_rate_limit" as never,
    { rl_key: `aw-order:${userId}`, window_seconds: 3600, max_hits: ORDERS_PER_HOUR } as never,
  );
  if (error) console.error("aw order limit:", error.message);
  return error ? true : data !== false;
}

export type Plan = {
  id: string;
  name: string;
  description: string;
  price_paise: number;
  validity_days: number;
  daily_answers: number;
  paper_credits: number;
  call_credits: number;
  ai_precheck: boolean;
  ai_audit: boolean;
  on_sale: boolean;
  position: number;
};

export type PlanInput = Omit<Plan, "id"> & { id?: string };

export type SubscriptionStatus = "pending" | "active" | "expired" | "cancelled" | "refunded";

export type Subscription = {
  id: string;
  user_id: string;
  plan_id: string;
  plan: Plan;
  status: SubscriptionStatus;
  // "coupon": made free by a coupon, so no payment.
  source: "razorpay" | "admin" | "coupon";
  note: string;
  amount_paise: number;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
};

export type MyAnswerWriting = {
  ready: boolean;
  // Active plans now, newest first.
  active: Subscription[];
  // Plans bought to start when a running one ends (renewals), soonest first.
  upcoming: Subscription[];
  // Everything bought, for the history list.
  history: Subscription[];
  // Answers a day across active plans; unused ones expire at midnight (IST).
  daily_answers: number;
  paper_credits: number;
  call_credits: number;
  // Plans that are test series (sold on their own): their purchases show
  // under Test series, not as plans.
  series_plan_ids: string[];
};

const PLAN_COLS =
  "id, name, description, price_paise, validity_days, daily_answers, paper_credits, call_credits, ai_precheck, ai_audit, on_sale, position";
const SUB_COLS =
  "id, user_id, plan_id, plan, status, source, note, amount_paise, razorpay_order_id, razorpay_payment_id, starts_at, ends_at, created_at";

export const MIGRATION_NEEDED =
  "Answer writing isn't switched on yet (run the 20261231100000_answer_writing_plans migration).";

function isMissingTable(message: string | undefined) {
  return Boolean(
    message && /aw_(plans|subscriptions|credits)|schema cache|does not exist/i.test(message),
  );
}

function fail(error: { message: string } | null): never {
  throw new Error(isMissingTable(error?.message) ? MIGRATION_NEEDED : (error?.message ?? "Failed"));
}

// An active plan whose end has passed shows as expired; no job needs to run.
function withLiveStatus(s: Subscription): Subscription {
  if (s.status === "active" && s.ends_at && Date.parse(s.ends_at) <= Date.now()) {
    return { ...s, status: "expired" };
  }
  return s;
}

export function paymentsReady() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

// The hidden plans behind test series (aw_series.plan_id); none before the
// test series migration runs.
export async function seriesPlanIds(): Promise<Set<string>> {
  const { data, error } = await db.from("aw_series").select("plan_id");
  if (error) return new Set();
  return new Set(((data ?? []) as { plan_id: string }[]).map((r) => r.plan_id));
}

// ---------- Public ----------

export async function plansOnSale(): Promise<{ ready: boolean; plans: Plan[]; payments: boolean }> {
  const { data, error } = await db
    .from("aw_plans")
    .select(PLAN_COLS)
    .eq("on_sale", true)
    .order("position")
    .order("price_paise");
  if (error) {
    if (isMissingTable(error.message))
      return { ready: false, plans: [], payments: paymentsReady() };
    throw new Error(error.message);
  }
  const series = await seriesPlanIds();
  return {
    ready: true,
    plans: ((data ?? []) as Plan[]).filter((p) => !series.has(p.id)),
    payments: paymentsReady(),
  };
}

// ---------- Students ----------

export async function myAnswerWriting(userId: string): Promise<MyAnswerWriting> {
  const empty = {
    active: [],
    upcoming: [],
    history: [],
    daily_answers: 0,
    paper_credits: 0,
    call_credits: 0,
    series_plan_ids: [],
  };
  const { data, error } = await db
    .from("aw_subscriptions")
    .select(SUB_COLS)
    .eq("user_id", userId)
    .neq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    if (isMissingTable(error.message)) return { ready: false, ...empty };
    throw new Error(error.message);
  }
  const history = ((data ?? []) as Subscription[]).map(withLiveStatus);
  const now = new Date();
  const active = history.filter((s) => isRunning(s, now));
  const upcoming = history
    .filter((s) => isUpcoming(s, now))
    .sort((a, b) => Date.parse(a.starts_at!) - Date.parse(b.starts_at!));
  const [balances, series] = await Promise.all([
    creditBalances(
      userId,
      active.map((s) => s.id),
    ),
    seriesPlanIds(),
  ]);
  return {
    ready: true,
    active,
    upcoming,
    history,
    daily_answers: active.reduce((n, s) => n + (s.plan.daily_answers ?? 0), 0),
    paper_credits: balances.paper,
    call_credits: balances.call,
    series_plan_ids: [...series],
  };
}

// Credits count only while their plan is active: they end with it.
async function creditBalances(userId: string, activeIds: string[]) {
  const out = { paper: 0, call: 0 };
  if (!activeIds.length) return out;
  const { data, error } = await db
    .from("aw_credits")
    .select("kind, delta")
    .eq("user_id", userId)
    .in("subscription_id", activeIds);
  if (error) fail(error);
  for (const r of (data ?? []) as { kind: "paper" | "call"; delta: number }[])
    out[r.kind] += r.delta;
  return out;
}

function razorpayAuth() {
  const id = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!id || !secret) throw new Error("Payments aren't set up yet. Please try again later.");
  return { id, secret, header: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}` };
}

export type CheckoutOrder = {
  free?: false;
  key_id: string;
  order_id: string;
  amount: number;
  currency: "INR";
  plan_name: string;
  email: string | null;
  name: string | null;
};

// Checks a coupon before checkout, to show the price after it.
export async function couponForPlan(userId: string, planId: string, code: string) {
  const { data: plan, error } = await db
    .from("aw_plans")
    .select("id, price_paise")
    .eq("id", planId)
    .eq("on_sale", true)
    .maybeSingle();
  if (error) fail(error);
  if (!plan) throw new Error("This plan isn't on sale any more.");
  const p = plan as { id: string; price_paise: number };
  const q = await quoteCoupon(userId, p.id, code, p.price_paise);
  return {
    code: q.code,
    price_paise: q.price_paise,
    discount_paise: q.discount_paise,
    final_paise: q.final_paise,
  };
}

// A coupon that took the whole price: the plan started with no payment.
export type FreeOrder = { free: true; plan_name: string };

// Starts a purchase: a pending row and a Razorpay order for the plan's price,
// less a coupon's discount. A coupon that makes it free starts the plan now.
export async function createOrder(
  userId: string,
  planId: string,
  couponCode?: string,
): Promise<CheckoutOrder | FreeOrder> {
  if (!(await orderAllowed(userId)))
    throw new Error("Too many payment attempts. Please wait an hour and try again.");
  const { data: plan, error } = await db
    .from("aw_plans")
    .select(PLAN_COLS)
    .eq("id", planId)
    .eq("on_sale", true)
    .maybeSingle();
  if (error) fail(error);
  if (!plan) throw new Error("This plan isn't on sale any more.");
  const p = plan as Plan;
  const quote = couponCode?.trim()
    ? await quoteCoupon(userId, p.id, couponCode, p.price_paise)
    : null;
  const couponFields = quote
    ? {
        coupon_id: quote.coupon_id,
        coupon_code: quote.code,
        list_price_paise: p.price_paise,
        discount_paise: quote.discount_paise,
      }
    : {};
  if (quote && quote.final_paise === 0) return startFree(userId, p, quote.coupon_id, couponFields);

  const auth = razorpayAuth();
  const amount = quote ? quote.final_paise : p.price_paise;
  const { data: sub, error: subError } = await db
    .from("aw_subscriptions")
    .insert({ user_id: userId, plan_id: p.id, plan: p, amount_paise: amount, ...couponFields })
    .select("id")
    .single();
  if (subError || !sub) fail(subError);

  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { authorization: auth.header, "content-type": "application/json" },
    body: JSON.stringify({
      amount,
      currency: "INR",
      receipt: sub.id,
      // Captured as soon as it's authorised, so a plan never starts on a payment
      // that is then left uncaptured and refunded by Razorpay.
      payment_capture: 1,
      notes: { subscription_id: sub.id, plan: p.name, ...(quote ? { coupon: quote.code } : {}) },
    }),
  });
  const order = (await res.json().catch(() => ({}))) as {
    id?: string;
    error?: { description?: string };
  };
  if (!res.ok || !order.id) {
    await db.from("aw_subscriptions").delete().eq("id", sub.id);
    throw new Error(order.error?.description ?? "Couldn't start the payment. Please try again.");
  }
  await db.from("aw_subscriptions").update({ razorpay_order_id: order.id }).eq("id", sub.id);

  const { data: u } = await supabaseAdmin.auth.admin.getUserById(userId);
  const email = u?.user?.email;
  const meta = (u?.user?.user_metadata ?? {}) as { full_name?: string; name?: string };
  return {
    key_id: auth.id,
    order_id: order.id,
    amount,
    currency: "INR",
    plan_name: p.name,
    email: email && !isPlaceholderEmail(email) ? email : null,
    name: meta.full_name ?? meta.name ?? null,
  };
}

// When a plan bought now starts and ends: at once, or, when the student
// already has this plan running or queued, from the end of the last of them
// (a renewal). Test series start at once. paid_at is when it was bought.
async function activeTimes(userId: string, p: Plan, now = new Date()) {
  let starts = now;
  if (!(await seriesPlanIds()).has(p.id)) {
    const { data, error } = await db
      .from("aw_subscriptions")
      .select("ends_at")
      .eq("user_id", userId)
      .eq("plan_id", p.id)
      .eq("status", "active")
      .gt("ends_at", now.toISOString())
      .order("ends_at", { ascending: false })
      .limit(1);
    if (error) fail(error);
    starts = renewalStart(now, (data?.[0] as { ends_at: string } | undefined)?.ends_at);
  }
  return {
    starts_at: starts.toISOString(),
    ends_at: new Date(starts.getTime() + p.validity_days * 86_400_000).toISOString(),
    paid_at: now.toISOString(),
  };
}

// Writes an active plan with its times. Before the renewal migration adds
// paid_at, a plan always starts when it's bought (a queued start would date
// its invoice in the future).
async function withTimes<T>(
  userId: string,
  p: Plan,
  write: (times: {
    starts_at: string;
    ends_at: string;
    paid_at?: string;
  }) => PromiseLike<{ data: T | null; error: { message: string } | null }>,
): Promise<{ data: T | null; error: { message: string } | null }> {
  const res = await write(await activeTimes(userId, p));
  if (!res.error || !/paid_at/i.test(res.error.message)) return res;
  const now = new Date();
  return write({
    starts_at: now.toISOString(),
    ends_at: new Date(now.getTime() + p.validity_days * 86_400_000).toISOString(),
  });
}

// A plan made free by a coupon: the coupon's use is claimed within its limit
// first, then the plan starts now.
async function startFree(
  userId: string,
  p: Plan,
  couponId: string,
  couponFields: Record<string, unknown>,
): Promise<FreeOrder> {
  const claim = await claimCouponUse(couponId, userId, true);
  if (claim === "already_used") throw new Error("You've already used this coupon.");
  if (claim !== "ok") throw new Error("This coupon has been used up.");
  const { data: sub, error } = await withTimes(userId, p, (times) =>
    db
      .from("aw_subscriptions")
      .insert({
        user_id: userId,
        plan_id: p.id,
        plan: p,
        amount_paise: 0,
        source: "coupon",
        status: "active",
        ...times,
        ...couponFields,
      })
      .select(SUB_COLS)
      .single(),
  );
  if (error || !sub) {
    await unclaimCouponUse(couponId, userId);
    fail(error);
  }
  await grantCredits(sub as Subscription);
  return { free: true, plan_name: p.name };
}

// Starts the plan bought with this order, once. Called by checkout's handler
// and by the webhook, whichever comes first; the other finds it done.
async function activate(
  orderId: string,
  paymentId: string,
  amount?: number,
): Promise<Subscription> {
  const { data: found, error } = await db
    .from("aw_subscriptions")
    .select(SUB_COLS)
    .eq("razorpay_order_id", orderId)
    .maybeSingle();
  if (error) fail(error);
  if (!found) throw new Error("Unknown order");
  const sub = found as Subscription;
  if (amount !== undefined && amount !== sub.amount_paise) throw new Error(AMOUNT_MISMATCH);
  if (sub.status !== "pending") return withLiveStatus(sub);

  const { data: updated, error: upError } = await withTimes(sub.user_id, sub.plan, (times) =>
    db
      .from("aw_subscriptions")
      .update({
        status: "active",
        razorpay_payment_id: paymentId,
        ...times,
        updated_at: new Date().toISOString(),
      })
      .eq("id", sub.id)
      .eq("status", "pending")
      .select(SUB_COLS)
      .maybeSingle(),
  );
  if (upError) fail(upError);
  if (!updated) return withLiveStatus(sub); // the other path got there first
  await grantCredits(updated as Subscription);
  await afterPaid(sub.id);
  return updated as Subscription;
}

async function grantCredits(sub: Subscription) {
  const rows = [
    { kind: "paper", delta: sub.plan.paper_credits },
    { kind: "call", delta: sub.plan.call_credits },
  ]
    .filter((r) => r.delta > 0)
    .map((r) => ({ ...r, user_id: sub.user_id, subscription_id: sub.id, reason: "plan" }));
  if (!rows.length) return;
  // The unique index on (subscription_id, kind) for reason 'plan' makes this once only.
  const { error } = await db.from("aw_credits").insert(rows);
  if (error && !/duplicate key/i.test(error.message)) fail(error);
}

export async function confirmPayment(
  userId: string,
  input: { order_id: string; payment_id: string; signature: string },
): Promise<Subscription> {
  const { secret } = razorpayAuth();
  const ok = await checkoutSignatureValid(
    input.order_id,
    input.payment_id,
    input.signature,
    secret,
  );
  if (!ok) throw new Error("We couldn't confirm this payment. If money was taken, contact us.");
  const sub = await activate(input.order_id, input.payment_id);
  if (sub.user_id !== userId) throw new Error("This payment belongs to another account.");
  return sub;
}

// POST /api/razorpay/webhook: payments confirmed by Razorpay, for when the
// student's browser closed before checkout's handler ran.
export async function handleRazorpayWebhook(request: Request): Promise<Response> {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return new Response("not configured", { status: 503 });
  if (Number(request.headers.get("content-length") ?? 0) > WEBHOOK_MAX_BYTES)
    return new Response("too large", { status: 413 });
  const raw = await request.text();
  if (raw.length > WEBHOOK_MAX_BYTES) return new Response("too large", { status: 413 });
  if (!(await webhookSignatureValid(raw, request.headers.get("x-razorpay-signature"), secret))) {
    return new Response("bad signature", { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("bad body", { status: 400 });
  }
  const paid = paidPaymentFromWebhook(body);
  if (!paid) return new Response("ignored");
  try {
    await activate(paid.order_id, paid.payment_id, paid.amount);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    // Orders from elsewhere on the same Razorpay account aren't ours: say OK so
    // Razorpay doesn't keep retrying them.
    if (message === "Unknown order") return new Response("not ours");
    // A paid amount that isn't the order's is never activated; retrying won't
    // change it, so it's logged for an admin to look at instead.
    if (message === AMOUNT_MISMATCH) {
      console.error("razorpay webhook: amount doesn't match order", paid.order_id);
      return new Response("amount mismatch");
    }
    console.error("razorpay webhook", message);
    return new Response("error", { status: 500 });
  }
  return new Response("ok");
}

// ---------- Admin (callers check the admin role first) ----------

// Plans only: test series have their own section.
// When not ready, `reason` is the database's own message, so the admin can
// tell a migration that never ran from one that ran but isn't visible yet.
export async function adminPlans(): Promise<{
  ready: boolean;
  plans: Plan[];
  payments: boolean;
  reason?: string;
}> {
  const { data, error } = await db
    .from("aw_plans")
    .select(PLAN_COLS)
    .order("position")
    .order("price_paise");
  if (error) {
    if (isMissingTable(error.message))
      return { ready: false, plans: [], payments: paymentsReady(), reason: error.message };
    throw new Error(error.message);
  }
  const series = await seriesPlanIds();
  return {
    ready: true,
    plans: ((data ?? []) as Plan[]).filter((p) => !series.has(p.id)),
    payments: paymentsReady(),
  };
}

export async function savePlan(input: PlanInput): Promise<Plan> {
  const { id, ...fields } = input;
  const row = { ...fields, updated_at: new Date().toISOString() };
  const q = id ? db.from("aw_plans").update(row).eq("id", id) : db.from("aw_plans").insert(row);
  const { data, error } = await q.select(PLAN_COLS).single();
  if (error || !data) fail(error);
  return data as Plan;
}

// A plan someone bought stays (purchases keep a copy, but the row anchors
// them); it is taken off sale instead.
export async function deletePlan(id: string): Promise<"deleted" | "taken_off_sale"> {
  const { count, error } = await db
    .from("aw_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("plan_id", id);
  if (error) fail(error);
  if (count) {
    const { error: e } = await db.from("aw_plans").update({ on_sale: false }).eq("id", id);
    if (e) fail(e);
    return "taken_off_sale";
  }
  const { error: e } = await db.from("aw_plans").delete().eq("id", id);
  if (e) fail(e);
  return "deleted";
}

export type Sale = Subscription & {
  student: string;
  // From the coupons and invoices migration; empty before it runs.
  invoice_no: string | null;
  coupon_code: string | null;
  discount_paise: number;
};

export async function sales(status: SubscriptionStatus | "all"): Promise<Sale[]> {
  let q = db
    .from("aw_subscriptions")
    .select(SUB_COLS)
    .order("created_at", { ascending: false })
    .limit(200);
  if (status === "pending") q = q.eq("status", "pending");
  else q = q.neq("status", "pending");
  const { data, error } = await q;
  if (error) {
    if (isMissingTable(error.message)) return [];
    throw new Error(error.message);
  }
  const rows = ((data ?? []) as Subscription[])
    .map(withLiveStatus)
    .filter((s) => status === "all" || s.status === status);
  const [names, extras] = await Promise.all([
    studentNames([...new Set(rows.flatMap((r) => (r.user_id ? [r.user_id] : [])))]),
    salesExtras(rows.map((r) => r.id)),
  ]);
  return rows.map((r) => ({
    ...r,
    // A deleted account's purchases are kept without it (ADR-059).
    student: r.user_id ? (names.get(r.user_id) ?? r.user_id.slice(0, 8)) : "Deleted account",
    invoice_no: extras.get(r.id)?.invoice_no ?? null,
    coupon_code: extras.get(r.id)?.coupon_code ?? null,
    discount_paise: extras.get(r.id)?.discount_paise ?? 0,
  }));
}

// How a student shows to the admin: their email, or their Telegram name for a
// Telegram-only account.
export async function studentNames(userIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const { data: profiles } = await db
    .from("profiles")
    .select("user_id, username, first_name, telegram_id")
    .in("user_id", userIds.length ? userIds : ["00000000-0000-0000-0000-000000000000"]);
  const tg = new Map(
    (
      (profiles ?? []) as {
        user_id: string;
        username: string | null;
        first_name: string | null;
        telegram_id: number;
      }[]
    ).map((p) => [
      p.user_id,
      p.username ? `@${p.username}` : (p.first_name ?? `Telegram ${p.telegram_id}`),
    ]),
  );
  await Promise.all(
    userIds.map(async (id) => {
      const { data } = await supabaseAdmin.auth.admin.getUserById(id);
      const email = data?.user?.email;
      const label = email && !isPlaceholderEmail(email) ? email : tg.get(id);
      out.set(id, label ?? id.slice(0, 8));
    }),
  );
  return out;
}

// Finds a student by email, @username or Telegram id, for giving a plan.
export async function findStudent(query: string): Promise<{ user_id: string; label: string }> {
  const q = query.trim();
  if (!q) throw new Error("Enter the student's email, Telegram @username or Telegram id");
  if (q.includes("@") && !q.startsWith("@")) {
    const email = q.toLowerCase();
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw new Error(error.message);
      const hit = data.users.find((u) => u.email?.toLowerCase() === email);
      if (hit) return { user_id: hit.id, label: email };
      if (data.users.length < 1000) break;
    }
    throw new Error("No account with that email. The student signs up on the Account page first.");
  }
  const profile =
    q.startsWith("@") || !/^\d+$/.test(q)
      ? await db
          .from("profiles")
          .select("user_id, username")
          .ilike("username", q.replace(/^@/, ""))
          .maybeSingle()
      : await db
          .from("profiles")
          .select("user_id, username")
          .eq("telegram_id", Number(q))
          .maybeSingle();
  const row = profile.data as { user_id: string | null; username: string | null } | null;
  if (!row) throw new Error("No Telegram user found");
  if (!row.user_id) {
    throw new Error(
      "That Telegram user has no account yet: they open Answer writing in Telegram once.",
    );
  }
  return { user_id: row.user_id, label: row.username ? `@${row.username}` : q };
}

// Gives a plan without a payment (a sale made elsewhere, a free plan or a
// replacement). It starts now.
export async function grantPlan(input: { student: string; plan_id: string; note: string }) {
  const student = await findStudent(input.student);
  const { data: plan, error } = await db
    .from("aw_plans")
    .select(PLAN_COLS)
    .eq("id", input.plan_id)
    .maybeSingle();
  if (error) fail(error);
  if (!plan) throw new Error("Plan not found");
  const p = plan as Plan;
  const { data: sub, error: e } = await withTimes(student.user_id, p, (times) =>
    db
      .from("aw_subscriptions")
      .insert({
        user_id: student.user_id,
        plan_id: p.id,
        plan: p,
        amount_paise: 0,
        source: "admin",
        note: input.note.trim(),
        status: "active",
        ...times,
      })
      .select(SUB_COLS)
      .single(),
  );
  if (e || !sub) fail(e);
  await grantCredits(sub as Subscription);
  return { student: student.label };
}

// Refunds are made by hand in Razorpay; this records them and ends the plan.
export async function setSaleStatus(id: string, status: "refunded" | "cancelled", note: string) {
  const { error } = await db
    .from("aw_subscriptions")
    .update({ status, note: note.trim(), updated_at: new Date().toISOString() })
    .eq("id", id)
    .in("status", ["active", "expired"]);
  if (error) fail(error);
}
