// The checking desk for evaluators and mentors: the queue of sent copies, the
// copies they hold (download, check, upload, mark, send on), and for mentors
// the approvals and the team's work.
import { createContext, lazy, Suspense, useCallback, useContext, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  Hand,
  Loader2,
  PenLine,
  MessageCircle,
  RotateCcw,
  Send,
  Undo2,
  Users,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  attachChecked,
  checkedUploadUrl,
  getStaffCopyUrl,
  getStaffDesk,
  getStudentProgress,
  releaseCopy,
  reviewCopy,
  submitCheck,
  takeCopy,
} from "@/lib/aw-staff.functions";
import type { CopyCard, StaffDesk } from "@/lib/aw-staff.server";
import { MentorCallsTab } from "@/components/aw-mentor-calls";
import { decideReeval, getOpenReevals, reevalUploadUrl } from "@/lib/aw-reeval.functions";
import type { ReevalCard } from "@/lib/aw-reeval.server";
import { PrecheckPanel, PrecheckResult } from "@/components/aw-precheck-panel";
import { ModelAnswer } from "@/components/aw-model-answer";
import { AuditPanel } from "@/components/aw-audit-panel";
import { LOCK_HOURS, MAX_HELD, matchCheckedFiles } from "@/lib/aw-copies";
import { CHAT_DAYS, partsText } from "@/lib/aw-copy-rules";
import type { InboxItem } from "@/lib/aw-chat.server";
import { getChatInbox } from "@/lib/aw-chat.functions";
import { ChatBox, RatingText, Stars } from "@/components/aw-copy-chat";
import { StudentProgressButton } from "@/components/aw-progress";
import { FeedbackChips } from "@/components/aw-feedback-snippets";
import { addSnippet } from "@/lib/aw-feedback";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const rupees = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

const DESK_KEY = ["aw-staff-desk"];
const REEVAL_DESK_KEY = ["aw-reeval-desk"];

// The in-browser checker (pdf.js, pdf-lib), loaded only when opened.
const Annotator = lazy(() => import("@/components/aw-annotator"));

type Tab = "mine" | "queue" | "messages" | "review" | "reeval" | "calls" | "team";
const INBOX_KEY = ["aw-staff-inbox"];
// Chats are switched on (the subjects, chat and ratings migration has run).
const ChatOn = createContext(false);

export function CheckingDesk() {
  const desk = useQuery({ queryKey: DESK_KEY, queryFn: () => getStaffDesk() });
  const [tab, setTab] = useState<Tab>("mine");
  const isMentor = desk.data?.me?.active && desk.data.me.role === "mentor";
  const reevals = useQuery({
    queryKey: REEVAL_DESK_KEY,
    queryFn: () => getOpenReevals(),
    enabled: Boolean(isMentor),
  });
  const inbox = useQuery({
    queryKey: INBOX_KEY,
    queryFn: () => getChatInbox(),
    enabled: Boolean(desk.data?.me?.active),
    refetchInterval: 60_000,
  });

  if (desk.isLoading) return <Loader2 className="mx-auto h-6 w-6 animate-spin" />;
  if (desk.error) return <p className="text-sm text-destructive">{errText(desk.error)}</p>;
  const d = desk.data!;
  if (!d.ready) {
    return (
      <Notice>
        Checking isn't switched on yet. The admin runs the answer writing staff migration first.
      </Notice>
    );
  }
  if (!d.me || !d.me.active) {
    return (
      <Notice>
        This page is for answer checking staff. Ask the admin to add your account as an evaluator or
        mentor, then open this page again.
      </Notice>
    );
  }
  const mentor = d.me.role === "mentor";
  const tabs: { id: Tab; label: string; n?: number }[] = [
    { id: "mine", label: "My copies", n: d.mine.length },
    { id: "queue", label: "Waiting", n: d.queue_total },
    ...(inbox.data?.ready
      ? [
          {
            id: "messages" as const,
            label: "Messages",
            n: inbox.data.items.reduce((n, i) => n + i.unread, 0),
          },
        ]
      : []),
    ...(mentor
      ? [
          { id: "review" as const, label: "To approve", n: d.review.length },
          ...(reevals.data
            ? [{ id: "reeval" as const, label: "Re-evaluation", n: reevals.data.length }]
            : []),
          { id: "calls" as const, label: "Calls" },
          { id: "team" as const, label: "Team" },
        ]
      : []),
  ];

  return (
    <ChatOn.Provider value={Boolean(inbox.data?.ready)}>
      <div className="space-y-5">
        <Summary d={d} />
        <div className="flex flex-wrap gap-2" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`h-10 rounded-full px-4 text-sm font-semibold border ${
                tab === t.id
                  ? "bg-teal-700 text-white border-teal-700"
                  : "bg-white/70 dark:bg-black/30 border-border"
              }`}
            >
              {t.label}
              {t.n !== undefined && <span className="ml-1.5 opacity-80">{t.n}</span>}
            </button>
          ))}
        </div>
        {tab === "mine" && <MyCopies d={d} />}
        {tab === "queue" && <Queue d={d} />}
        {tab === "messages" && inbox.data && <Inbox items={inbox.data.items} />}
        {tab === "review" && mentor && <Approvals copies={d.review} />}
        {tab === "reeval" && mentor && reevals.data && <Reevals items={reevals.data} />}
        {tab === "calls" && mentor && <MentorCallsTab />}
        {tab === "team" && mentor && <Team d={d} />}
      </div>
    </ChatOn.Provider>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm dark:bg-amber-950/30">
      {children}
    </p>
  );
}

function Summary({ d }: { d: StaffDesk }) {
  const late = [...d.mine, ...d.queue].filter((c) => c.late).length;
  const items = [
    { label: d.me!.role === "mentor" ? "Mentor" : "Evaluator", value: d.me!.name || "You" },
    { label: "Copies and calls done", value: String(d.earned.copies) },
    { label: "Earned, not paid yet", value: rupees(d.earned.unpaid_paise) },
    { label: "Paid", value: rupees(d.earned.paid_paise) },
    {
      label: "Students' rating",
      value:
        d.my_rating.average === null
          ? "No ratings yet"
          : `${d.my_rating.average.toFixed(1)} ★ from ${d.my_rating.count}`,
    },
  ];
  return (
    <div className="space-y-2">
      <div className="grid gap-2 grid-cols-2 sm:grid-cols-5">
        {items.map((i) => (
          <div
            key={i.label}
            className="rounded-2xl border border-border/60 bg-white/70 dark:bg-black/30 p-3"
          >
            <div className="text-xs text-muted-foreground">{i.label}</div>
            <div className="mt-0.5 font-bold truncate">{i.value}</div>
          </div>
        ))}
      </div>
      {late > 0 && (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-red-700 dark:text-red-400">
          <AlertTriangle className="h-4 w-4" /> {late} cop{late === 1 ? "y has" : "ies have"} waited
          more than two days.
        </p>
      )}
      {d.payouts.length > 0 && <Payouts payouts={d.payouts} />}
    </div>
  );
}

const shortDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

function Payouts({ payouts }: { payouts: StaffDesk["payouts"] }) {
  return (
    <details className="rounded-2xl border border-border/60 bg-white/70 p-3 text-sm dark:bg-black/30">
      <summary className="cursor-pointer font-semibold">Payments to you ({payouts.length})</summary>
      <ul className="mt-2 divide-y">
        {payouts.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1.5">
            <span>
              {shortDay(p.period_from)} – {shortDay(p.period_to)}
            </span>
            <span className="text-xs text-muted-foreground">
              {p.items} item{p.items === 1 ? "" : "s"} · paid{" "}
              {new Date(p.paid_at).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
                timeZone: "Asia/Kolkata",
              })}
              {p.reference && ` · ref ${p.reference}`}
            </span>
            <span className="ml-auto font-semibold">{rupees(p.amount_paise)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

// A copy's PDF as bytes, for the in-browser checker.
async function downloadCopy(id: string, which: "answer" | "checked") {
  const { url } = await getStaffCopyUrl({ data: { copy_id: id, which } });
  const res = await fetch(url);
  if (!res.ok) throw new Error("Couldn't download the copy.");
  return new Uint8Array(await res.arrayBuffer());
}

async function openCopy(id: string, which: "answer" | "checked") {
  try {
    const { url } = await getStaffCopyUrl({ data: { copy_id: id, which } });
    window.open(url, "_blank", "noopener");
  } catch (e) {
    toast.error(errText(e));
  }
}

// `chat` shows the copy's chat and the student's progress (for copies the
// staff member can see in full).
function CopyHead({ c, chat = false }: { c: CopyCard; chat?: boolean }) {
  const own = c.kind === "daily" && !c.question_id;
  const chatOn = useContext(ChatOn);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="font-mono text-sm font-bold">{c.code}</span>
      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">
        {c.kind === "daily" ? "Daily answer" : c.kind === "test" ? "Test series" : "Full paper"}
      </span>
      {c.late && (
        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800 dark:bg-red-950 dark:text-red-200">
          Late
        </span>
      )}
      <span className="order-last basis-full line-clamp-2 text-sm sm:order-none sm:basis-auto sm:min-w-0 sm:flex-1">
        {c.kind !== "daily"
          ? c.title
          : (c.question_title ?? (own ? "Student's own questions" : "Daily answer"))}
      </span>
      <span className="text-xs text-muted-foreground">
        {c.student} · {c.pages} page{c.pages === 1 ? "" : "s"} · sent {when(c.submitted_at)}
      </span>
      {(c.paper || own) && (
        <span className="basis-full text-xs text-muted-foreground">
          {[
            c.paper && c.subject ? `${c.paper} · ${c.subject}` : c.paper,
            own ? `${c.question_count} question${c.question_count === 1 ? "" : "s"}` : null,
            own && c.parts.length > 1 ? partsText(c.parts) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      )}
      {chat && chatOn && (
        <div className="basis-full">
          <ChatBox copyId={c.id} staff />
        </div>
      )}
      {chat && (
        <StudentProgressButton
          queryKey={["aw-student-progress", c.user_id]}
          load={() => getStudentProgress({ data: { copy_id: c.id } })}
        />
      )}
    </div>
  );
}

function Queue({ d }: { d: StaffDesk }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const held = d.mine.filter((c) => c.status === "checking").length;

  async function take(c: CopyCard) {
    setBusy(c.id);
    try {
      await takeCopy({ data: { copy_id: c.id } });
      toast.success(`${c.code} is yours for ${LOCK_HOURS} hours.`);
      await qc.invalidateQueries({ queryKey: DESK_KEY });
    } catch (e) {
      toast.error(errText(e));
      await qc.invalidateQueries({ queryKey: DESK_KEY });
    } finally {
      setBusy(null);
    }
  }

  if (!d.queue.length) return <p className="text-sm text-muted-foreground">No copies waiting.</p>;
  return (
    <section className="space-y-2">
      <p className="text-sm text-muted-foreground">
        Oldest first. A copy you take is yours for {LOCK_HOURS} hours; you can hold {MAX_HELD} at a
        time ({held} now).
      </p>
      <ul className="space-y-2">
        {d.queue.map((c) => (
          <li
            key={c.id}
            className="rounded-2xl border border-border/60 bg-white/70 dark:bg-black/30 p-3 space-y-2"
          >
            <CopyHead c={c} />
            {c.status === "checking" && (
              <p className="text-xs text-muted-foreground">
                {c.evaluator ?? "Someone"} took it but their time ran out.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy !== null || held >= MAX_HELD}
                onClick={() => void take(c)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy === c.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Hand className="h-4 w-4" />
                )}
                Take
              </button>
              {d.me?.role === "mentor" && (
                <button
                  type="button"
                  onClick={() => void openCopy(c.id, "answer")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold"
                >
                  <Download className="h-4 w-4" /> Look
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Uploads a checked PDF to its copy.
async function uploadChecked(copyId: string, file: File) {
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name))
    throw new Error(
      `${file.name} isn't a PDF. Export the checked copy from your notes app as PDF.`,
    );
  const up = await checkedUploadUrl({ data: { copy_id: copyId } });
  const { error } = await supabase.storage
    .from("aw-copies")
    .uploadToSignedUrl(up.path, up.token, file, { contentType: "application/pdf" });
  if (error) throw new Error(error.message);
  const res = await attachChecked({ data: { copy_id: copyId, path: up.path } });
  return { ...res, path: up.path };
}

function MyCopies({ d }: { d: StaffDesk }) {
  const checking = d.mine.filter((c) => c.status === "checking");
  const waiting = d.mine.filter((c) => c.status === "review");
  if (!d.mine.length) {
    return (
      <p className="text-sm text-muted-foreground">You hold no copies. Take one from Waiting.</p>
    );
  }
  return (
    <div className="space-y-5">
      <HowTo />
      {checking.length > 0 && <BulkUpload copies={checking} />}
      <ul className="space-y-3">
        {checking.map((c) => (
          <CheckCard key={c.id} c={c} mentor={d.me?.role === "mentor"} />
        ))}
      </ul>
      {waiting.length > 0 && (
        <section>
          <h3 className="font-bold">With a mentor</h3>
          <ul className="mt-2 space-y-2">
            {waiting.map((c) => (
              <li
                key={c.id}
                className="rounded-2xl border border-border/60 bg-white/50 dark:bg-black/20 p-3"
              >
                <CopyHead c={c} chat />
                <p className="mt-1 text-xs text-muted-foreground">
                  {c.marks}/{c.max_marks} marks, waiting for approval
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function HowTo() {
  return (
    <details className="rounded-2xl border border-border/60 bg-white/50 dark:bg-black/20 p-3 text-sm">
      <summary className="cursor-pointer font-semibold">How to check a copy</summary>
      <p className="mt-2 text-muted-foreground">
        <span className="font-semibold text-foreground">In the browser:</span> press "Check in
        browser" on the copy, mark it with the pen, highlighter, text, ticks and crosses, and press
        "Save checked copy". With a stylus, the stylus writes and a finger scrolls; otherwise two
        fingers scroll. Your marks are kept on this device until you save, and stay editable after.
      </p>
      <p className="mt-2 font-semibold">In GoodNotes or Samsung Notes:</p>
      <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted-foreground">
        <li>Download the answer. The file is named after its copy code, like AW-001234.pdf.</li>
        <li>Open it in your notes app, write your marks and comments on the pages.</li>
        <li>
          Export it as PDF, keeping the code in the file name, and upload it here: on its copy, or
          several at once with "Upload checked copies".
        </li>
        <li>Enter the marks and overall feedback, then send it on.</li>
      </ol>
    </details>
  );
}

function BulkUpload({ copies }: { copies: CopyCard[] }) {
  const qc = useQueryClient();
  const [rows, setRows] = useState<{ name: string; result: string; ok: boolean }[]>([]);
  const [busy, setBusy] = useState(false);

  async function pick(list: FileList | null) {
    const files = [...(list ?? [])];
    if (!files.length) return;
    const matches = matchCheckedFiles(
      files.map((f) => f.name),
      copies.map((c) => c.code),
    );
    setRows(matches.map((m) => ({ name: m.name, result: m.problem ?? "Uploading…", ok: false })));
    setBusy(true);
    for (const [i, m] of matches.entries()) {
      if (m.problem) continue;
      const copy = copies.find((c) => c.code === m.code)!;
      try {
        const res = await uploadChecked(copy.id, files[i]);
        setRows((r) =>
          r.map((x, j) =>
            j === i ? { ...x, result: `${res.code}: ${res.pages} pages`, ok: true } : x,
          ),
        );
      } catch (e) {
        setRows((r) => r.map((x, j) => (j === i ? { ...x, result: errText(e) } : x)));
      }
    }
    setBusy(false);
    await qc.invalidateQueries({ queryKey: DESK_KEY });
  }

  return (
    <section className="rounded-2xl border border-dashed border-teal-400 p-3 space-y-2">
      <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
        Upload checked copies
        <input
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            void pick(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      <p className="text-xs text-muted-foreground">
        Pick several PDFs at once; each goes to the copy whose code is in its file name.
      </p>
      {rows.length > 0 && (
        <ul className="space-y-1 text-xs">
          {rows.map((r) => (
            <li key={r.name} className={r.ok ? "text-teal-700" : "text-muted-foreground"}>
              {r.ok ? "✓" : "•"} {r.name}: {r.result}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CheckCard({ c, mentor }: { c: CopyCard; mentor: boolean }) {
  const qc = useQueryClient();
  const fixedMax = c.kind === "daily" ? c.question_marks : c.kind === "test" ? c.max_marks : null;
  const [marks, setMarks] = useState(c.marks === null ? "" : String(c.marks));
  const [max, setMax] = useState(c.max_marks === null ? "" : String(c.max_marks));
  const [feedback, setFeedback] = useState(c.feedback);
  const [busy, setBusy] = useState("");
  const [checking, setChecking] = useState(false);
  const download = useCallback((which: "answer" | "checked") => downloadCopy(c.id, which), [c.id]);

  async function run(label: string, fn: () => Promise<unknown>, done: string) {
    setBusy(label);
    try {
      await fn();
      toast.success(done);
      await qc.invalidateQueries({ queryKey: DESK_KEY });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy("");
    }
  }

  return (
    <li className="rounded-2xl border border-border/60 bg-white/80 dark:bg-black/30 p-3 space-y-3">
      <CopyHead c={c} chat />
      <p className="text-xs text-muted-foreground">Yours until {when(c.locked_until)}</p>
      {c.review_note && (
        <p className="rounded-xl bg-amber-50 p-2 text-sm dark:bg-amber-950/40">
          <span className="font-semibold">Sent back by the mentor:</span> {c.review_note}
        </p>
      )}
      <PrecheckPanel
        copyId={c.id}
        initial={c.ai_precheck}
        canRun={c.precheck_on}
        sheet={c.kind !== "daily" || !c.question_id}
      />
      {c.model && <ModelAnswer m={c.model} />}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => setChecking(true)}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          <PenLine className="h-4 w-4" /> Check in browser
        </button>
        <button
          type="button"
          onClick={() => void openCopy(c.id, "answer")}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold"
        >
          <Download className="h-4 w-4" /> Download answer
        </button>
        <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold">
          {busy === "upload" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <FileUp className="h-4 w-4" />
          )}
          {c.checked_path ? "Replace checked PDF" : "Upload checked PDF"}
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            disabled={Boolean(busy)}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f)
                void run("upload", () => uploadChecked(c.id, f), `Checked copy added to ${c.code}`);
            }}
          />
        </label>
        {c.checked_path && (
          <button
            type="button"
            onClick={() => void openCopy(c.id, "checked")}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-teal-700"
          >
            <CheckCircle2 className="h-4 w-4" /> Checked PDF added
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="block text-xs text-muted-foreground">Marks</span>
          <input
            inputMode="decimal"
            value={marks}
            onChange={(e) => setMarks(e.target.value)}
            className="h-10 w-24 rounded-xl border border-border bg-background px-3"
          />
        </label>
        <span className="pb-2 text-sm">out of</span>
        {fixedMax ? (
          <span className="pb-2 text-sm font-bold">{fixedMax}</span>
        ) : (
          <label className="text-sm">
            <span className="block text-xs text-muted-foreground">Paper total</span>
            <input
              inputMode="numeric"
              value={max}
              onChange={(e) => setMax(e.target.value)}
              className="h-10 w-24 rounded-xl border border-border bg-background px-3"
            />
          </label>
        )}
      </div>
      <FeedbackChips copy={c} onPick={(b) => setFeedback((f) => addSnippet(f, b))} />
      <label className="block text-sm">
        <span className="block text-xs text-muted-foreground">
          Overall feedback for the student
        </span>
        <textarea
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          rows={4}
          maxLength={5000}
          className="mt-1 w-full rounded-xl border border-border bg-background p-3 text-sm"
          placeholder="What went well, what to improve, and one thing to practise next."
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={Boolean(busy) || !c.checked_path || marks.trim() === ""}
          onClick={() =>
            void run(
              "send",
              () =>
                submitCheck({
                  data: {
                    copy_id: c.id,
                    marks: Number(marks),
                    max_marks: fixedMax ? null : max.trim() ? Number(max) : null,
                    feedback,
                  },
                }),
              mentor ? `${c.code} sent to the student` : `${c.code} sent to a mentor`,
            )
          }
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy === "send" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          {mentor ? "Send to the student" : "Send to a mentor"}
        </button>
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => {
            if (!window.confirm(`Put ${c.code} back in the queue? Your upload is removed.`)) return;
            void run(
              "release",
              () => releaseCopy({ data: { copy_id: c.id } }),
              `${c.code} is back in the queue`,
            );
          }}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-muted-foreground"
        >
          <Undo2 className="h-4 w-4" /> Put back
        </button>
      </div>
      {checking && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          }
        >
          <Annotator
            copyId={c.id}
            code={c.code}
            checkedPath={c.checked_path}
            download={download}
            upload={(file) => uploadChecked(c.id, file)}
            onClose={() => setChecking(false)}
            onSaved={() => {
              setChecking(false);
              void qc.invalidateQueries({ queryKey: DESK_KEY });
            }}
          />
        </Suspense>
      )}
    </li>
  );
}

function Approvals({ copies }: { copies: CopyCard[] }) {
  if (!copies.length) return <p className="text-sm text-muted-foreground">Nothing to approve.</p>;
  return (
    <ul className="space-y-3">
      {copies.map((c) => (
        <ApprovalCard key={c.id} c={c} />
      ))}
    </ul>
  );
}

function ApprovalCard({ c }: { c: CopyCard }) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");

  async function decide(approve: boolean) {
    setBusy(approve ? "approve" : "back");
    try {
      await reviewCopy({ data: { copy_id: c.id, approve, note } });
      toast.success(approve ? `${c.code} sent to the student` : `${c.code} sent back`);
      await qc.invalidateQueries({ queryKey: DESK_KEY });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy("");
    }
  }

  return (
    <li className="rounded-2xl border border-border/60 bg-white/80 dark:bg-black/30 p-3 space-y-3">
      <CopyHead c={c} chat />
      <p className="text-sm">
        <span className="font-semibold">
          {c.marks}/{c.max_marks} marks
        </span>{" "}
        by {c.evaluator ?? "an evaluator"}
        {c.sent_back > 0 && (
          <span className="text-muted-foreground"> · sent back {c.sent_back}× before</span>
        )}
      </p>
      {c.ai_precheck && <PrecheckResult p={c.ai_precheck} compact />}
      {c.model && <ModelAnswer m={c.model} />}
      <AuditPanel copyId={c.id} initial={c.ai_audit} canRun={c.audit_on} />
      {c.feedback && (
        <p className="whitespace-pre-wrap rounded-xl bg-muted/60 p-2 text-sm">{c.feedback}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void openCopy(c.id, "answer")}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold"
        >
          <Download className="h-4 w-4" /> Answer
        </button>
        <button
          type="button"
          onClick={() => void openCopy(c.id, "checked")}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold"
        >
          <CheckCircle2 className="h-4 w-4" /> Checked copy
        </button>
      </div>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        maxLength={2000}
        className="w-full rounded-xl border border-border bg-background p-3 text-sm"
        placeholder="Note for the evaluator (needed when sending back)"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => void decide(true)}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy === "approve" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          Approve
        </button>
        <button
          type="button"
          disabled={Boolean(busy) || !note.trim()}
          onClick={() => void decide(false)}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border px-4 text-sm font-semibold disabled:opacity-50"
        >
          {busy === "back" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RotateCcw className="h-4 w-4" />
          )}
          Send back
        </button>
      </div>
    </li>
  );
}

// ---------- Re-evaluation (mentors) ----------

function Reevals({ items }: { items: ReevalCard[] }) {
  if (!items.length)
    return <p className="text-sm text-muted-foreground">No re-evaluation requests.</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Students ask within a week of getting a copy back. Look at the answer and the checked copy
        again, then keep or change the marks and tell them why. You can add a new checked PDF. The
        student hears on Telegram, and test ranks follow the new marks.
      </p>
      <ul className="space-y-3">
        {items.map((r) => (
          <ReevalItem key={r.id} r={r} />
        ))}
      </ul>
    </div>
  );
}

function ReevalItem({ r }: { r: ReevalCard }) {
  const qc = useQueryClient();
  const c = r.copy;
  const [marks, setMarks] = useState(r.old_marks === null ? "" : String(r.old_marks));
  const [reply, setReply] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    try {
      let path: string | null = null;
      if (file) {
        if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name))
          throw new Error(`${file.name} isn't a PDF.`);
        const up = await reevalUploadUrl({ data: { reeval_id: r.id } });
        const { error } = await supabase.storage
          .from("aw-copies")
          .uploadToSignedUrl(up.path, up.token, file, { contentType: "application/pdf" });
        if (error) throw new Error(error.message);
        path = up.path;
      }
      await decideReeval({
        data: { reeval_id: r.id, marks: Number(marks), reply, checked_path: path },
      });
      toast.success(`${c.code} answered. The student has been told.`);
      await qc.invalidateQueries({ queryKey: REEVAL_DESK_KEY });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-2xl border border-border/60 bg-white/80 dark:bg-black/30 p-3 space-y-3">
      <CopyHead c={c} chat />
      <p className="text-sm">
        <span className="font-semibold">
          {r.old_marks ?? "?"}/{c.max_marks} marks
        </span>{" "}
        by {c.evaluator ?? "an evaluator"} · asked {when(r.created_at)}
      </p>
      {r.own && (
        <p className="rounded-xl bg-amber-50 p-2 text-sm dark:bg-amber-950/40">
          You checked or approved this copy, so another mentor should answer it.
        </p>
      )}
      <blockquote className="whitespace-pre-wrap rounded-xl bg-muted/60 p-2 text-sm">
        <span className="font-semibold">The student asks: </span>
        {r.reason}
      </blockquote>
      {c.feedback && (
        <p className="whitespace-pre-wrap text-sm text-muted-foreground">
          <span className="font-semibold">Feedback given: </span>
          {c.feedback}
        </p>
      )}
      {c.model && <ModelAnswer m={c.model} />}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void openCopy(c.id, "answer")}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold"
        >
          <Download className="h-4 w-4" /> Answer
        </button>
        <button
          type="button"
          onClick={() => void openCopy(c.id, "checked")}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold"
        >
          <CheckCircle2 className="h-4 w-4" /> Checked copy
        </button>
        <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold">
          <FileUp className="h-4 w-4" />
          {file ? file.name : "New checked PDF (optional)"}
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="block text-xs text-muted-foreground">Marks after looking again</span>
          <input
            inputMode="decimal"
            value={marks}
            onChange={(e) => setMarks(e.target.value)}
            className="h-10 w-24 rounded-xl border border-border bg-background px-3"
          />
        </label>
        <span className="pb-2 text-sm">
          out of <b>{c.max_marks}</b>
        </span>
      </div>
      <textarea
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        rows={3}
        maxLength={3000}
        className="w-full rounded-xl border border-border bg-background p-3 text-sm"
        placeholder="Reply for the student: what you looked at, and why the marks stay or change"
      />
      <button
        type="button"
        disabled={busy || !marks.trim() || !reply.trim()}
        onClick={() => void send()}
        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        {r.old_marks !== null && marks.trim() && Number(marks) === r.old_marks
          ? "Keep marks and reply"
          : "Change marks and reply"}
      </button>
    </li>
  );
}

function Team({ d }: { d: StaffDesk }) {
  if (!d.team.length) return <p className="text-sm text-muted-foreground">No staff yet.</p>;
  return (
    <div className="space-y-5">
      <TeamTable d={d} />
      <RecentRatings d={d} />
    </div>
  );
}

// Students' latest ratings, with their comments.
function RecentRatings({ d }: { d: StaffDesk }) {
  if (!d.ratings.length) return null;
  return (
    <section>
      <h3 className="font-bold">Latest ratings from students</h3>
      <ul className="mt-2 divide-y divide-border/60 rounded-2xl border border-border/60 bg-white/70 dark:bg-black/30">
        {d.ratings.map((r) => (
          <li key={r.copy_id} className="space-y-0.5 p-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-2">
              <Stars value={r.stars} />
              <span className="font-mono text-xs font-bold">{r.code}</span>
              <span className="text-xs text-muted-foreground">
                checked by {r.evaluator ?? "someone no longer on the team"} · rated by {r.student} ·{" "}
                {when(r.updated_at)}
              </span>
            </div>
            {r.comment && <p className="whitespace-pre-wrap">{r.comment}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function TeamTable({ d }: { d: StaffDesk }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border/60 bg-white/70 dark:bg-black/30">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground">
          <tr>
            <th className="p-3">
              <Users className="inline h-4 w-4" /> Name
            </th>
            <th className="p-3">Checking now</th>
            <th className="p-3">With a mentor</th>
            <th className="p-3">Done this week</th>
            <th className="p-3">Done in all</th>
            <th className="p-3">Late</th>
            <th className="p-3">Rating</th>
          </tr>
        </thead>
        <tbody>
          {d.team.map((m) => (
            <tr key={m.user_id} className="border-t border-border/60">
              <td className="p-3 font-semibold">
                {m.name}
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  {m.role}
                  {!m.active && ", inactive"}
                </span>
              </td>
              <td className="p-3">{m.checking}</td>
              <td className="p-3">{m.in_review}</td>
              <td className="p-3">{m.done_week}</td>
              <td className="p-3">{m.done}</td>
              <td className={`p-3 ${m.late ? "font-bold text-red-700" : ""}`}>{m.late}</td>
              <td className="p-3 whitespace-nowrap">
                <RatingText r={m.rating} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Copies with a chat: unseen student messages first. Opening one reads it.
function Inbox({ items }: { items: InboxItem[] }) {
  if (!items.length)
    return (
      <p className="text-sm text-muted-foreground">
        No messages yet. Students can write about their copies from sending until {CHAT_DAYS} days
        after they come back.
      </p>
    );
  return (
    <ul className="space-y-2">
      {items.map((i) => (
        <li
          key={i.copy_id}
          className="space-y-2 rounded-2xl border border-border/60 bg-white/80 p-3 dark:bg-black/30"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <MessageCircle className="h-4 w-4 text-teal-700" />
            <span className="font-mono text-sm font-bold">{i.code}</span>
            <span className="min-w-0 flex-1 truncate text-sm">
              {i.student}
              {i.title ? ` · ${i.title}` : ""}
            </span>
            {i.unread > 0 && (
              <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">
                {i.unread} new
              </span>
            )}
            <span className="text-xs text-muted-foreground">{when(i.last_at)}</span>
          </div>
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {i.last_side === "student" ? "Student: " : "Team: "}
            {i.last_body}
          </p>
          <ChatBox copyId={i.copy_id} staff unread={i.unread} />
        </li>
      ))}
    </ul>
  );
}
