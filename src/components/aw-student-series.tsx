// RAS Mains test series on the answer writing page: the student's series with
// each test's paper, sending the answer sheet before the deadline, and results
// (marks, rank, model answer, discussion); and series on sale to buy.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Award,
  CalendarClock,
  CheckCircle2,
  Download,
  FileText,
  PlayCircle,
  Send,
} from "lucide-react";
import { getMySeries, getSeriesOnSale } from "@/lib/aw-series.functions";
import type { MySeries, MyTest, SeriesOnSale } from "@/lib/aw-series.server";
import { getMyCopyUrl } from "@/lib/aw-copies.functions";
import { COPY_STATUS_TEXT } from "@/lib/aw-copies";
import { istText } from "@/lib/aw-series";
import { useCheckout } from "@/components/aw-checkout";
import { Uploader } from "@/components/aw-student-desk";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const rupees = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);
const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export function TestSeriesSection({ signedIn }: { signedIn: boolean }) {
  const sale = useQuery({ queryKey: ["aw-series-sale"], queryFn: () => getSeriesOnSale() });
  const mine = useQuery({
    queryKey: ["aw-series-mine"],
    queryFn: () => getMySeries(),
    enabled: signedIn,
  });
  const owned = mine.data?.series ?? [];
  const ownedIds = new Set(owned.map((s) => s.id));
  const forSale = (sale.data?.series ?? []).filter((s) => !ownedIds.has(s.id));
  if (!owned.length && !forSale.length) return null;

  return (
    <>
      {owned.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-extrabold">Your test series</h2>
          {owned.map((s) => (
            <OwnedSeries key={s.id} series={s} />
          ))}
        </section>
      )}
      {forSale.length > 0 && (
        <section>
          <h2 className="text-xl font-extrabold">Test series</h2>
          <p className="text-sm text-muted-foreground">
            Full RAS Mains papers on set dates, checked by our evaluators, with your rank, model
            answers and a discussion. Prices include GST.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {forSale.map((s) => (
              <SeriesCard
                key={s.id}
                series={s}
                payments={Boolean(sale.data?.payments)}
                signedIn={signedIn}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function SeriesCard({
  series,
  payments,
  signedIn,
}: {
  series: SeriesOnSale;
  payments: boolean;
  signedIn: boolean;
}) {
  const { buy, busy } = useCheckout(signedIn);
  const first = series.tests[0];
  const last = series.tests[series.tests.length - 1];
  return (
    <article className="flex flex-col rounded-3xl border border-border/50 bg-white/80 dark:bg-black/30 p-5 shadow-sm">
      <h3 className="text-lg font-extrabold">{series.name}</h3>
      {series.description && (
        <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
          {series.description}
        </p>
      )}
      <div className="mt-3 text-3xl font-extrabold">{rupees(series.price_paise)}</div>
      <p className="mt-1 text-sm text-muted-foreground">
        {series.tests.length} test{series.tests.length === 1 ? "" : "s"}
        {first && last ? `, ${dateText(first.opens_at)} to ${dateText(last.due_at)}` : ""}. Access
        for {series.validity_days} days.
      </p>
      {series.tests.length > 0 && (
        <ul className="mt-3 flex-1 space-y-1.5 text-sm">
          {series.tests.map((t, i) => (
            <li key={i} className="flex gap-2">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <span>
                <b>{t.title}</b>
                <span className="text-muted-foreground"> · opens {istText(t.opens_at)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        disabled={Boolean(busy) || !payments}
        onClick={() => void buy(series.plan_id)}
        className="mt-5 h-12 rounded-2xl bg-teal-700 font-bold text-white transition-all active:scale-[0.98] disabled:opacity-60"
      >
        {!payments
          ? "Payments open soon"
          : busy === series.plan_id
            ? "Opening…"
            : `Buy for ${rupees(series.price_paise)}`}
      </button>
    </article>
  );
}

function OwnedSeries({ series }: { series: MySeries }) {
  return (
    <div className="rounded-3xl border border-teal-200 bg-white/80 p-5 dark:border-teal-800 dark:bg-black/30">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-extrabold">{series.name}</h3>
        {series.ends_at && (
          <span className="text-xs text-muted-foreground">
            Access till {dateText(series.ends_at)}
          </span>
        )}
      </div>
      {series.tests.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">The tests' dates will be up here soon.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {series.tests.map((t) => (
            <TestRow key={t.id} t={t} />
          ))}
        </ul>
      )}
    </div>
  );
}

async function openCopy(id: string, which: "answer" | "checked") {
  try {
    const { url } = await getMyCopyUrl({ data: { copy_id: id, which } });
    window.open(url, "_blank", "noopener");
  } catch (e) {
    toast.error(errText(e));
  }
}

function TestRow({ t }: { t: MyTest }) {
  const [sending, setSending] = useState(false);
  const link =
    "inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold";
  const badge =
    t.phase === "upcoming"
      ? { text: `Opens ${istText(t.opens_at)}`, cls: "bg-muted text-muted-foreground" }
      : t.phase === "open"
        ? {
            text: `Due ${istText(t.due_at)}`,
            cls: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200",
          }
        : { text: `Closed ${istText(t.due_at)}`, cls: "bg-muted text-muted-foreground" };

  return (
    <li className="rounded-2xl border border-border/60 bg-white/70 p-4 dark:bg-black/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-bold">{t.title}</h4>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}>
          {badge.text}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {t.max_marks} marks · paper opens {istText(t.opens_at)} · due {istText(t.due_at)}
      </p>
      {t.instructions && t.phase !== "upcoming" && (
        <p className="mt-2 whitespace-pre-wrap text-sm">{t.instructions}</p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {t.paper_url && (
          <a href={t.paper_url} target="_blank" rel="noopener" className={link}>
            <FileText className="h-4 w-4" /> Question paper
          </a>
        )}
        {t.phase === "open" && !t.copy && !sending && (
          <button
            type="button"
            onClick={() => setSending(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white"
          >
            <Send className="h-4 w-4" /> Send answer sheet
          </button>
        )}
        {t.copy && (
          <button
            type="button"
            onClick={() => void openCopy(t.copy!.id, "answer")}
            className={link}
          >
            <Download className="h-4 w-4" /> My answer sheet
          </button>
        )}
        {t.copy?.status === "checked" && (
          <button
            type="button"
            onClick={() => void openCopy(t.copy!.id, "checked")}
            className={link}
          >
            <CheckCircle2 className="h-4 w-4" /> Checked copy
          </button>
        )}
        {t.model_answer_url && (
          <a href={t.model_answer_url} target="_blank" rel="noopener" className={link}>
            <FileText className="h-4 w-4" /> Model answers
          </a>
        )}
        {t.discussion_url && (
          <a href={t.discussion_url} target="_blank" rel="noopener" className={link}>
            <PlayCircle className="h-4 w-4" /> Discussion
          </a>
        )}
      </div>

      {sending && t.phase === "open" && (
        <Uploader target={{ kind: "test", test_id: t.id }} onDone={() => setSending(false)} />
      )}

      {t.copy ? (
        t.copy.status === "checked" && t.copy.marks !== null ? (
          <Results t={t} />
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            <span className="font-mono text-xs font-bold text-foreground">{t.copy.code}</span> ·{" "}
            {COPY_STATUS_TEXT[t.copy.status]}
          </p>
        )
      ) : (
        t.phase === "closed" && (
          <p className="mt-3 text-sm text-muted-foreground">You didn't send an answer sheet.</p>
        )
      )}
    </li>
  );
}

function Results({ t }: { t: MyTest }) {
  const c = t.copy!;
  const s = t.standing;
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-teal-50 p-3 dark:bg-teal-950/40">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <span className="text-lg font-extrabold tabular-nums">
          {c.marks}/{c.max_marks ?? t.max_marks}
        </span>
        {s ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
            <Award className="h-4 w-4 text-teal-700" />
            Rank {s.rank} of {s.of}
            {s.ahead_of !== null && ` · ahead of ${s.ahead_of}%`}
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">
            {t.results_out ? "" : `Your rank shows after ${istText(t.due_at)}.`}
          </span>
        )}
      </div>
      {s && s.still_checking > 0 && (
        <p className="text-xs text-muted-foreground">
          {s.still_checking} more answer sheet{s.still_checking === 1 ? " is" : "s are"} still being
          checked, so your rank can change.
        </p>
      )}
      {c.feedback && <p className="whitespace-pre-wrap text-sm">{c.feedback}</p>}
    </div>
  );
}
