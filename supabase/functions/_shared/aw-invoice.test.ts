import {
  amountInWords,
  couponDiscount,
  couponProblem,
  financialYear,
  gstinValid,
  gstSplit,
  invoiceSeries,
  normalizeCode,
  pdfMoney,
  pdfText,
  stateCode,
  type Coupon,
} from "../../../src/lib/aw-invoice.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const coupon = (o: Partial<Coupon> = {}): Coupon => ({
  id: "c1",
  code: "DIWALI20",
  kind: "percent",
  value: 20,
  plan_ids: [],
  max_uses: null,
  uses: 0,
  once_per_student: true,
  starts_at: null,
  ends_at: null,
  active: true,
  note: "",
  ...o,
});

const now = new Date("2026-12-17T10:00:00Z");
const ok = { planId: "p1", now, usedByStudent: false };

Deno.test("codes are trimmed, upper case and limited to safe letters", () => {
  equal(normalizeCode("  diwali-20 "), "DIWALI-20");
  equal(normalizeCode("ab"), null);
  equal(normalizeCode("SPACE IN"), null);
  equal(normalizeCode("A".repeat(25)), null);
});

Deno.test("discounts: percent rounds, flat stops at the price", () => {
  equal(couponDiscount({ kind: "percent", value: 20 }, 49900), 9980);
  equal(couponDiscount({ kind: "percent", value: 33 }, 999), 330);
  equal(couponDiscount({ kind: "flat", value: 10000 }, 49900), 10000);
  equal(couponDiscount({ kind: "flat", value: 99900 }, 49900), 49900);
  equal(couponDiscount({ kind: "percent", value: 100 }, 49900), 49900);
});

Deno.test("what's left to pay is nothing or at least ₹1", () => {
  // 49850 off 49900 would leave 50 paise: Razorpay can't take that.
  equal(couponDiscount({ kind: "flat", value: 49850 }, 49900), 49800);
  equal(couponDiscount({ kind: "percent", value: 99 }, 5000), 4900);
  equal(couponDiscount({ kind: "percent", value: 99 }, 10000), 9900);
});

Deno.test("a coupon's rules: active, dates, plans, uses and once per student", () => {
  equal(couponProblem(coupon(), ok), null);
  equal(couponProblem(coupon({ active: false }), ok), "This coupon isn't active.");
  equal(
    couponProblem(coupon({ starts_at: "2026-12-18T00:00:00Z" }), ok),
    "This coupon isn't open yet.",
  );
  equal(couponProblem(coupon({ ends_at: "2026-12-17T10:00:00Z" }), ok), "This coupon has expired.");
  equal(couponProblem(coupon({ plan_ids: ["p2"] }), ok), "This coupon doesn't work for this plan.");
  equal(couponProblem(coupon({ plan_ids: ["p2", "p1"] }), ok), null);
  equal(couponProblem(coupon({ max_uses: 5, uses: 5 }), ok), "This coupon has been used up.");
  equal(couponProblem(coupon({ max_uses: 5, uses: 4 }), ok), null);
  equal(
    couponProblem(coupon(), { ...ok, usedByStudent: true }),
    "You've already used this coupon.",
  );
  equal(couponProblem(coupon({ once_per_student: false }), { ...ok, usedByStudent: true }), null);
});

Deno.test("GST comes out of the price: CGST and SGST in state, IGST outside", () => {
  equal(gstSplit(49900, 18, true), {
    taxable: 42288,
    cgst: 3806,
    sgst: 3806,
    igst: 0,
    total: 49900,
  });
  equal(gstSplit(49900, 18, false), { taxable: 42288, cgst: 0, sgst: 0, igst: 7612, total: 49900 });
  const odd = gstSplit(100, 18, true);
  equal(odd.taxable + odd.cgst + odd.sgst, 100);
  equal(gstSplit(1000, 0, true), { taxable: 1000, cgst: 0, sgst: 0, igst: 0, total: 1000 });
});

Deno.test("financial years run April to March in IST", () => {
  equal(financialYear(new Date("2026-12-17T10:00:00Z")), "2026-27");
  equal(financialYear(new Date("2027-03-31T18:00:00Z")), "2026-27");
  // 31 March 18:30 UTC is midnight, 1 April, in India.
  equal(financialYear(new Date("2027-03-31T18:30:00Z")), "2027-28");
  equal(financialYear(new Date("2099-06-01T00:00:00Z")), "2099-00");
  equal(invoiceSeries("FG", new Date("2026-04-01T00:00:00Z")), "FG/2026-27");
});

Deno.test("GSTINs and state codes", () => {
  equal(gstinValid("08ABCDE1234F1Z5"), true);
  equal(gstinValid("08abcde1234f1z5"), false);
  equal(gstinValid("08ABCDE1234F1X5"), false);
  equal(stateCode("Rajasthan"), "08");
  equal(stateCode("Atlantis"), null);
});

Deno.test("amounts in words use lakhs and crores", () => {
  equal(amountInWords(49900), "Rupees Four Hundred Ninety Nine Only");
  equal(
    amountInWords(12345650),
    "Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six and Fifty Paise Only",
  );
  equal(amountInWords(1_00_00_000_00), "Rupees One Crore Only");
  equal(amountInWords(100), "Rupees One Only");
});

Deno.test("PDF text: money without the ₹ sign, other scripts as ?", () => {
  equal(pdfMoney(49900), "Rs. 499.00");
  equal(pdfMoney(12345650), "Rs. 1,23,456.50");
  equal(pdfText("Anil’s “plan” – राम"), 'Anil\'s "plan" - ???');
});
