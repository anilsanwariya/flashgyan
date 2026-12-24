import { createFileRoute, Link } from "@tanstack/react-router";
import { redirectIfMoved } from "@/lib/ras-handover";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  FileText,
  PenLine,
  PhoneCall,
  RefreshCw,
  Sparkles,
  UserRound,
} from "lucide-react";
import { getMyAnswerWriting, getPlansOnSale } from "@/lib/aw-plans.functions";
import type { Plan, Subscription } from "@/lib/aw-plans.server";
import { LAPSED_DAYS, RENEW_SOON_DAYS, endsWithin } from "@/lib/aw-renewal";
import { AnswerDesk } from "@/components/aw-student-desk";
import { MyCalls } from "@/components/aw-student-calls";
import { useStudentUser } from "@/hooks/use-student";
import { BuyButton, useCheckout } from "@/components/aw-checkout";
import { TestSeriesSection } from "@/components/aw-student-series";
import { MyPurchases } from "@/components/aw-student-purchases";

export const Route = createFileRoute("/answer-writing")({
  // TASK-025: moved to RAS Bandhu while the hand-over switch is on.
  beforeLoad: ({ location }) => redirectIfMoved(location),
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
  const mine = useQuery({
    queryKey: ["aw-mine"],
    queryFn: () => getMyAnswerWriting(),
    enabled: Boolean(user),
  });
  // The last end of each plan the student has running or queued: buying it
  // again starts then.
  const ownedTill = new Map<string, string>();
  for (const s of [...(mine.data?.active ?? []), ...(mine.data?.upcoming ?? [])]) {
    const cur = ownedTill.get(s.plan_id);
    if (s.ends_at && (!cur || s.ends_at > cur)) ownedTill.set(s.plan_id, s.ends_at);
  }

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

        {user && (
          <MyPlan onSale={plans.data?.plans ?? []} payments={Boolean(plans.data?.payments)} />
        )}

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
                  ownedTill={ownedTill.get(p.id) ?? null}
                />
              ))}
            </div>
          )}
        </section>

        <TestSeriesSection signedIn={Boolean(user)} />

        {user && <MyPurchases />}
      </main>
    </div>
  );
}

function MyPlan({ onSale, payments }: { onSale: Plan[]; payments: boolean }) {
  const mine = useQuery({ queryKey: ["aw-mine"], queryFn: () => getMyAnswerWriting() });
  if (!mine.data?.ready) return null;
  const m = mine.data;
  // Test series show in their own section.
  const isPlan = (s: Subscription) => !m.series_plan_ids.includes(s.plan_id);
  const plans = m.active.filter(isPlan);
  const upcoming = m.upcoming.filter(isPlan);
  const selling = new Set(onSale.map((p) => p.id));
  if (!plans.length) {
    const ended = lapsedPlan(m.history.filter(isPlan), upcoming);
    return ended ? <Lapsed sub={ended} canBuy={payments && selling.has(ended.plan_id)} /> : null;
  }
  return (
    <section
      id="renew"
      className="scroll-mt-4 rounded-3xl border border-teal-200 dark:border-teal-800 bg-white/80 dark:bg-black/30 p-5"
    >
      <h2 className="text-lg font-extrabold">Your plan</h2>
      <ul className="mt-2 space-y-2 text-sm">
        {plans.map((s) => {
          const next = upcoming.find((u) => u.plan_id === s.plan_id);
          const soon = endsWithin(s, RENEW_SOON_DAYS);
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                <b>{s.plan.name}</b>, valid till {dateText(s.ends_at)}
                {next && (
                  <span className="text-teal-700 dark:text-teal-300">
                    {" "}
                    · renewed, next one runs {dateText(next.starts_at)} – {dateText(next.ends_at)}
                  </span>
                )}
              </span>
              {!next && soon && payments && selling.has(s.plan_id) && (
                <RenewButton planId={s.plan_id} />
              )}
            </li>
          );
        })}
        {upcoming
          .filter((u) => !plans.some((s) => s.plan_id === u.plan_id))
          .map((u) => (
            <li key={u.id} className="text-muted-foreground">
              Next: <b>{u.plan.name}</b>, {dateText(u.starts_at)} – {dateText(u.ends_at)}
            </li>
          ))}
      </ul>
      {plans.some((s) => endsWithin(s, RENEW_SOON_DAYS)) && (
        <p className="mt-2 text-xs text-muted-foreground">
          A renewal starts when your current plan ends, so you lose no days. Unused full paper
          checks and calls end with the plan they came with.
        </p>
      )}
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

// The plan that ended most recently, within LAPSED_DAYS, when nothing is
// running or queued.
function lapsedPlan(history: Subscription[], upcoming: Subscription[]): Subscription | null {
  if (upcoming.length) return null;
  const now = Date.now();
  const ended = history
    .filter(
      (s) =>
        (s.status === "expired" || s.status === "active") &&
        s.ends_at &&
        Date.parse(s.ends_at) <= now &&
        Date.parse(s.ends_at) > now - LAPSED_DAYS * 86_400_000,
    )
    .sort((a, b) => Date.parse(b.ends_at!) - Date.parse(a.ends_at!));
  return ended[0] ?? null;
}

function Lapsed({ sub, canBuy }: { sub: Subscription; canBuy: boolean }) {
  return (
    <section
      id="renew"
      className="scroll-mt-4 rounded-3xl border border-amber-300 bg-amber-50/80 p-5 dark:border-amber-800 dark:bg-amber-950/30"
    >
      <h2 className="text-lg font-extrabold">Your plan has ended</h2>
      <p className="mt-1 text-sm">
        <b>{sub.plan.name}</b> ended on {dateText(sub.ends_at)}.{" "}
        {canBuy
          ? "Renew it to keep sending answers; it starts as soon as you pay."
          : "Pick a plan below to keep sending answers."}
      </p>
      {canBuy && (
        <div className="mt-3">
          <RenewButton planId={sub.plan_id} />
        </div>
      )}
    </section>
  );
}

function RenewButton({ planId }: { planId: string }) {
  const { buy, busy } = useCheckout(true);
  return (
    <button
      type="button"
      disabled={Boolean(busy)}
      onClick={() => void buy(planId)}
      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white disabled:opacity-60"
    >
      <RefreshCw className={`h-4 w-4 ${busy === planId ? "animate-spin" : ""}`} />
      {busy === planId ? "Opening…" : "Renew"}
    </button>
  );
}

function PlanCard({
  plan,
  payments,
  signedIn,
  ownedTill,
}: {
  plan: Plan;
  payments: boolean;
  signedIn: boolean;
  ownedTill: string | null;
}) {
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
      {ownedTill && (
        <p className="mt-4 rounded-xl bg-teal-50 px-3 py-2 text-xs dark:bg-teal-950/40">
          You have this plan till {dateText(ownedTill)}. Buying it again adds {plan.validity_days}{" "}
          days from then.
        </p>
      )}
      <BuyButton
        planId={plan.id}
        price={plan.price_paise}
        payments={payments}
        signedIn={signedIn}
      />
    </article>
  );
}
