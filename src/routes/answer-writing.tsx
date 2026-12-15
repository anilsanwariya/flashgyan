import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  FileText,
  PenLine,
  PhoneCall,
  Sparkles,
  UserRound,
} from "lucide-react";
import {
  confirmPlanPayment,
  getMyAnswerWriting,
  getPlansOnSale,
  startPlanPurchase,
} from "@/lib/aw-plans.functions";
import type { Plan } from "@/lib/aw-plans.server";
import { AnswerDesk } from "@/components/aw-student-desk";
import { MyCalls } from "@/components/aw-student-calls";
import {
  accountHref,
  signInWithTelegram,
  telegramWebApp,
  useStudentUser,
} from "@/hooks/use-student";

export const Route = createFileRoute("/answer-writing")({
  head: () => ({
    meta: [
      { title: "RAS Mains Answer Writing — FlashGyan" },
      {
        name: "description",
        content:
          "Daily RAS Mains answer writing and full paper checks by mentors, with marks, feedback and checked copies to download.",
      },
    ],
  }),
  component: AnswerWritingPage,
});

const rupees = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);

const dateText = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

function planParts(p: Plan): string[] {
  const parts: string[] = [];
  if (p.daily_answers) {
    parts.push(
      `${p.daily_answers} answer${p.daily_answers > 1 ? "s" : ""} a day checked (unused ones expire each day)`,
    );
  }
  if (p.paper_credits) {
    parts.push(
      `${p.paper_credits} full answer sheet${p.paper_credits > 1 ? "s" : ""} checked, from any test series`,
    );
  }
  if (p.call_credits)
    parts.push(`${p.call_credits} mentorship call${p.call_credits > 1 ? "s" : ""}`);
  if (p.ai_precheck) parts.push("AI pre-check before your mentor reads it");
  parts.push("Marks, feedback and a checked copy to download as PDF");
  parts.push(`Valid for ${p.validity_days} days`);
  return parts;
}

function AnswerWritingPage() {
  const plans = useQuery({ queryKey: ["aw-plans"], queryFn: () => getPlansOnSale() });
  const { user } = useStudentUser();

  return (
    <div className="min-h-dvh bg-gradient-to-br from-teal-50 via-background to-emerald-50/40 dark:from-teal-950/30 dark:via-background dark:to-background">
      <header className="mx-auto max-w-5xl px-4 pt-5 flex items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground/70 hover:text-foreground rounded-full h-10 px-4 bg-white/60 dark:bg-black/40 border border-border/40"
        >
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
        <Link
          to="/account"
          className="inline-flex items-center gap-1.5 text-sm font-semibold rounded-full h-10 px-4 bg-white/60 dark:bg-black/40 border border-border/40"
        >
          <UserRound className="h-4 w-4" /> {user ? "Account" : "Sign in"}
        </Link>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 space-y-10">
        <section className="text-center max-w-2xl mx-auto">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-100 dark:bg-teal-900/50">
            <PenLine className="h-6 w-6 text-teal-700 dark:text-teal-300" />
          </span>
          <h1 className="mt-4 text-3xl md:text-4xl font-extrabold tracking-tight">
            RAS Mains Answer Writing
          </h1>
          <p className="mt-3 text-muted-foreground">
            Write answers every day, or send full answer sheets from any test series. Experienced
            evaluators check them, mentors review the checking, and you get marks, feedback and your
            checked copy.
          </p>
        </section>

        <section className="grid gap-3 sm:grid-cols-3">
          {[
            {
              icon: <CalendarDays className="h-5 w-5 text-teal-700" />,
              title: "Daily questions",
              text: "New Mains questions every day. Write by hand, upload photos or a PDF.",
            },
            {
              icon: <CheckCircle2 className="h-5 w-5 text-teal-700" />,
              title: "Checked by people",
              text: "Each copy is marked by an evaluator and approved by a mentor, with notes on the page.",
            },
            {
              icon: <FileText className="h-5 w-5 text-teal-700" />,
              title: "Your progress",
              text: "Marks, feedback and checked copies in one place, on the website and in Telegram.",
            },
          ].map((s) => (
            <div
              key={s.title}
              className="rounded-2xl border border-border/50 bg-white/70 dark:bg-black/30 p-4"
            >
              {s.icon}
              <h2 className="mt-2 font-bold">{s.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
            </div>
          ))}
        </section>

        {user && <MyPlan />}

        <section>
          <h2 className="text-xl font-extrabold">Plans</h2>
          <p className="text-sm text-muted-foreground">Prices include GST.</p>
          {plans.isLoading ? (
            <div className="mt-6 h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          ) : plans.error ? (
            <p className="mt-4 text-sm text-destructive">{errText(plans.error)}</p>
          ) : !plans.data?.ready || plans.data.plans.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-border p-6 text-center text-muted-foreground">
              Plans open soon. Check back in a few days.
            </p>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {plans.data.plans.map((p) => (
                <PlanCard
                  key={p.id}
                  plan={p}
                  payments={plans.data.payments}
                  signedIn={Boolean(user)}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function MyPlan() {
  const mine = useQuery({ queryKey: ["aw-mine"], queryFn: () => getMyAnswerWriting() });
  if (!mine.data?.ready || mine.data.active.length === 0) return null;
  const m = mine.data;
  return (
    <section className="rounded-3xl border border-teal-200 dark:border-teal-800 bg-white/80 dark:bg-black/30 p-5">
      <h2 className="text-lg font-extrabold">Your plan</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {m.active.map((s) => (
          <li key={s.id}>
            <b>{s.plan.name}</b>, valid till {dateText(s.ends_at)}
          </li>
        ))}
      </ul>
      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        {[
          ["Answers a day", m.daily_answers],
          ["Full papers left", m.paper_credits],
          ["Calls left", m.call_credits],
        ].map(([label, n]) => (
          <div key={label} className="rounded-2xl bg-teal-50 dark:bg-teal-950/40 p-3">
            <div className="text-2xl font-extrabold">{n}</div>
            <div className="text-xs text-muted-foreground">{label}</div>
          </div>
        ))}
      </div>
      <div className="mt-6">
        <AnswerDesk />
      </div>
      <div className="mt-8">
        <MyCalls />
      </div>
    </section>
  );
}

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

function PlanCard({
  plan,
  payments,
  signedIn,
}: {
  plan: Plan;
  payments: boolean;
  signedIn: boolean;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const inTelegram = Boolean(telegramWebApp());

  async function buy() {
    setBusy(true);
    try {
      if (!signedIn) {
        // Telegram users get an account straight away; elsewhere, sign in first.
        if (!inTelegram || !(await signInWithTelegram(true))) {
          window.location.assign(accountHref("/answer-writing"));
          return;
        }
      }
      const [order] = await Promise.all([
        startPlanPurchase({ data: { plan_id: plan.id } }),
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
            await qc.invalidateQueries({ queryKey: ["aw-mine"] });
          }
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.on("payment.failed", (r) =>
        toast.error(r.error?.description ?? "The payment didn't go through. You weren't charged."),
      );
      rzp.open();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="flex flex-col rounded-3xl border border-border/50 bg-white/80 dark:bg-black/30 p-5 shadow-sm">
      <h3 className="text-lg font-extrabold">{plan.name}</h3>
      {plan.description && <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>}
      <div className="mt-3 text-3xl font-extrabold">{rupees(plan.price_paise)}</div>
      <ul className="mt-4 flex-1 space-y-2 text-sm">
        {planParts(plan).map((t) => (
          <li key={t} className="flex gap-2">
            {/call/.test(t) ? (
              <PhoneCall className="h-4 w-4 shrink-0 text-teal-700 mt-0.5" />
            ) : /AI/.test(t) ? (
              <Sparkles className="h-4 w-4 shrink-0 text-teal-700 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-700 mt-0.5" />
            )}
            <span>{t}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={busy || !payments}
        onClick={() => void buy()}
        className="mt-5 h-12 rounded-2xl bg-teal-700 text-white font-bold disabled:opacity-60 active:scale-[0.98] transition-all"
      >
        {!payments
          ? "Payments open soon"
          : busy
            ? "Opening…"
            : `Buy for ${rupees(plan.price_paise)}`}
      </button>
    </article>
  );
}
