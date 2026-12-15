// Razorpay signature checks, with Web Crypto so the same code runs on the
// website's server and in the Deno tests. Server use only: the secrets never
// reach the browser.

async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Compares in constant time, so timing reveals nothing about the signature.
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Checkout's handler gets order id, payment id and signature: the signature is
// HMAC-SHA256 of "order_id|payment_id" with the key secret.
export async function checkoutSignatureValid(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string,
): Promise<boolean> {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  return sameText(await hmacHex(keySecret, `${orderId}|${paymentId}`), signature.toLowerCase());
}

// Webhooks: X-Razorpay-Signature is HMAC-SHA256 of the raw body with the
// webhook secret.
export async function webhookSignatureValid(
  rawBody: string,
  signature: string | null,
  webhookSecret: string,
): Promise<boolean> {
  if (!signature || !webhookSecret) return false;
  return sameText(await hmacHex(webhookSecret, rawBody), signature.toLowerCase());
}

// The payment in a payment.captured or order.paid webhook, if it is one.
export function paidPaymentFromWebhook(
  body: unknown,
): { order_id: string; payment_id: string; amount: number } | null {
  const b = body as {
    event?: string;
    payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number } } };
  };
  if (b?.event !== "payment.captured" && b?.event !== "order.paid") return null;
  const p = b.payload?.payment?.entity;
  if (!p?.id || !p.order_id || typeof p.amount !== "number") return null;
  return { order_id: p.order_id, payment_id: p.id, amount: p.amount };
}
