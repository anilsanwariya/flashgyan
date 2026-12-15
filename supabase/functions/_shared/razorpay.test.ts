import {
  checkoutSignatureValid,
  paidPaymentFromWebhook,
  webhookSignatureValid,
} from "../../../src/lib/razorpay.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// HMAC-SHA256("order_1|pay_1", "secret"), worked out independently with openssl.
const SIG = "52115a0d3400de9e86aade1f1b6eba9e8974604f4e267a9e9a16633a4c8dd2cb";

Deno.test("checkout signature: right one passes, anything else fails", async () => {
  equal(await checkoutSignatureValid("order_1", "pay_1", SIG, "secret"), true);
  equal(await checkoutSignatureValid("order_1", "pay_2", SIG, "secret"), false);
  equal(await checkoutSignatureValid("order_1", "pay_1", SIG, "other"), false);
  equal(await checkoutSignatureValid("order_1", "pay_1", "", "secret"), false);
  equal(await checkoutSignatureValid("order_1", "pay_1", SIG, ""), false);
});

Deno.test("webhook signature covers the raw body", async () => {
  const body = '{"event":"payment.captured"}';
  const sig = "4673dd707ef4c41b987cb7fefe1583142dc702388c93145b7814b9ad3d3c183e";
  equal(await webhookSignatureValid(body, sig, "whsec"), true);
  equal(await webhookSignatureValid(body + " ", sig, "whsec"), false);
  equal(await webhookSignatureValid(body, null, "whsec"), false);
});

Deno.test("reads the payment from paid events only", () => {
  const payload = { payment: { entity: { id: "pay_1", order_id: "order_1", amount: 49900 } } };
  equal(paidPaymentFromWebhook({ event: "payment.captured", payload }), {
    order_id: "order_1",
    payment_id: "pay_1",
    amount: 49900,
  });
  equal(paidPaymentFromWebhook({ event: "payment.failed", payload }), null);
  equal(paidPaymentFromWebhook({ event: "order.paid", payload: {} }), null);
});
