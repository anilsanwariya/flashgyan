// Server-only: coupon codes and GST invoices for answer writing purchases.
// Tables come from migration 20261231190000_answer_writing_invoices_coupons.sql;
// before it runs, coupons say they're not switched on, purchases still work and
// invoices aren't offered.
import { Buffer } from "buffer";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  amountInWords,
  couponDiscount,
  couponProblem,
  gstinValid,
  gstSplit,
  invoiceSeries,
  normalizeCode,
  pdfMoney,
  pdfText,
  stateCode,
  type Coupon,
} from "@/lib/aw-invoice";
import { isPlaceholderEmail } from "../../supabase/functions/_shared/tg-link.ts";

const db = supabaseAdmin as unknown as SupabaseClient;

export const COUPONS_MIGRATION_NEEDED =
  "Coupons aren't switched on yet (run the 20261231190000_answer_writing_invoices_coupons migration).";

function isMissing(message: string | undefined) {
  return Boolean(
    message &&
    /aw_coupons|aw_invoice|coupon_id|invoice_no|billing|schema cache|does not exist/i.test(message),
  );
}

function fail(error: { message: string } | null): never {
  throw new Error(
    isMissing(error?.message) ? COUPONS_MIGRATION_NEEDED : (error?.message ?? "Failed"),
  );
}

const COUPON_COLS =
  "id, code, kind, value, plan_ids, max_uses, uses, once_per_student, starts_at, ends_at, active, note";

// ---------- Coupons at checkout ----------

export type CouponQuote = {
  code: string;
  coupon_id: string;
  price_paise: number;
  discount_paise: number;
  final_paise: number;
};

// Checks a coupon for a student buying a plan at a price, and works out the
// discount. Throws a message the student can read when it can't be used.
export async function quoteCoupon(
  userId: string,
  planId: string,
  input: string,
  price: number,
): Promise<CouponQuote> {
  const code = normalizeCode(input);
  if (!code) throw new Error("That isn't a valid coupon code.");
  const { data, error } = await db
    .from("aw_coupons")
    .select(COUPON_COLS)
    .eq("code", code)
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("No coupon with that code.");
  const coupon = data as Coupon;
  let usedByStudent = false;
  if (coupon.once_per_student) {
    const { count, error: e } = await db
      .from("aw_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("coupon_id", coupon.id)
      .neq("status", "pending");
    if (e) fail(e);
    usedByStudent = Boolean(count);
  }
  // Unpaid orders other students opened just now hold uses of a limited coupon.
  const held =
    coupon.max_uses !== null && coupon.uses < coupon.max_uses
      ? await pendingUses(coupon.id, userId)
      : 0;
  const problem = couponProblem(
    { ...coupon, uses: coupon.uses + held },
    { planId, now: new Date(), usedByStudent },
  );
  if (problem) throw new Error(problem);
  const discount = couponDiscount(coupon, price);
  return {
    code,
    coupon_id: coupon.id,
    price_paise: price,
    discount_paise: discount,
    final_paise: price - discount,
  };
}

// Orders opened this recently and not yet paid hold a use of a limited coupon.
const PENDING_HOLD_MINUTES = 30;

// Other students' unpaid orders with this coupon from the last half hour, so a
// coupon with one use left isn't sold to several students checking out at once.
async function pendingUses(couponId: string, userId: string): Promise<number> {
  const since = new Date(Date.now() - PENDING_HOLD_MINUTES * 60_000).toISOString();
  const { count, error } = await db
    .from("aw_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("coupon_id", couponId)
    .eq("status", "pending")
    .neq("user_id", userId)
    .gte("created_at", since);
  if (error) fail(error);
  return count ?? 0;
}

// A database function that isn't there yet (its migration hasn't run).
const missingFunction = (e: { code?: string; message?: string }) =>
  e.code === "PGRST202" || /could not find the function|does not exist/i.test(e.message ?? "");

export type CouponClaim = "ok" | "used_up" | "already_used" | "not_found";

// Counts a student's use of a coupon in one database step (migration
// 20270101090000_audit_money_limits). A free plan claims it within its limits
// first: refused when used up or, for a once-per-student coupon, already
// claimed by this student. A paid one is counted after payment, whatever the
// count by then. Before the migration runs, aw_use_coupon counts it (limit only).
export async function claimCouponUse(
  couponId: string,
  userId: string,
  withinLimit: boolean,
): Promise<CouponClaim> {
  const { data, error } = await db.rpc("aw_claim_coupon", {
    p_coupon: couponId,
    p_user: userId,
    p_limit: withinLimit,
  });
  if (!error) return data as CouponClaim;
  if (!missingFunction(error)) fail(error);
  const { data: counted, error: oldError } = await db.rpc("aw_use_coupon", {
    p_coupon: couponId,
    p_limit: withinLimit,
  });
  if (oldError) fail(oldError);
  return counted === true ? "ok" : "used_up";
}

// Gives back a free plan's claim when the plan couldn't be started. Best effort.
export async function unclaimCouponUse(couponId: string, userId: string) {
  const { error } = await db.rpc("aw_unclaim_coupon", { p_coupon: couponId, p_user: userId });
  if (error && !missingFunction(error)) console.error("aw unclaim coupon:", error.message);
}

// After a payment: counts its coupon and gives it an invoice number. Best
// effort, so a payment is never refused over these.
export async function afterPaid(subId: string) {
  try {
    const { data } = await db
      .from("aw_subscriptions")
      .select("coupon_id, user_id")
      .eq("id", subId)
      .maybeSingle();
    const row = data as { coupon_id: string | null; user_id: string | null } | null;
    if (row?.coupon_id && row.user_id) await claimCouponUse(row.coupon_id, row.user_id, false);
    await invoiceNumber(subId, new Date());
  } catch (e) {
    console.error("aw afterPaid", e instanceof Error ? e.message : e);
  }
}

// ---------- Invoice settings ----------

export type InvoiceSettings = {
  legal_name: string;
  gstin: string;
  address: string;
  state: string;
  email: string;
  phone: string;
  sac: string;
  gst_rate: number;
  prefix: string;
};

const BLANK_SETTINGS: InvoiceSettings = {
  legal_name: "",
  gstin: "",
  address: "",
  state: "",
  email: "",
  phone: "",
  sac: "999293",
  gst_rate: 18,
  prefix: "FG",
};

const SETTINGS_COLS = "legal_name, gstin, address, state, email, phone, sac, gst_rate, prefix";

export function settingsComplete(s: InvoiceSettings) {
  return Boolean(s.legal_name.trim() && gstinValid(s.gstin) && s.address.trim() && s.state);
}

// null before the migration runs.
export async function invoiceSettings(): Promise<InvoiceSettings | null> {
  const { data, error } = await db
    .from("aw_invoice_settings")
    .select(SETTINGS_COLS)
    .eq("id", 1)
    .maybeSingle();
  if (error) {
    if (isMissing(error.message)) return null;
    throw new Error(error.message);
  }
  if (!data) return { ...BLANK_SETTINGS };
  const row = data as InvoiceSettings;
  return { ...row, gst_rate: Number(row.gst_rate) };
}

export async function saveInvoiceSettings(input: InvoiceSettings): Promise<InvoiceSettings> {
  const gstin = input.gstin.trim().toUpperCase();
  if (gstin && !gstinValid(gstin)) throw new Error("That GSTIN doesn't look right.");
  if (gstin && input.state && stateCode(input.state) !== gstin.slice(0, 2))
    throw new Error("The GSTIN's first two digits don't match the state.");
  const row = {
    id: 1,
    ...input,
    gstin,
    prefix: input.prefix.trim().toUpperCase(),
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await db
    .from("aw_invoice_settings")
    .upsert(row)
    .select(SETTINGS_COLS)
    .single();
  if (error || !data) fail(error);
  const saved = data as InvoiceSettings;
  return { ...saved, gst_rate: Number(saved.gst_rate) };
}

// ---------- Purchases and invoices ----------

export type Billing = { name?: string; gstin?: string; state?: string };

type InvoiceRow = {
  id: string;
  user_id: string | null;
  plan: { name: string; validity_days: number };
  status: string;
  source: string;
  amount_paise: number;
  list_price_paise: number | null;
  discount_paise: number;
  coupon_code: string | null;
  razorpay_payment_id: string | null;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  invoice_no: string | null;
  billing: Billing;
};

const INVOICE_COLS =
  "id, user_id, plan, status, source, amount_paise, list_price_paise, discount_paise, coupon_code, razorpay_payment_id, starts_at, ends_at, created_at, invoice_no, billing";

export type Purchase = {
  id: string;
  plan_name: string;
  status: string;
  source: string;
  amount_paise: number;
  list_price_paise: number;
  discount_paise: number;
  coupon_code: string | null;
  paid_at: string;
  invoice_no: string | null;
  billing: Billing;
  // A paid purchase has an invoice once the seller's details are set.
  can_invoice: boolean;
};

// When each purchase was paid for (paid_at, from the renewal migration). A
// renewal starts after the plan before it, so its start isn't its payment
// date; before the migration every plan started when it was paid for.
export async function paidTimes(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await db
      .from("aw_subscriptions")
      .select("id, paid_at")
      .in("id", ids.slice(i, i + 150));
    if (error) return out;
    for (const r of (data ?? []) as { id: string; paid_at: string | null }[])
      if (r.paid_at) out.set(r.id, r.paid_at);
  }
  return out;
}

const paidAt = (
  r: { id: string; starts_at: string | null; created_at: string },
  paid: Map<string, string>,
) => paid.get(r.id) ?? r.starts_at ?? r.created_at;
const invoiceable = (r: { source: string; status: string; amount_paise: number }) =>
  r.source === "razorpay" && r.status !== "pending" && r.amount_paise > 0;

export async function myPurchases(
  userId: string,
): Promise<{ ready: boolean; invoices: boolean; purchases: Purchase[] }> {
  const { data, error } = await db
    .from("aw_subscriptions")
    .select(INVOICE_COLS)
    .eq("user_id", userId)
    .neq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    if (isMissing(error.message)) return { ready: false, invoices: false, purchases: [] };
    throw new Error(error.message);
  }
  const rows = (data ?? []) as InvoiceRow[];
  const [settings, paid] = await Promise.all([invoiceSettings(), paidTimes(rows.map((r) => r.id))]);
  const invoices = Boolean(settings && settingsComplete(settings));
  return {
    ready: true,
    invoices,
    purchases: rows.map((r) => ({
      id: r.id,
      plan_name: r.plan.name,
      status:
        r.status === "active" && r.ends_at && Date.parse(r.ends_at) <= Date.now()
          ? "expired"
          : r.status,
      source: r.source,
      amount_paise: r.amount_paise,
      list_price_paise: r.list_price_paise ?? r.amount_paise + r.discount_paise,
      discount_paise: r.discount_paise,
      coupon_code: r.coupon_code,
      paid_at: paidAt(r, paid),
      invoice_no: r.invoice_no,
      billing: r.billing ?? {},
      can_invoice: invoices && invoiceable(r),
    })),
  };
}

export async function saveBilling(userId: string, subId: string, billing: Billing) {
  const gstin = billing.gstin?.trim().toUpperCase() ?? "";
  if (gstin && !gstinValid(gstin)) throw new Error("That GSTIN doesn't look right.");
  const state = billing.state ?? "";
  if (state && !stateCode(state)) throw new Error("Choose your state from the list.");
  if (gstin && state && stateCode(state) !== gstin.slice(0, 2))
    throw new Error("The GSTIN's first two digits don't match the state.");
  const clean: Billing = {
    name: billing.name?.trim().slice(0, 120) ?? "",
    gstin,
    state,
  };
  const { data, error } = await db
    .from("aw_subscriptions")
    .update({ billing: clean })
    .eq("id", subId)
    .eq("user_id", userId)
    .neq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("Purchase not found");
}

async function invoiceNumber(subId: string, at: Date): Promise<string> {
  const settings = await invoiceSettings();
  if (!settings) throw new Error(COUPONS_MIGRATION_NEEDED);
  const { data, error } = await db.rpc("aw_assign_invoice", {
    p_sub: subId,
    p_series: invoiceSeries(settings.prefix || "FG", at),
  });
  if (error) fail(error);
  if (!data) throw new Error("Purchase not found");
  return data as string;
}

// Who bought it, for the invoice: their billing name, else email or Telegram name.
// A deleted account's invoice keeps its billing details but has no name or email.
async function buyerLabel(userId: string | null): Promise<string> {
  if (!userId) return "Deleted account";
  const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
  const meta = (data?.user?.user_metadata ?? {}) as { full_name?: string; name?: string };
  const email = data?.user?.email;
  if (meta.full_name ?? meta.name) return (meta.full_name ?? meta.name) as string;
  if (email && !isPlaceholderEmail(email)) return email;
  const { studentNames } = await import("@/lib/aw-plans.server");
  return (await studentNames([userId])).get(userId) ?? "Student";
}

async function buyerEmail(userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
  const email = data?.user?.email;
  return email && !isPlaceholderEmail(email) ? email : null;
}

// The invoice PDF for a purchase. A student gets only their own; the admin
// (userId null) any paid one.
export async function invoiceFile(
  userId: string | null,
  subId: string,
): Promise<{ filename: string; base64: string }> {
  const settings = await invoiceSettings();
  if (!settings) throw new Error(COUPONS_MIGRATION_NEEDED);
  if (!settingsComplete(settings))
    throw new Error("Invoices aren't available yet. Please try again in a few days.");
  let q = db.from("aw_subscriptions").select(INVOICE_COLS).eq("id", subId);
  if (userId) q = q.eq("user_id", userId);
  const { data, error } = await q.maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("Purchase not found");
  const row = data as InvoiceRow;
  if (!invoiceable(row)) throw new Error("Only paid purchases have an invoice.");
  const paid = await paidTimes([row.id]);
  const number = row.invoice_no ?? (await invoiceNumber(row.id, new Date(paidAt(row, paid))));
  const [name, email] = await Promise.all([buyerLabel(row.user_id), buyerEmail(row.user_id)]);
  const bytes = await invoicePdf(
    settings,
    { ...row, invoice_no: number, paid_at: paidAt(row, paid) },
    name,
    email,
  );
  return {
    filename: `Invoice-${number.replace(/\//g, "-")}.pdf`,
    base64: Buffer.from(bytes).toString("base64"),
  };
}

// The invoice numbers and coupons of sales, for the admin's Sales list; empty
// before the migration.
export async function salesExtras(
  ids: string[],
): Promise<
  Map<string, { invoice_no: string | null; coupon_code: string | null; discount_paise: number }>
> {
  const out = new Map<
    string,
    { invoice_no: string | null; coupon_code: string | null; discount_paise: number }
  >();
  if (!ids.length) return out;
  const { data, error } = await db
    .from("aw_subscriptions")
    .select("id, invoice_no, coupon_code, discount_paise")
    .in("id", ids);
  if (error) return out;
  for (const r of (data ?? []) as {
    id: string;
    invoice_no: string | null;
    coupon_code: string | null;
    discount_paise: number;
  }[])
    out.set(r.id, r);
  return out;
}

// ---------- The PDF ----------

const TEAL = rgb(0.06, 0.46, 0.43);
const GREY = rgb(0.4, 0.4, 0.4);
const LINE = rgb(0.82, 0.82, 0.82);

const istDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

export async function invoicePdf(
  s: InvoiceSettings,
  row: InvoiceRow & { invoice_no: string; paid_at?: string },
  buyer: string,
  email: string | null,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Tax invoice ${row.invoice_no}`);
  pdf.setAuthor(s.legal_name);
  const page = pdf.addPage([595.28, 841.89]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const L = 48;
  const R = 595.28 - 48;
  let y = 790;

  const text = (
    p: PDFPage,
    t: string,
    x: number,
    yy: number,
    o: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb>; right?: boolean } = {},
  ) => {
    const size = o.size ?? 10;
    const f = o.f ?? font;
    const clean = pdfText(t);
    const w = f.widthOfTextAtSize(clean, size);
    p.drawText(clean, { x: o.right ? x - w : x, y: yy, size, font: f, color: o.color });
  };

  // Seller and title.
  text(page, s.legal_name, L, y, { size: 16, f: bold, color: TEAL });
  text(page, "TAX INVOICE", R, y, { size: 16, f: bold, right: true });
  y -= 16;
  const sellerCode = s.gstin.slice(0, 2);
  const sellerLines = [
    ...wrap(pdfText(s.address), font, 9, 260),
    `GSTIN: ${s.gstin}`,
    `State: ${s.state} (${sellerCode})`,
    [s.email, s.phone].filter(Boolean).join("  ·  "),
  ].filter(Boolean);
  const metaLines: [string, string][] = [
    ["Invoice no.", row.invoice_no],
    ["Date", istDate(row.paid_at ?? row.starts_at ?? row.created_at)],
  ];
  let ys = y;
  for (const line of sellerLines) {
    text(page, line, L, ys, { size: 9, color: GREY });
    ys -= 12;
  }
  let ym = y;
  for (const [k, v] of metaLines) {
    text(page, k, R - 150, ym, { size: 9, color: GREY });
    text(page, v, R, ym, { size: 9, f: bold, right: true });
    ym -= 12;
  }
  y = Math.min(ys, ym) - 14;
  page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: 0.8, color: LINE });
  y -= 18;

  // Buyer and place of supply. Without the buyer's state, the supply is in
  // the seller's state.
  const billing = row.billing ?? {};
  const buyerCode = billing.gstin?.slice(0, 2) || (billing.state ? stateCode(billing.state) : null);
  const placeCode = buyerCode ?? sellerCode;
  const placeName =
    (billing.state && stateCode(billing.state) === placeCode ? billing.state : null) ??
    (placeCode === sellerCode ? s.state : placeCode);
  text(page, "Bill to", L, y, { size: 9, color: GREY });
  text(page, "Place of supply", R, y, { size: 9, color: GREY, right: true });
  y -= 13;
  text(page, billing.name || buyer, L, y, { size: 11, f: bold });
  text(page, `${placeName} (${placeCode})`, R, y, { size: 10, f: bold, right: true });
  y -= 13;
  if (email && email !== (billing.name || buyer)) {
    text(page, email, L, y, { size: 9, color: GREY });
    y -= 12;
  }
  if (billing.gstin) {
    text(page, `GSTIN: ${billing.gstin}`, L, y, { size: 9, color: GREY });
    y -= 12;
  }
  y -= 14;

  // The item.
  const sameState = placeCode === sellerCode;
  const split = gstSplit(row.amount_paise, s.gst_rate, sameState);
  const listPrice = row.list_price_paise ?? row.amount_paise + row.discount_paise;
  const listTaxable = Math.round((listPrice * 100) / (100 + s.gst_rate));
  const discountTaxable = listTaxable - split.taxable;
  const cols = { item: L + 6, sac: 330, price: 420, net: R - 6 };
  page.drawRectangle({ x: L, y: y - 6, width: R - L, height: 20, color: rgb(0.93, 0.97, 0.96) });
  text(page, "Description", cols.item, y, { size: 9, f: bold });
  text(page, "SAC", cols.sac, y, { size: 9, f: bold });
  text(page, "Value", cols.price, y, { size: 9, f: bold, right: true });
  text(page, "Taxable value", cols.net, y, { size: 9, f: bold, right: true });
  y -= 22;
  const item = `${row.plan.name}: RAS Mains answer writing, valid for ${row.plan.validity_days} days`;
  const itemLines = wrap(pdfText(item), font, 10, cols.sac - cols.item - 12);
  text(page, s.sac, cols.sac, y, { size: 10 });
  text(page, pdfMoney(listTaxable), cols.price, y, { size: 10, right: true });
  text(page, pdfMoney(split.taxable), cols.net, y, { size: 10, right: true });
  for (const line of itemLines) {
    text(page, line, cols.item, y, { size: 10 });
    y -= 13;
  }
  if (discountTaxable > 0) {
    text(
      page,
      `Less discount${row.coupon_code ? ` (coupon ${row.coupon_code})` : ""}: ${pdfMoney(discountTaxable)}`,
      cols.item,
      y,
      { size: 9, color: GREY },
    );
    y -= 13;
  }
  y -= 6;
  page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: 0.8, color: LINE });
  y -= 18;

  // Totals.
  const half = s.gst_rate / 2;
  const rows: [string, number][] = [["Taxable value", split.taxable]];
  if (sameState) {
    rows.push([`CGST @ ${half}%`, split.cgst], [`SGST @ ${half}%`, split.sgst]);
  } else {
    rows.push([`IGST @ ${s.gst_rate}%`, split.igst]);
  }
  for (const [k, v] of rows) {
    text(page, k, R - 170, y, { size: 10, color: GREY });
    text(page, pdfMoney(v), R, y, { size: 10, right: true });
    y -= 15;
  }
  page.drawLine({
    start: { x: R - 170, y: y + 6 },
    end: { x: R, y: y + 6 },
    thickness: 0.8,
    color: LINE,
  });
  y -= 8;
  text(page, "Total (GST included)", R - 170, y, { size: 11, f: bold });
  text(page, pdfMoney(row.amount_paise), R, y, { size: 11, f: bold, right: true });
  y -= 22;
  text(page, amountInWords(row.amount_paise), L, y, { size: 9, f: bold });
  y -= 24;

  // Payment and notes.
  const notes = [
    row.razorpay_payment_id
      ? `Paid online through Razorpay (payment ${row.razorpay_payment_id}).`
      : "Paid online.",
    "Tax is not payable on reverse charge.",
    row.status === "refunded" ? "This purchase was later refunded." : "",
    "This is a computer-generated invoice and needs no signature.",
  ].filter(Boolean);
  for (const n of notes) {
    text(page, n, L, y, { size: 9, color: GREY });
    y -= 12;
  }
  return pdf.save();
}

// ---------- Admin: coupons ----------

export type CouponInput = Omit<Coupon, "id" | "uses"> & { id?: string };

export async function adminCoupons(): Promise<{ ready: boolean; coupons: Coupon[] }> {
  const { data, error } = await db
    .from("aw_coupons")
    .select(COUPON_COLS)
    .order("created_at", { ascending: false });
  if (error) {
    if (isMissing(error.message)) return { ready: false, coupons: [] };
    throw new Error(error.message);
  }
  return { ready: true, coupons: (data ?? []) as Coupon[] };
}

export async function saveCoupon(input: CouponInput): Promise<Coupon> {
  const code = normalizeCode(input.code);
  if (!code) throw new Error("Use 3 to 24 letters, digits, - or _ for the code.");
  if (input.kind === "percent" && (input.value < 1 || input.value > 100))
    throw new Error("A percent off is from 1 to 100.");
  if (input.starts_at && input.ends_at && Date.parse(input.ends_at) <= Date.parse(input.starts_at))
    throw new Error("The end must be after the start.");
  const { id, ...fields } = input;
  const row = { ...fields, code, note: fields.note.trim(), updated_at: new Date().toISOString() };
  const q = id ? db.from("aw_coupons").update(row).eq("id", id) : db.from("aw_coupons").insert(row);
  const { data, error } = await q.select(COUPON_COLS).single();
  if (error) {
    if (/duplicate key/i.test(error.message)) throw new Error("A coupon with that code exists.");
    fail(error);
  }
  return data as Coupon;
}

// A used coupon stays (its sales point to it); it is switched off instead.
export async function deleteCoupon(id: string): Promise<"deleted" | "switched_off"> {
  const { data, error } = await db.from("aw_coupons").select("uses").eq("id", id).maybeSingle();
  if (error) fail(error);
  const { count } = await db
    .from("aw_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("coupon_id", id);
  if ((data as { uses: number } | null)?.uses || count) {
    const { error: e } = await db.from("aw_coupons").update({ active: false }).eq("id", id);
    if (e) fail(e);
    return "switched_off";
  }
  const { error: e } = await db.from("aw_coupons").delete().eq("id", id);
  if (e) fail(e);
  return "deleted";
}
