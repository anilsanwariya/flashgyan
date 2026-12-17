// Coupon and GST invoice rules for answer writing purchases, shared by the
// website's server code and its tests. No imports, so Deno tests can load it.

export type CouponKind = "percent" | "flat";

export type Coupon = {
  id: string;
  code: string;
  kind: CouponKind;
  // Percent (1-100) or paise off.
  value: number;
  // Plans it works for; empty means all.
  plan_ids: string[];
  max_uses: number | null;
  uses: number;
  once_per_student: boolean;
  starts_at: string | null;
  ends_at: string | null;
  active: boolean;
  note: string;
};

// Razorpay takes at least ₹1.
export const MIN_CHARGE_PAISE = 100;

// "  diwali-50 " → "DIWALI-50"; null when it can't be a code.
export function normalizeCode(input: string): string | null {
  const code = input.trim().toUpperCase();
  return /^[A-Z0-9_-]{3,24}$/.test(code) ? code : null;
}

// Paise off a price. What's left is either nothing (free) or at least ₹1, so a
// coupon never asks Razorpay for less than it takes.
export function couponDiscount(coupon: Pick<Coupon, "kind" | "value">, price: number): number {
  const raw =
    coupon.kind === "percent"
      ? Math.round((price * Math.min(100, Math.max(0, coupon.value))) / 100)
      : Math.max(0, coupon.value);
  const off = Math.min(price, raw);
  const left = price - off;
  if (left > 0 && left < MIN_CHARGE_PAISE) return Math.max(0, price - MIN_CHARGE_PAISE);
  return off;
}

// Why a coupon can't be used for this purchase, or null when it can.
export function couponProblem(
  coupon: Coupon,
  opts: { planId: string; now: Date; usedByStudent: boolean },
): string | null {
  const t = opts.now.getTime();
  if (!coupon.active) return "This coupon isn't active.";
  if (coupon.starts_at && Date.parse(coupon.starts_at) > t) return "This coupon isn't open yet.";
  if (coupon.ends_at && Date.parse(coupon.ends_at) <= t) return "This coupon has expired.";
  if (coupon.plan_ids.length && !coupon.plan_ids.includes(opts.planId))
    return "This coupon doesn't work for this plan.";
  if (coupon.max_uses !== null && coupon.uses >= coupon.max_uses)
    return "This coupon has been used up.";
  if (coupon.once_per_student && opts.usedByStudent) return "You've already used this coupon.";
  return null;
}

export function couponLabel(coupon: Pick<Coupon, "kind" | "value">): string {
  return coupon.kind === "percent"
    ? `${coupon.value}% off`
    : `₹${(coupon.value / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })} off`;
}

// ---------- GST ----------

export type GstSplit = {
  // Price before tax, and the tax in it. taxable + cgst + sgst + igst = total.
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
};

// Prices include GST: the tax is taken out of the total. Within the seller's
// state it is half CGST and half SGST; to another state, all IGST.
export function gstSplit(total: number, ratePercent: number, sameState: boolean): GstSplit {
  const taxable = Math.round((total * 100) / (100 + ratePercent));
  const tax = total - taxable;
  if (!sameState) return { taxable, cgst: 0, sgst: 0, igst: tax, total };
  const cgst = Math.floor(tax / 2);
  return { taxable, cgst, sgst: tax - cgst, igst: 0, total };
}

// Indian financial year (April to March) of a moment, in IST: "2026-27".
export function financialYear(at: Date): string {
  const ist = new Date(at.getTime() + 330 * 60_000);
  const y = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

// "FG/2026-27": invoice numbers run in order within it.
export function invoiceSeries(prefix: string, at: Date): string {
  return `${prefix}/${financialYear(at)}`;
}

export function gstinValid(gstin: string): boolean {
  return /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin);
}

// GST state codes, for place of supply.
export const GST_STATES: [code: string, name: string][] = [
  ["01", "Jammu and Kashmir"],
  ["02", "Himachal Pradesh"],
  ["03", "Punjab"],
  ["04", "Chandigarh"],
  ["05", "Uttarakhand"],
  ["06", "Haryana"],
  ["07", "Delhi"],
  ["08", "Rajasthan"],
  ["09", "Uttar Pradesh"],
  ["10", "Bihar"],
  ["11", "Sikkim"],
  ["12", "Arunachal Pradesh"],
  ["13", "Nagaland"],
  ["14", "Manipur"],
  ["15", "Mizoram"],
  ["16", "Tripura"],
  ["17", "Meghalaya"],
  ["18", "Assam"],
  ["19", "West Bengal"],
  ["20", "Jharkhand"],
  ["21", "Odisha"],
  ["22", "Chhattisgarh"],
  ["23", "Madhya Pradesh"],
  ["24", "Gujarat"],
  ["26", "Dadra and Nagar Haveli and Daman and Diu"],
  ["27", "Maharashtra"],
  ["29", "Karnataka"],
  ["30", "Goa"],
  ["31", "Lakshadweep"],
  ["32", "Kerala"],
  ["33", "Tamil Nadu"],
  ["34", "Puducherry"],
  ["35", "Andaman and Nicobar Islands"],
  ["36", "Telangana"],
  ["37", "Andhra Pradesh"],
  ["38", "Ladakh"],
];

export function stateCode(name: string): string | null {
  return GST_STATES.find(([, n]) => n === name)?.[0] ?? null;
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowHundred(n: number): string {
  if (n < 20) return ONES[n];
  return [TENS[Math.floor(n / 10)], ONES[n % 10]].filter(Boolean).join(" ");
}

function belowThousand(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
}

// Indian numbering: 123456 → "One Lakh Twenty Three Thousand Four Hundred Fifty Six".
function wholeInWords(n: number): string {
  if (n === 0) return "Zero";
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1000);
  const rest = n % 1000;
  return [
    crore ? `${wholeInWords(crore)} Crore` : "",
    lakh ? `${belowHundred(lakh)} Lakh` : "",
    thousand ? `${belowHundred(thousand)} Thousand` : "",
    rest ? belowThousand(rest) : "",
  ]
    .filter(Boolean)
    .join(" ");
}

// 49900 → "Rupees Four Hundred Ninety Nine Only"; paise are added when there are any.
export function amountInWords(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const p = paise % 100;
  return `Rupees ${wholeInWords(rupees)}${p ? ` and ${belowHundred(p)} Paise` : ""} Only`;
}

// "₹1,234.50" written for the PDF's standard fonts, which have no ₹ sign.
export function pdfMoney(paise: number): string {
  return `Rs. ${(paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

// The PDF's standard fonts only draw Latin-1 text: other letters (a Hindi
// name) become "?" rather than failing the whole invoice.
export function pdfText(s: string): string {
  return s
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "?");
}
