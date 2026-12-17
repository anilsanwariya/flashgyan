// Buying a plan or a test series with Razorpay checkout. A test series is
// sold through its hidden plan, so both go through the same order and
// confirmation.
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, TicketPercent, X } from "lucide-react";
import { checkPlanCoupon, confirmPlanPayment, startPlanPurchase } from "@/lib/aw-plans.functions";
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

// `buy(planId, coupon?)` signs the student in if needed (in Telegram, straight
// away), opens checkout, and refreshes their plans and series once paid. A
// coupon that makes it free starts the plan with no checkout.
export function useCheckout(signedIn: boolean) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const inTelegram = Boolean(telegramWebApp());

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["aw-mine"] }),
      qc.invalidateQueries({ queryKey: ["aw-series-mine"] }),
      qc.invalidateQueries({ queryKey: ["aw-purchases"] }),
    ]);

  async function buy(planId: string, coupon?: string) {
    setBusy(planId);
    try {
      if (!signedIn) {
        if (!inTelegram || !(await signInWithTelegram(true))) {
          window.location.assign(accountHref("/answer-writing"));
          return;
        }
      }
      const [order] = await Promise.all([
        startPlanPurchase({ data: { plan_id: planId, coupon } }),
        loadCheckout(),
      ]);
      if (order.free) {
        toast.success(`${order.plan_name} is active. Welcome aboard!`);
        await refresh();
        return;
      }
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
            await refresh();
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

const rupees = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);

type Applied = { code: string; discount_paise: number; final_paise: number };

// The buy button of a plan or test series, with a coupon field under it for
// signed-in students. The price shown is checked again when the order starts.
export function BuyButton({
  planId,
  price,
  payments,
  signedIn,
}: {
  planId: string;
  price: number;
  payments: boolean;
  signedIn: boolean;
}) {
  const { buy, busy } = useCheckout(signedIn);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [applied, setApplied] = useState<Applied | null>(null);

  async function apply() {
    setChecking(true);
    try {
      const q = await checkPlanCoupon({ data: { plan_id: planId, code } });
      setApplied(q);
      toast.success(`Coupon ${q.code} applied: ${rupees(q.discount_paise)} off`);
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setChecking(false);
    }
  }

  const final = applied ? applied.final_paise : price;
  return (
    <div className="mt-5 space-y-2">
      {applied && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-teal-50 px-3 py-2 text-sm dark:bg-teal-950/40">
          <span>
            <b>{applied.code}</b>: <s className="text-muted-foreground">{rupees(price)}</s>{" "}
            <b>{applied.final_paise ? rupees(applied.final_paise) : "Free"}</b>
          </span>
          <button
            type="button"
            aria-label="Remove coupon"
            onClick={() => setApplied(null)}
            className="rounded-full p-1 hover:bg-teal-100 dark:hover:bg-teal-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <button
        type="button"
        disabled={Boolean(busy) || !payments}
        onClick={() => void buy(planId, applied?.code)}
        className="h-12 w-full rounded-2xl bg-teal-700 font-bold text-white transition-all active:scale-[0.98] disabled:opacity-60"
      >
        {!payments
          ? "Payments open soon"
          : busy === planId
            ? "Opening…"
            : final === 0
              ? "Get it free"
              : `Buy for ${rupees(final)}`}
      </button>
      {payments && signedIn && !applied && (
        <div>
          {open ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.trim()) void apply();
              }}
            >
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Coupon code"
                aria-label="Coupon code"
                maxLength={24}
                className="h-10 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-sm uppercase"
              />
              <button
                type="submit"
                disabled={checking || !code.trim()}
                className="h-10 rounded-xl border border-teal-700 px-4 text-sm font-semibold text-teal-800 disabled:opacity-60 dark:text-teal-300"
              >
                {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : "Apply"}
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 dark:text-teal-300"
            >
              <TicketPercent className="h-4 w-4" /> Have a coupon?
            </button>
          )}
        </div>
      )}
    </div>
  );
}
