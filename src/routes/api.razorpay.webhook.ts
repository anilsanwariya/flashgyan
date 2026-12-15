import { createFileRoute } from "@tanstack/react-router";

// Razorpay's webhook (payment.captured, order.paid): starts the plan bought,
// when the student's browser closed before checkout finished. Checked with
// RAZORPAY_WEBHOOK_SECRET.
export const Route = createFileRoute("/api/razorpay/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleRazorpayWebhook } = await import("@/lib/aw-plans.server");
        return handleRazorpayWebhook(request);
      },
    },
  },
});
