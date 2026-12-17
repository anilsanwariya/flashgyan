// The chat on a copy (student ⇄ evaluator and mentors) and the student's star
// rating of their checking. Used under "Your copies" and on the checking page.
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, MessageCircle, Send, Star } from "lucide-react";
import { getChat, rateCopy, sendChat } from "@/lib/aw-chat.functions";
import { CHAT_MAX_CHARS, RATING_DAYS, canRate } from "@/lib/aw-copy-rules";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const timeText = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

// Lists that show unread counts, refreshed after a chat is read or written.
const COUNT_KEYS = [["aw-desk"], ["aw-staff-inbox"]];

export function ChatBox({
  copyId,
  unread = 0,
  staff = false,
  startOpen = false,
}: {
  copyId: string;
  unread?: number;
  staff?: boolean;
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700"
      >
        <MessageCircle className="h-3.5 w-3.5" />
        {staff ? "Chat with the student" : "Chat with your evaluator"}
        {unread > 0 && (
          <span className="rounded-full bg-rose-600 px-1.5 text-[10px] font-bold leading-4 text-white">
            {unread} new
          </span>
        )}
      </button>
    );
  }
  return <Thread copyId={copyId} staff={staff} onClose={() => setOpen(false)} />;
}

function Thread({
  copyId,
  staff,
  onClose,
}: {
  copyId: string;
  staff: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const key = ["aw-chat", copyId];
  const q = useQuery({
    queryKey: key,
    queryFn: () => getChat({ data: { copy_id: copyId } }),
    refetchInterval: 15_000,
  });
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const count = q.data?.messages.length ?? 0;
  const loaded = Boolean(q.data);

  // Reading marks messages seen, so the counts elsewhere drop: refreshed on
  // opening and when a message arrives, not on every poll.
  useEffect(() => {
    if (!loaded) return;
    for (const k of COUNT_KEYS) void qc.invalidateQueries({ queryKey: k });
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [count, loaded, qc]);

  async function send() {
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    try {
      const thread = await sendChat({ data: { copy_id: copyId, body } });
      qc.setQueryData(key, thread);
      setText("");
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  const t = q.data;
  return (
    <div className="basis-full space-y-2 rounded-xl border border-border/60 bg-background/60 p-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 font-semibold">
          <MessageCircle className="h-4 w-4 text-teal-700" />
          {staff ? "Chat with the student" : "Chat with your evaluator and mentors"}
        </span>
        <button type="button" onClick={onClose} className="text-xs text-muted-foreground">
          Close
        </button>
      </div>
      {q.isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
      {q.error && <p className="text-destructive">{errText(q.error)}</p>}
      {t && !t.ready && <p className="text-muted-foreground">Chat isn't switched on yet.</p>}
      {t?.ready && (
        <>
          <div ref={list} className="max-h-72 space-y-1.5 overflow-y-auto" aria-live="polite">
            {t.messages.length === 0 && (
              <p className="text-xs text-muted-foreground">
                {staff
                  ? "No messages yet."
                  : "Ask about your marks or the comments on your copy. The team usually replies within a day."}
              </p>
            )}
            {t.messages.map((m) => (
              <div key={m.id} className={m.mine ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-1.5 ${
                    m.mine ? "bg-teal-700 text-white" : "bg-muted text-foreground"
                  }`}
                >
                  <div
                    className={`text-[11px] ${m.mine ? "text-teal-100" : "text-muted-foreground"}`}
                  >
                    {m.mine ? "You" : m.sender} · {timeText(m.created_at)}
                  </div>
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                </div>
              </div>
            ))}
          </div>
          {t.open && !t.full ? (
            <div className="flex items-end gap-2">
              <label className="sr-only" htmlFor={`chat-${copyId}`}>
                Message
              </label>
              <textarea
                id={`chat-${copyId}`}
                value={text}
                maxLength={CHAT_MAX_CHARS}
                rows={2}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void send();
                }}
                placeholder="Write a message"
                className="min-h-10 flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm"
              />
              <button
                type="button"
                aria-label="Send message"
                disabled={busy || !text.trim()}
                onClick={() => void send()}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t.full
                ? "This chat is full."
                : t.closes_at
                  ? `The chat closed on ${timeText(t.closes_at)}.`
                  : "This copy has no chat."}
            </p>
          )}
          {t.open && t.closes_at && (
            <p className="text-[11px] text-muted-foreground">Open until {timeText(t.closes_at)}.</p>
          )}
        </>
      )}
    </div>
  );
}

// ---------- Rating ----------

export function RatingBox({
  copy,
}: {
  copy: {
    id: string;
    status: string;
    checked_at: string | null;
    rating: { stars: number; comment: string } | null;
  };
}) {
  const qc = useQueryClient();
  const [stars, setStars] = useState(copy.rating?.stars ?? 0);
  const [comment, setComment] = useState(copy.rating?.comment ?? "");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const can = canRate(copy);
  if (copy.status !== "checked" || (!can && !copy.rating)) return null;

  async function save(n: number) {
    setBusy(true);
    try {
      await rateCopy({ data: { copy_id: copy.id, stars: n, comment } });
      toast.success("Thanks for rating the checking.");
      setEditing(false);
      await qc.invalidateQueries({ queryKey: ["aw-desk"] });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  if (copy.rating && !editing) {
    return (
      <div className="flex basis-full flex-wrap items-center gap-2 text-xs">
        <span className="text-muted-foreground">Your rating</span>
        <Stars value={copy.rating.stars} />
        {copy.rating.comment && <span className="italic">“{copy.rating.comment}”</span>}
        {can && (
          <button
            type="button"
            className="font-semibold text-teal-700"
            onClick={() => setEditing(true)}
          >
            Change
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="basis-full space-y-2 rounded-xl border border-border/60 p-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">How was the checking?</span>
        <div role="radiogroup" aria-label="Stars" className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={stars === n}
              aria-label={`${n} star${n === 1 ? "" : "s"}`}
              disabled={busy}
              onClick={() => setStars(n)}
              className="p-0.5"
            >
              <Star
                className={`h-6 w-6 ${n <= stars ? "fill-amber-400 text-amber-500" : "text-muted-foreground"}`}
              />
            </button>
          ))}
        </div>
      </div>
      {stars > 0 && (
        <>
          <textarea
            value={comment}
            maxLength={1000}
            rows={2}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Anything to tell the team? (optional)"
            aria-label="Comment"
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void save(stars)}
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-teal-700 px-3 text-sm font-bold text-white disabled:opacity-50"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save rating
            </button>
            {editing && (
              <button type="button" className="text-xs" onClick={() => setEditing(false)}>
                Cancel
              </button>
            )}
            <span className="text-[11px] text-muted-foreground">
              You can change it for {RATING_DAYS} days.
            </span>
          </div>
        </>
      )}
    </div>
  );
}

export function Stars({ value, size = "h-3.5 w-3.5" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex" aria-label={`${value} of 5 stars`} role="img">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${size} ${n <= Math.round(value) ? "fill-amber-400 text-amber-500" : "text-muted-foreground/40"}`}
        />
      ))}
    </span>
  );
}

// "4.3 ★ (12)" or "No ratings yet".
export function RatingText({ r }: { r: { average: number | null; count: number } }) {
  if (!r.count || r.average === null)
    return <span className="text-muted-foreground">No ratings yet</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <Stars value={r.average} />
      <span className="font-semibold">{r.average.toFixed(1)}</span>
      <span className="text-muted-foreground">({r.count})</span>
    </span>
  );
}
