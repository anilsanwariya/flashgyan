// The AI pre-check on the checking page: run it on a held daily answer, and see
// SAATHI's suggested marks, strengths, missing points and what to improve.
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Precheck, PrecheckEvent } from "@/lib/aw-precheck.server";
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
  const { data } = await supabase.auth.getSession();
  const res = await fetch("/api/aw/precheck", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${data.session?.access_token ?? ""}`,
    },
    body: JSON.stringify({ copy_id: copyId }),
  });
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "The AI pre-check isn't available right now.");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const ev = JSON.parse(line) as PrecheckEvent;
      if (ev.type === "stage") onStage(ev.stage);
      else if (ev.type === "done") return { precheck: ev.precheck, saved: ev.saved };
      else if (ev.type === "error") throw new Error(ev.message);
    }
  }
  throw new Error("The pre-check stopped unexpectedly. Try again.");
}

export function PrecheckPanel({
  copyId,
  initial,
  canRun,
}: {
  copyId: string;
  initial: Precheck | null;
  canRun: boolean;
}) {
  const qc = useQueryClient();
  const [precheck, setPrecheck] = useState<Precheck | null>(initial);
  const [state, setState] = useState<State>({ status: "idle" });

  async function run() {
    setState({ status: "running", stage: "sending" });
    try {
      const out = await runPrecheck(copyId, (stage) => setState({ status: "running", stage }));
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
          <span className="font-normal text-muted-foreground">about a minute</span>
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
            SAATHI reads the answer and suggests marks. The student doesn't see it.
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
