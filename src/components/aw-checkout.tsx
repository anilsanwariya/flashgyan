// Buying a plan or a test series with Razorpay checkout. A test series is
// sold through its hidden plan, so both go through the same order and
// confirmation.
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { confirmPlanPayment, startPlanPurchase } from "@/lib/aw-plans.functions";
import { accountHref, signInWithTelegram, telegramWebApp } from "@/hooks/use-student";

type RazorpayResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (r: { error?: { description?: string } }) => void) => void;
    };
  }
}

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

let checkoutScript: Promise<void> | null = null;
function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  checkoutScript ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      checkoutScript = null;
      reject(new Error("Couldn't load the payment window. Check your connection."));
    };
    document.head.appendChild(s);
  });
  return checkoutScript;
}

// `buy(planId)` signs the student in if needed (in Telegram, straight away),
// opens checkout, and refreshes their plans and series once paid.
export function useCheckout(signedIn: boolean) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const inTelegram = Boolean(telegramWebApp());

  async function buy(planId: string) {
    setBusy(planId);
    try {
      if (!signedIn) {
        if (!inTelegram || !(await signInWithTelegram(true))) {
          window.location.assign(accountHref("/answer-writing"));
          return;
        }
      }
      const [order] = await Promise.all([
        startPlanPurchase({ data: { plan_id: planId } }),
        loadCheckout(),
      ]);
      if (!window.Razorpay) throw new Error("Couldn't load the payment window.");
      const rzp = new window.Razorpay({
        key: order.key_id,
        order_id: order.order_id,
        amount: order.amount,
        currency: order.currency,
        name: "FlashGyan",
        description: order.plan_name,
        prefill: { email: order.email ?? undefined, name: order.name ?? undefined },
        theme: { color: "#0f766e" },
        handler: async (r: RazorpayResponse) => {
          try {
            await confirmPlanPayment({
              data: {
                order_id: r.razorpay_order_id,
                payment_id: r.razorpay_payment_id,
                signature: r.razorpay_signature,
              },
            });
            toast.success(`${order.plan_name} is active. Welcome aboard!`);
          } catch (e) {
            toast.error(errText(e));
          } finally {
            await Promise.all([
              qc.invalidateQueries({ queryKey: ["aw-mine"] }),
              qc.invalidateQueries({ queryKey: ["aw-series-mine"] }),
            ]);
          }
        },
        modal: { ondismiss: () => setBusy(null) },
      });
      rzp.on("payment.failed", (r) =>
        toast.error(r.error?.description ?? "The payment didn't go through. You weren't charged."),
      );
      rzp.open();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(null);
    }
  }

  return { buy, busy };
}
