// The student's mentorship calls: ask for one, see when it is, join it, and
// read the mentor's notes afterwards.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, PhoneCall, Video } from "lucide-react";
import { cancelMyCall, getMyCalls, requestCall } from "@/lib/aw-calls.functions";
import type { CallView } from "@/lib/aw-calls.server";
import { CALL_STATUS_TEXT, isOpenCall } from "@/lib/aw-calls";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const timeText = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

export function MyCalls() {
  const calls = useQuery({ queryKey: ["aw-calls"], queryFn: () => getMyCalls() });
  const [asking, setAsking] = useState(false);
  const d = calls.data;
  if (calls.isLoading || !d) return null;
  if (!d.ready) {
    return d.credits > 0 ? (
      <section>
        <h3 className="font-extrabold">Mentorship calls</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Booking calls opens soon. Your {d.credits} call{d.credits === 1 ? "" : "s"} will be
          waiting.
        </p>
      </section>
    ) : null;
  }
  if (!d.credits && !d.calls.length) return null;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-extrabold">Mentorship calls</h3>
        {d.credits > 0 && !asking && (
          <button
            type="button"
            onClick={() => setAsking(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white"
          >
            <PhoneCall className="h-4 w-4" /> Ask for a call
          </button>
        )}
      </div>
      {asking && <AskForm onDone={() => setAsking(false)} />}
      {d.calls.length > 0 && (
        <ul className="space-y-2">
          {d.calls.map((c) => (
            <CallItem key={c.id} c={c} />
          ))}
        </ul>
      )}
    </section>
  );
}

function AskForm({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [topic, setTopic] = useState("");
  const [preferred, setPreferred] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    try {
      await requestCall({ data: { topic, preferred, phone } });
      toast.success("Asked. A mentor will set a time and you'll see it here.");
      await qc.invalidateQueries({ queryKey: ["aw-calls"] });
      await qc.invalidateQueries({ queryKey: ["aw-mine"] });
      onDone();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-dashed border-teal-300 p-3">
      <label className="block text-sm">
        <span className="text-xs text-muted-foreground">What would you like to talk about?</span>
        <textarea
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          rows={3}
          maxLength={1000}
          className="mt-1 w-full rounded-xl border border-border bg-background p-3 text-sm"
          placeholder="For example: my answers run out of time; how to plan Paper 3 revision."
        />
      </label>
      <label className="block text-sm">
        <span className="text-xs text-muted-foreground">Times that suit you</span>
        <input
          value={preferred}
          onChange={(e) => setPreferred(e.target.value)}
          maxLength={300}
          className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
          placeholder="Weekday evenings after 7 pm, or Sunday morning"
        />
      </label>
      <label className="block text-sm">
        <span className="text-xs text-muted-foreground">Mobile number (if the mentor calls)</span>
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          inputMode="tel"
          autoComplete="tel"
          className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
          placeholder="98290 12345"
        />
      </label>
      <p className="text-xs text-muted-foreground">
        This uses one call from your plan. You get it back if you cancel before a time is set, or if
        the mentor cancels.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || topic.trim().length < 5 || phone.trim().length < 10}
          onClick={() => void send()}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Ask for the call
        </button>
        <button type="button" onClick={onDone} className="h-10 px-3 text-sm">
          Cancel
        </button>
      </div>
    </div>
  );
}

function CallItem({ c }: { c: CallView }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  async function cancel() {
    if (!window.confirm("Cancel this call? It goes back on your plan.")) return;
    setBusy(true);
    try {
      await cancelMyCall({ data: { call_id: c.id } });
      await qc.invalidateQueries({ queryKey: ["aw-calls"] });
      await qc.invalidateQueries({ queryKey: ["aw-mine"] });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li
      className={`rounded-2xl border p-3 text-sm space-y-1.5 ${
        isOpenCall(c.status)
          ? "border-teal-300 bg-teal-50/60 dark:bg-teal-950/30"
          : "border-border/60 bg-white/60 dark:bg-black/20"
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold">
          {c.status === "scheduled" && c.scheduled_at
            ? timeText(c.scheduled_at)
            : CALL_STATUS_TEXT[c.status]}
        </span>
        {c.mentor && <span className="text-xs text-muted-foreground">with {c.mentor}</span>}
      </div>
      <p className="text-muted-foreground line-clamp-2">{c.topic}</p>
      {c.status === "scheduled" &&
        (c.mode === "video" && c.link ? (
          <a
            href={c.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 font-semibold text-white"
          >
            <Video className="h-4 w-4" /> Join the call
          </a>
        ) : (
          <p className="flex items-center gap-1.5 font-semibold">
            <PhoneCall className="h-4 w-4" /> Your mentor will phone you on {c.phone}
          </p>
        ))}
      {c.status === "requested" && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void cancel()}
          className="text-xs font-semibold text-muted-foreground underline"
        >
          Cancel
        </button>
      )}
      {c.status === "cancelled" && c.cancel_reason && (
        <p className="text-xs text-muted-foreground">{c.cancel_reason}</p>
      )}
      {c.notes && (
        <p className="whitespace-pre-wrap rounded-xl bg-white/80 p-2 dark:bg-black/30">
          <span className="font-semibold">Mentor's notes: </span>
          {c.notes}
        </p>
      )}
    </li>
  );
}
