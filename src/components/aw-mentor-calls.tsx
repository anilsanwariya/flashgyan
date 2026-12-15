// Mentors' calls on the checking page: requests to pick up, their scheduled
// calls (move, cancel, mark done or missed), and recent ones.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, CheckCircle2, Loader2, PhoneCall, Video, XCircle } from "lucide-react";
import {
  finishCall,
  getMentorCalls,
  mentorCancelCall,
  scheduleCall,
} from "@/lib/aw-calls.functions";
import type { CallView } from "@/lib/aw-calls.server";
import { CALL_STATUS_TEXT } from "@/lib/aw-calls";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const timeText = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";
const KEY = ["aw-mentor-calls"];

export function MentorCallsTab() {
  const calls = useQuery({ queryKey: KEY, queryFn: () => getMentorCalls() });
  if (calls.isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;
  if (calls.error) return <p className="text-sm text-destructive">{errText(calls.error)}</p>;
  const d = calls.data!;
  if (!d.ready) {
    return (
      <p className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm dark:bg-amber-950/30">
        Mentorship calls aren't switched on yet. The admin runs the calls migration first.
      </p>
    );
  }
  return (
    <div className="space-y-6">
      <section>
        <h3 className="font-bold">Your scheduled calls</h3>
        {d.mine.length ? (
          <ul className="mt-2 space-y-3">
            {d.mine.map((c) => (
              <ScheduledCall key={c.id} c={c} />
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">None.</p>
        )}
      </section>
      <section>
        <h3 className="font-bold">Asked for</h3>
        {d.requested.length ? (
          <ul className="mt-2 space-y-3">
            {d.requested.map((c) => (
              <RequestedCall key={c.id} c={c} />
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">No calls waiting for a time.</p>
        )}
      </section>
      {d.recent.length > 0 && (
        <section>
          <h3 className="font-bold">Recent</h3>
          <ul className="mt-2 divide-y divide-border/60 rounded-2xl border border-border/60 bg-white/60 text-sm dark:bg-black/20">
            {d.recent.map((c) => (
              <li key={c.id} className="flex flex-wrap gap-x-3 p-3">
                <span className="font-semibold">{c.student}</span>
                <span className="text-muted-foreground">{timeText(c.scheduled_at)}</span>
                <span>{CALL_STATUS_TEXT[c.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function CallHead({ c }: { c: CallView }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="font-semibold">{c.student}</span>
        <span className="text-muted-foreground">{c.phone}</span>
        <span className="text-xs text-muted-foreground">asked {timeText(c.created_at)}</span>
      </div>
      <p className="whitespace-pre-wrap text-sm">{c.topic}</p>
      {c.preferred && <p className="text-xs text-muted-foreground">Suits them: {c.preferred}</p>}
    </>
  );
}

function useRun() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState("");
  async function run(label: string, fn: () => Promise<unknown>, done: string) {
    setBusy(label);
    try {
      await fn();
      toast.success(done);
      await qc.invalidateQueries({ queryKey: KEY });
      return true;
    } catch (e) {
      toast.error(errText(e));
      return false;
    } finally {
      setBusy("");
    }
  }
  return { busy, run };
}

// "2026-12-16T19:30" for a datetime-local input, in the browser's time zone.
function localInput(iso: string | null) {
  const d = iso ? new Date(iso) : new Date(Date.now() + 86_400_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function ScheduleForm({ c, onDone }: { c: CallView; onDone: () => void }) {
  const { busy, run } = useRun();
  const [at, setAt] = useState(localInput(c.scheduled_at));
  const [mode, setMode] = useState<"video" | "phone">(c.mode ?? "video");
  const [link, setLink] = useState(c.link);

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-teal-300 p-3">
      <label className="block text-sm">
        <span className="text-xs text-muted-foreground">Date and time (your time)</span>
        <input
          type="datetime-local"
          value={at}
          onChange={(e) => setAt(e.target.value)}
          className="mt-1 h-10 rounded-xl border border-border bg-background px-3"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["video", "Meeting link", Video],
            ["phone", "I'll phone them", PhoneCall],
          ] as const
        ).map(([m, label, Icon]) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold ${
              mode === m ? "border-teal-700 bg-teal-700 text-white" : "border-border"
            }`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>
      {mode === "video" && (
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          inputMode="url"
          placeholder="https://meet.google.com/…"
          className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
        />
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={async () => {
            const ok = await run(
              "schedule",
              () =>
                scheduleCall({
                  data: {
                    call_id: c.id,
                    scheduled_at: new Date(at).toISOString(),
                    mode,
                    link: mode === "video" ? link : "",
                  },
                }),
              "Call set. The student can see it now.",
            );
            if (ok) onDone();
          }}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Set the call
        </button>
        <button type="button" onClick={onDone} className="h-10 px-3 text-sm">
          Cancel
        </button>
      </div>
    </div>
  );
}

function CancelForm({ c, onDone }: { c: CallView; onDone: () => void }) {
  const { busy, run } = useRun();
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-2 rounded-xl border border-dashed border-red-300 p-3">
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={500}
        placeholder="Why (the student sees this and gets the call back)"
        className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
      />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={Boolean(busy) || !reason.trim()}
          onClick={async () => {
            const ok = await run(
              "cancel",
              () => mentorCancelCall({ data: { call_id: c.id, reason } }),
              "Cancelled; the student has the call back.",
            );
            if (ok) onDone();
          }}
          className="h-10 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          Cancel the call
        </button>
        <button type="button" onClick={onDone} className="h-10 px-3 text-sm">
          Keep it
        </button>
      </div>
    </div>
  );
}

function RequestedCall({ c }: { c: CallView }) {
  const [form, setForm] = useState<"" | "schedule" | "cancel">("");
  return (
    <li className="space-y-2 rounded-2xl border border-border/60 bg-white/80 p-3 dark:bg-black/30">
      <CallHead c={c} />
      {form === "schedule" ? (
        <ScheduleForm c={c} onDone={() => setForm("")} />
      ) : form === "cancel" ? (
        <CancelForm c={c} onDone={() => setForm("")} />
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setForm("schedule")}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white"
          >
            <CalendarClock className="h-4 w-4" /> Set a time
          </button>
          <button
            type="button"
            onClick={() => setForm("cancel")}
            className="h-10 px-3 text-sm font-semibold text-muted-foreground"
          >
            Can't take it
          </button>
        </div>
      )}
    </li>
  );
}

function ScheduledCall({ c }: { c: CallView }) {
  const { busy, run } = useRun();
  const [form, setForm] = useState<"" | "schedule" | "cancel">("");
  const [notes, setNotes] = useState("");
  const started = c.scheduled_at ? Date.parse(c.scheduled_at) <= Date.now() : false;

  return (
    <li className="space-y-2 rounded-2xl border border-teal-300 bg-teal-50/60 p-3 dark:bg-teal-950/30">
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        {c.mode === "video" ? <Video className="h-4 w-4" /> : <PhoneCall className="h-4 w-4" />}
        {timeText(c.scheduled_at)}
        {c.mode === "video" && c.link && (
          <a
            href={c.link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-teal-700 underline"
          >
            Open link
          </a>
        )}
      </p>
      <CallHead c={c} />
      {form === "schedule" ? (
        <ScheduleForm c={c} onDone={() => setForm("")} />
      ) : form === "cancel" ? (
        <CancelForm c={c} onDone={() => setForm("")} />
      ) : started ? (
        <div className="space-y-2">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            maxLength={5000}
            placeholder="Notes for the student: what you discussed and what to do next"
            className="w-full rounded-xl border border-border bg-background p-3 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() =>
                void run(
                  "done",
                  () => finishCall({ data: { call_id: c.id, outcome: "done", notes } }),
                  "Marked done",
                )
              }
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" /> Done
            </button>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => {
                if (!window.confirm("Mark as missed? The student doesn't get the call back."))
                  return;
                void run(
                  "missed",
                  () => finishCall({ data: { call_id: c.id, outcome: "missed", notes } }),
                  "Marked missed",
                );
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold"
            >
              <XCircle className="h-4 w-4" /> They didn't come
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setForm("schedule")}
            className="h-10 rounded-xl border border-border px-3 text-sm font-semibold"
          >
            Move
          </button>
          <button
            type="button"
            onClick={() => setForm("cancel")}
            className="h-10 px-3 text-sm font-semibold text-muted-foreground"
          >
            Cancel
          </button>
        </div>
      )}
    </li>
  );
}
