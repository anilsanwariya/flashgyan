// A student's re-evaluation request on a checked copy: the button and form
// while they can still ask, then the request's state and the mentor's reply.
// Used under daily answers and full sheets ("Your copies") and test sheets.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, RotateCcw } from "lucide-react";
import { askReeval, getMyReevals } from "@/lib/aw-reeval.functions";
import {
  REEVAL_REASON_MAX,
  REEVAL_REASON_MIN,
  reasonProblem,
  reevalOutcome,
} from "@/lib/aw-reeval";

const REEVAL_KEY = ["aw-reevals"];

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function ReevalBox({ copyId, code }: { copyId: string; code: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: REEVAL_KEY, queryFn: () => getMyReevals(), staleTime: 60_000 });
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  if (!q.data?.ready) return null;
  const req = q.data.requests[copyId];
  const until = q.data.open_until[copyId];

  async function send() {
    const bad = reasonProblem(reason);
    if (bad) {
      toast.error(bad);
      return;
    }
    setBusy(true);
    try {
      await askReeval({ data: { copy_id: copyId, reason } });
      toast.success(`Asked. A mentor will look at ${code} again.`);
      setOpen(false);
      await qc.invalidateQueries({ queryKey: REEVAL_KEY });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  if (req) {
    return (
      <div className="basis-full rounded-xl border border-border/60 p-2 text-sm">
        <div className="flex items-center gap-1.5 font-semibold">
          <RotateCcw className="h-3.5 w-3.5 text-teal-700" />
          {req.status === "open"
            ? `Re-evaluation asked on ${dateText(req.created_at)}: a mentor will look again`
            : `Re-evaluated: ${reevalOutcome(req)}`}
        </div>
        {req.status === "done" && req.reply && (
          <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{req.reply}</p>
        )}
      </div>
    );
  }
  if (!until) return null;
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700"
      >
        <RotateCcw className="h-3.5 w-3.5" /> Ask for re-evaluation
      </button>
    );
  }
  return (
    <form
      className="basis-full space-y-2 rounded-xl bg-muted/40 p-2"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <p className="text-xs text-muted-foreground">
        Another mentor looks at {code} again and keeps or changes the marks, with a reply. Once per
        copy, until {dateText(until)}.
      </p>
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={3}
        maxLength={REEVAL_REASON_MAX}
        aria-label="Why should it be checked again?"
        placeholder={`Which answer or part, and why you think it deserves more (at least ${REEVAL_REASON_MIN} characters)`}
        className="w-full rounded-xl border border-border bg-background p-2 text-sm"
      />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Send request
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="h-9 rounded-xl px-3 text-sm"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
