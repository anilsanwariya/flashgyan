// The AI pre-check on the checking page: run it on a held copy, and see SAATHI's
// suggested marks, strengths, missing points and what to improve; for a full
// answer sheet, per question.
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, Sparkles } from "lucide-react";
import { streamCopyAi } from "@/lib/aw-ai-client";
import type { DailyPrecheck, Precheck, PrecheckEvent } from "@/lib/aw-precheck.server";
import { isSheet, unknownMarks, type SheetPrecheck } from "@/lib/aw-sheet-check";
import type { CheckCriterion } from "../../supabase/functions/_shared/saathi-check";

// As in saathi-check.ts (imported as types only, so SAATHI's server code stays
// out of the page).
const CRITERIA: [CheckCriterion, string, string][] = [
  ["content", "Content", "विषय-वस्तु"],
  ["structure", "Structure", "संरचना"],
  ["specificity", "Facts & examples", "तथ्य व उदाहरण"],
  ["presentation", "Presentation", "प्रस्तुति"],
];

const STAGE_TEXT = {
  sending: "Sending the copy…",
  reading: "Reading the handwriting…",
  sheet: "Reading every answer on the sheet…",
  checking: "Marking against the question…",
};

type State =
  | { status: "idle" }
  | { status: "running"; stage: keyof typeof STAGE_TEXT }
  | { status: "error"; message: string };

async function runPrecheck(
  copyId: string,
  onStage: (s: keyof typeof STAGE_TEXT) => void,
): Promise<{ precheck: Precheck; saved: boolean }> {
  return streamCopyAi(
    "/api/aw/precheck",
    copyId,
    (ev: PrecheckEvent) => ev.type === "stage" && onStage(ev.stage),
    (ev): ev is Extract<PrecheckEvent, { type: "done" }> => ev.type === "done",
  );
}

export function PrecheckPanel({
  copyId,
  initial,
  canRun,
  sheet = false,
}: {
  copyId: string;
  initial: Precheck | null;
  canRun: boolean;
  // A full answer sheet (a full paper or a test), read question by question.
  sheet?: boolean;
}) {
  const qc = useQueryClient();
  const [precheck, setPrecheck] = useState<Precheck | null>(initial);
  const [state, setState] = useState<State>({ status: "idle" });

  async function run() {
    setState({ status: "running", stage: "sending" });
    try {
      const out = await runPrecheck(copyId, (stage) =>
        setState({ status: "running", stage: sheet && stage === "reading" ? "sheet" : stage }),
      );
      setPrecheck(out.precheck);
      setState({ status: "idle" });
      if (out.saved) await qc.invalidateQueries({ queryKey: ["aw-staff-desk"] });
    } catch (e) {
      setState({ status: "error", message: e instanceof Error ? e.message : "Failed" });
    }
  }

  if (precheck) return <PrecheckResult p={precheck} />;
  if (!canRun) return null;
  return (
    <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-3 text-sm dark:border-violet-900 dark:bg-violet-950/30">
      {state.status === "running" ? (
        <p className="flex items-center gap-2 font-semibold">
          <Loader2 className="h-4 w-4 animate-spin" /> {STAGE_TEXT[state.stage]}
          <span className="font-normal text-muted-foreground">
            {sheet ? "a few minutes for a full sheet" : "about a minute"}
          </span>
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void run()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-violet-700 px-4 font-semibold text-white"
          >
            <Sparkles className="h-4 w-4" /> AI pre-check
          </button>
          <span className="text-xs text-muted-foreground">
            {sheet
              ? "SAATHI reads every answer and suggests marks per question."
              : "SAATHI reads the answer and suggests marks."}{" "}
            The student doesn't see it.
          </span>
          {state.status === "error" && (
            <p className="basis-full text-sm text-destructive">{state.message}</p>
          )}
        </div>
      )}
    </div>
  );
}

export function PrecheckResult({ p, compact = false }: { p: Precheck; compact?: boolean }) {
  return isSheet(p) ? (
    <SheetResult p={p} compact={compact} />
  ) : (
    <DailyResult p={p} compact={compact} />
  );
}

function DailyResult({ p, compact }: { p: DailyPrecheck; compact: boolean }) {
  const r = p.result;
  const hindi = r.language === "Hindi";
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/60 p-3 text-sm dark:border-violet-900 dark:bg-violet-950/30">
      <p className="flex flex-wrap items-center gap-x-2 font-semibold">
        <Sparkles className="h-4 w-4 text-violet-700 dark:text-violet-300" aria-hidden />
        AI suggests {r.awarded}/{r.outOf}
        <span className="text-xs font-normal text-muted-foreground">
          {p.length}
          {r.noMaterial && " · marked without study material"}
        </span>
      </p>
      {r.verdict && <p>{r.verdict}</p>}
      {!compact && (
        <>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {CRITERIA.map(([k, en, hi]) => (
              <li key={k}>
                {hindi ? hi : en}{" "}
                <span className="font-semibold tabular-nums">{r.scores[k]}/10</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="inline-flex items-center gap-1 text-xs font-semibold text-violet-800 dark:text-violet-300"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
            />
            {open ? "Less" : "Strengths, missing points and what to improve"}
          </button>
          {open && (
            <div className="space-y-2">
              {(
                [
                  ["Strengths", r.strengths],
                  ["Missing", r.missing],
                  ["To improve", r.improve],
                ] as const
              ).map(([label, items]) =>
                items.length ? (
                  <div key={label}>
                    <p className="text-xs font-semibold text-muted-foreground">{label}</p>
                    <ul className="list-disc pl-5">
                      {items.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </div>
                ) : null,
              )}
              {p.transcript && (
                <details>
                  <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">
                    What SAATHI read
                  </summary>
                  <p className="mt-1 whitespace-pre-wrap text-xs">{p.transcript}</p>
                </details>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const marks = (n: number | null) => (n === null ? "?" : String(n));

function SheetResult({ p, compact }: { p: SheetPrecheck; compact: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const hindi = p.language === "Hindi";
  const unknown = unknownMarks(p);
  const answered = p.questions.filter((q) => q.attempted).length;
  return (
    <div className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/60 p-3 text-sm dark:border-violet-900 dark:bg-violet-950/30">
      <p className="flex flex-wrap items-center gap-x-2 font-semibold">
        <Sparkles className="h-4 w-4 text-violet-700 dark:text-violet-300" aria-hidden />
        AI suggests {p.awarded}
        {p.out_of !== null && `/${p.out_of}`}
        <span className="text-xs font-normal text-muted-foreground">
          {answered} of {p.questions.length} questions answered
          {p.pages > 0 && ` · ${p.pages} pages`}
          {unknown > 0 && ` · marks not shown for ${unknown}`}
          {!p.with_paper && " · questions read from the sheet"}
        </span>
      </p>
      {p.summary && <p>{p.summary}</p>}
      {!compact && (
        <>
          <ul className="divide-y divide-violet-200/70 rounded-lg bg-white/70 dark:divide-violet-900/60 dark:bg-black/20">
            {p.questions.map((q, i) => {
              const key = `${q.number}-${i}`;
              const more = q.missing.length > 0 || q.question.length > 0;
              return (
                <li key={key} className="px-2 py-1.5">
                  <button
                    type="button"
                    disabled={!more}
                    onClick={() => setOpen((o) => (o === key ? null : key))}
                    aria-expanded={open === key}
                    className="flex w-full items-start gap-2 text-left"
                  >
                    <span className="w-10 shrink-0 font-semibold">
                      Q{q.number.replace(/^q\.?\s*/i, "")}
                    </span>
                    <span className="min-w-0 flex-1">
                      {q.attempted ? (
                        q.comment || q.question
                      ) : (
                        <span className="text-muted-foreground">
                          {hindi ? "उत्तर नहीं लिखा" : "Not answered"}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {q.suggested}/{marks(q.out_of)}
                    </span>
                    {more && (
                      <ChevronDown
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 transition-transform ${open === key ? "rotate-180" : ""}`}
                        aria-hidden
                      />
                    )}
                  </button>
                  {open === key && (
                    <div className="mt-1 space-y-1 pl-12 text-xs">
                      {q.question && <p className="text-muted-foreground">{q.question}</p>}
                      {q.missing.length > 0 && (
                        <>
                          <p className="font-semibold text-muted-foreground">Missing</p>
                          <ul className="list-disc pl-4">
                            {q.missing.map((m) => (
                              <li key={m}>{m}</li>
                            ))}
                          </ul>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {(
            [
              ["Strengths", p.strengths],
              ["To improve", p.improve],
            ] as const
          ).map(([label, items]) =>
            items.length ? (
              <div key={label}>
                <p className="text-xs font-semibold text-muted-foreground">{label}</p>
                <ul className="list-disc pl-5">
                  {items.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
        </>
      )}
    </div>
  );
}
