// The AI audit on a copy waiting for approval: a second read of the
// evaluator's checking, for the mentor.
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, ShieldCheck } from "lucide-react";
import { streamCopyAi } from "@/lib/aw-ai-client";
import type { Audit } from "@/lib/aw-audit";
import type { AuditEvent } from "@/lib/aw-audit.server";

const MARKS_TEXT: Record<Audit["marks"], string> = {
  low: "Marks look low for the checking",
  fair: "Marks look fair",
  high: "Marks look high for the checking",
  unsure: "Couldn't judge the marks",
};

export function AuditPanel({
  copyId,
  initial,
  canRun,
}: {
  copyId: string;
  initial: Audit | null;
  canRun: boolean;
}) {
  const qc = useQueryClient();
  const [audit, setAudit] = useState<Audit | null>(initial);
  const [state, setState] = useState<"idle" | "running" | { error: string }>("idle");

  async function run() {
    setState("running");
    try {
      const done = await streamCopyAi(
        "/api/aw/audit",
        copyId,
        () => undefined,
        (ev: AuditEvent): ev is Extract<AuditEvent, { type: "done" }> => ev.type === "done",
      );
      setAudit(done.audit);
      setState("idle");
      if (done.saved) await qc.invalidateQueries({ queryKey: ["aw-staff-desk"] });
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : "Failed" });
    }
  }

  if (audit) return <AuditResult a={audit} />;
  if (!canRun) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {state === "running" ? (
        <p className="flex items-center gap-2 font-semibold">
          <Loader2 className="h-4 w-4 animate-spin" /> Reviewing the checking…
          <span className="font-normal text-muted-foreground">about a minute</span>
        </p>
      ) : (
        <>
          <button
            type="button"
            onClick={() => void run()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-violet-300 px-3 font-semibold text-violet-800 dark:border-violet-800 dark:text-violet-300"
          >
            <ShieldCheck className="h-4 w-4" /> AI audit of the checking
          </button>
          {typeof state === "object" && (
            <p className="basis-full text-destructive">{state.error}</p>
          )}
        </>
      )}
    </div>
  );
}

export function AuditResult({ a }: { a: Audit }) {
  const ok = a.finding === "ok";
  return (
    <div
      className={`space-y-1.5 rounded-xl border p-3 text-sm ${
        ok
          ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30"
          : "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30"
      }`}
    >
      <p className="flex flex-wrap items-center gap-x-2 font-semibold">
        {ok ? (
          <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden />
        ) : (
          <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-400" aria-hidden />
        )}
        {ok ? "AI audit: checking looks fine" : "AI audit: look closely"}
        <span className="text-xs font-normal text-muted-foreground">
          thoroughness {a.thoroughness}/10 · comments on {a.pages_marked} of {a.pages} pages ·{" "}
          {MARKS_TEXT[a.marks]}
        </span>
      </p>
      {a.summary && <p>{a.summary}</p>}
      {a.concerns.length > 0 && (
        <ul className="list-disc pl-5">
          {a.concerns.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
