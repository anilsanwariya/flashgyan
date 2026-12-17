// The student's answer writing desk: today's questions, sending an answer or a
// full answer sheet, and their copies.
import { ReevalBox } from "@/components/aw-reeval";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, FileText, Loader2, Paperclip, Send, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getMyCopyUrl, getStudentDesk, startCopy, submitCopy } from "@/lib/aw-copies.functions";
import { COPY_STATUS_TEXT, MAX_COPY_PAGES } from "@/lib/aw-copies";
import { MAX_QUESTIONS_PER_FILE, WHOLE_PAPER, chatOpen } from "@/lib/aw-copy-rules";
import { ChatBox, RatingBox } from "@/components/aw-copy-chat";
import { RemindersSwitch } from "@/components/aw-reminders";
import { getMyModelAnswers } from "@/lib/aw-model.functions";
import type { StudentModel } from "@/lib/aw-model.server";
import { ProgressPanel } from "@/components/aw-progress";
import { ModelAnswer } from "@/components/aw-model-answer";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const dayText = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
const shortDay = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

type Target =
  | { kind: "daily"; question_id?: string }
  | { kind: "paper"; title: string }
  | { kind: "test"; test_id: string };

type SubjectOption = { paper: string; subject: string };

export function AnswerDesk() {
  const desk = useQuery({ queryKey: ["aw-desk"], queryFn: () => getStudentDesk() });
  const models = useQuery({ queryKey: ["aw-models"], queryFn: () => getMyModelAnswers() });
  const [paperTitle, setPaperTitle] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  if (desk.isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;
  if (desk.error) return <p className="text-sm text-destructive">{errText(desk.error)}</p>;
  const d = desk.data;
  if (!d?.ready) {
    return (
      <p className="text-sm text-muted-foreground">
        Daily questions and uploads open here soon. We'll tell you on Telegram when they start.
      </p>
    );
  }

  const modelOf = new Map((models.data?.models ?? []).map((m) => [m.question_id, m.model]));
  const todayIds = new Set(d.questions.map((q) => q.id));
  const past = (models.data?.models ?? []).filter((m) => !todayIds.has(m.question_id));

  return (
    <div className="space-y-6">
      {d.daily_allowance > 0 && (
        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-extrabold">Daily answers · {dayText(d.today)}</h3>
            <span className="text-sm text-muted-foreground">
              {d.daily_left} of {d.daily_allowance} answer{d.daily_allowance === 1 ? "" : "s"} left
              today
            </span>
          </div>
          {d.subjects.length > 0 && (
            <div className="mt-3 rounded-2xl border border-border/60 bg-white/70 p-4 dark:bg-black/20">
              <h4 className="font-semibold">Send answers to any questions</h4>
              <p className="mt-1 text-sm text-muted-foreground">
                Ours below, a book's, or your own. Add a photo per question or one PDF of several,
                and say how many questions each file has. Each question uses one of today's answers.
              </p>
              {open === "own" ? (
                <Uploader
                  target={{ kind: "daily" }}
                  subjects={d.subjects}
                  countLeft={d.daily_left}
                  onDone={() => setOpen(null)}
                />
              ) : (
                <button
                  type="button"
                  disabled={d.daily_left <= 0}
                  onClick={() => setOpen("own")}
                  className="mt-3 h-10 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white disabled:opacity-50"
                >
                  {d.daily_left <= 0 ? "Today's answers are used" : "Send answers"}
                </button>
              )}
            </div>
          )}
          {d.questions.length > 0 && (
            <h4 className="mt-4 font-semibold">
              {d.subjects.length > 0 ? "Today's questions from us" : "Today's questions"}
            </h4>
          )}
          {d.questions.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              {d.subjects.length > 0
                ? "Our questions for today aren't up yet. You can still send answers to your own."
                : "Today's questions aren't up yet. Check back later today."}
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {d.questions.map((q, i) => {
                const sent = q.copy && q.copy.status !== "draft";
                return (
                  <li
                    key={q.id}
                    className="rounded-2xl border border-border/60 bg-white/70 dark:bg-black/20 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold uppercase tracking-wider text-teal-700">
                          Question {i + 1} · {q.marks} marks
                          {q.word_limit ? ` · ${q.word_limit} words` : ""}
                        </div>
                        {q.title && <h4 className="mt-1 font-semibold">{q.title}</h4>}
                        {q.body && <p className="mt-1 whitespace-pre-wrap text-sm">{q.body}</p>}
                        {q.file_url && (
                          <a
                            href={q.file_url}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-teal-700"
                          >
                            <FileText className="h-4 w-4" /> Open the question
                          </a>
                        )}
                      </div>
                      {sent && (
                        <span className="shrink-0 rounded-full bg-teal-50 dark:bg-teal-950/40 px-2.5 py-1 text-xs font-semibold text-teal-800 dark:text-teal-200">
                          Sent · {q.copy!.code}
                        </span>
                      )}
                    </div>
                    {sent && modelOf.has(q.id) && (
                      <div className="mt-3">
                        <ModelAnswer m={modelOf.get(q.id)!} />
                      </div>
                    )}
                    {!sent &&
                      (open === q.id ? (
                        <Uploader
                          target={{ kind: "daily", question_id: q.id }}
                          subjects={d.subjects}
                          onDone={() => setOpen(null)}
                        />
                      ) : (
                        <button
                          type="button"
                          disabled={d.daily_left <= 0}
                          onClick={() => setOpen(q.id)}
                          className="mt-3 h-10 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white disabled:opacity-50"
                        >
                          {d.daily_left <= 0 ? "Today's answers are used" : "Answer this"}
                        </button>
                      ))}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {d.paper_credits > 0 && (
        <section className="rounded-2xl border border-border/60 bg-white/70 dark:bg-black/20 p-4">
          <h3 className="font-extrabold">Send a full answer sheet</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            From any coaching's test series. You have {d.paper_credits} check
            {d.paper_credits === 1 ? "" : "s"} left; one is used when you send.
          </p>
          <input
            value={paperTitle}
            onChange={(e) => setPaperTitle(e.target.value)}
            placeholder="Test series and paper, e.g. ABC Test 4 – Paper II"
            className="mt-3 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"
          />
          {open === "paper" ? (
            <Uploader
              target={{ kind: "paper", title: paperTitle }}
              subjects={d.subjects}
              wholePaper
              onDone={() => {
                setOpen(null);
                setPaperTitle("");
              }}
            />
          ) : (
            <button
              type="button"
              disabled={paperTitle.trim().length < 2}
              onClick={() => setOpen("paper")}
              className="mt-3 h-10 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white disabled:opacity-50"
            >
              Add the pages
            </button>
          )}
        </section>
      )}

      <RemindersSwitch />
      <PastModels models={past} />
      <ProgressPanel copies={d.copies} subjects={d.subjects} />
      <MyCopies copies={d.copies} extras={d.extras_ready} />
    </div>
  );
}

// Joins the photos or PDF into the copy and sends it; also used for test
// series answer sheets. With `subjects` it asks for the paper and subject; with
// `countLeft` (answers to the student's own questions) each file says how many
// questions it holds, and each question uses one of today's answers.
export function Uploader({
  target,
  onDone,
  subjects = [],
  wholePaper = false,
  countLeft,
}: {
  target: Target;
  onDone: () => void;
  subjects?: SubjectOption[];
  wholePaper?: boolean;
  countLeft?: number;
}) {
  const qc = useQueryClient();
  const [files, setFiles] = useState<{ file: File; questions: number }[]>([]);
  const [paper, setPaper] = useState("");
  const [subject, setSubject] = useState("");
  const [step, setStep] = useState("");
  const counting = countLeft !== undefined;
  const asks = subjects.length > 0 && target.kind !== "test";
  const papers = [...new Set(subjects.map((x) => x.paper))];
  const paperSubjects = subjects.filter((x) => x.paper === paper).map((x) => x.subject);
  const total = files.reduce((n, f) => n + f.questions, 0);
  const countProblem = !counting
    ? null
    : files.length && files[0].questions < 1
      ? "The first file must start a question."
      : total > countLeft
        ? `That's ${total} questions; you have ${countLeft} left today.`
        : null;
  const ready = files.length > 0 && (!asks || (paper && subject)) && !countProblem;

  function move(i: number, by: number) {
    const next = [...files];
    const [f] = next.splice(i, 1);
    next.splice(i + by, 0, f);
    setFiles(next);
  }

  async function send() {
    try {
      setStep("Getting your copy code…");
      const data = target.kind === "test" || !asks ? target : { ...target, paper, subject };
      const started = await startCopy({ data });
      setStep(`Making ${started.code}.pdf…`);
      const { buildCopyPdf } = await import("@/lib/aw-pdf");
      const pdf = await buildCopyPdf(
        files.map((f) => f.file),
        started.code,
      );
      setStep("Uploading…");
      const { error } = await supabase.storage
        .from("aw-copies")
        .uploadToSignedUrl(
          started.upload.path,
          started.upload.token,
          new Blob([pdf.bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }),
          {
            contentType: "application/pdf",
          },
        );
      if (error) throw new Error(error.message);
      setStep("Sending…");
      await submitCopy({
        data: {
          copy_id: started.copy_id,
          ...(counting
            ? {
                parts: files.map((f, i) => ({
                  pages: pdf.filePages[i],
                  questions: f.questions,
                })),
              }
            : {}),
        },
      });
      toast.success(`Sent as ${started.code}. You'll be told when it's checked.`);
      await qc.invalidateQueries({ queryKey: ["aw-desk"] });
      await qc.invalidateQueries({ queryKey: ["aw-models"] });
      await qc.invalidateQueries({ queryKey: ["aw-mine"] });
      await qc.invalidateQueries({ queryKey: ["aw-series-mine"] });
      onDone();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setStep("");
    }
  }

  const selectClass = "h-10 w-full rounded-xl border border-input bg-background px-2 text-sm";
  return (
    <div className="mt-3 space-y-3 rounded-xl border border-dashed border-teal-300 p-3">
      {asks && (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs font-semibold">
            Paper
            <select
              value={paper}
              onChange={(e) => {
                setPaper(e.target.value);
                setSubject("");
              }}
              className={`mt-1 ${selectClass}`}
            >
              <option value="">Choose the paper</option>
              {papers.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold">
            Subject
            <select
              value={subject}
              disabled={!paper}
              onChange={(e) => setSubject(e.target.value)}
              className={`mt-1 ${selectClass}`}
            >
              <option value="">Choose the subject</option>
              {wholePaper && <option value={WHOLE_PAPER}>{WHOLE_PAPER}</option>}
              {paperSubjects.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {counting
          ? `Photos or PDFs in order (up to ${MAX_COPY_PAGES} pages in all). For each file, pick how many questions it has, or "continues" if it carries on the answer before it.`
          : `Photos of each page in order, or one PDF (up to ${MAX_COPY_PAGES} pages).`}{" "}
        Every page gets your copy's code.
      </p>
      <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border bg-background px-3 text-sm font-semibold">
        <Paperclip className="h-4 w-4" /> Add photos or PDF
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="sr-only"
          onChange={(e) => {
            const added = Array.from(e.target.files ?? []).map((file) => ({ file, questions: 1 }));
            setFiles([...files, ...added]);
            e.target.value = "";
          }}
        />
      </label>
      {files.length > 0 && (
        <ol className="space-y-1.5 text-sm">
          {files.map((f, i) => (
            <li key={`${f.file.name}-${i}`} className="flex flex-wrap items-center gap-2">
              <span className="w-5 text-right text-muted-foreground">{i + 1}.</span>
              <span className="min-w-0 flex-1 truncate">{f.file.name}</span>
              {counting && (
                <select
                  aria-label={`Questions in ${f.file.name}`}
                  value={f.questions}
                  onChange={(e) =>
                    setFiles(
                      files.map((g, j) =>
                        j === i ? { ...g, questions: Number(e.target.value) } : g,
                      ),
                    )
                  }
                  className="h-8 rounded-lg border border-input bg-background px-1.5 text-xs"
                >
                  {i > 0 && <option value={0}>Continues</option>}
                  {Array.from({ length: MAX_QUESTIONS_PER_FILE }, (_, k) => k + 1).map((n) => (
                    <option key={n} value={n}>
                      {n} question{n === 1 ? "" : "s"}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                aria-label="Move up"
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Move down"
                disabled={i === files.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Remove"
                onClick={() => setFiles(files.filter((_, j) => j !== i))}
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ol>
      )}
      {counting && files.length > 0 && (
        <p
          className={`text-sm font-semibold ${countProblem ? "text-destructive" : "text-teal-800 dark:text-teal-200"}`}
        >
          {countProblem ??
            `${total} question${total === 1 ? "" : "s"}: uses ${total} of your ${countLeft} answers left today.`}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!ready || Boolean(step)}
          onClick={() => void send()}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white disabled:opacity-50"
        >
          {step ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {step || "Send"}
        </button>
        <button
          type="button"
          disabled={Boolean(step)}
          onClick={onDone}
          className="h-10 px-3 text-sm"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// Model answers to earlier days' questions (the last 30 days), newest first.
function PastModels({ models }: { models: StudentModel[] }) {
  const [all, setAll] = useState(false);
  if (!models.length) return null;
  const shown = all ? models : models.slice(0, 5);
  return (
    <section>
      <h3 className="font-extrabold">Model answers</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        For earlier days' questions, whether you answered them or not. Compare with your copy.
      </p>
      <ul className="mt-2 space-y-2">
        {shown.map((m) => (
          <li
            key={m.question_id}
            className="space-y-2 rounded-2xl border border-border/60 bg-white/70 p-3 dark:bg-black/20"
          >
            <div className="text-xs font-bold uppercase tracking-wider text-teal-700">
              {shortDay(m.day)} · {m.marks} marks
              {m.copy_code ? ` · you sent ${m.copy_code}` : " · not answered"}
            </div>
            {m.title && <p className="font-semibold">{m.title}</p>}
            {m.body && <p className="line-clamp-3 whitespace-pre-wrap text-sm">{m.body}</p>}
            <ModelAnswer m={m.model} />
          </li>
        ))}
      </ul>
      {models.length > 5 && (
        <button
          type="button"
          onClick={() => setAll((a) => !a)}
          className="mt-2 text-sm font-semibold text-teal-700"
        >
          {all ? "Show fewer" : `Show all ${models.length}`}
        </button>
      )}
    </section>
  );
}

function MyCopies({
  copies,
  extras,
}: {
  copies: Awaited<ReturnType<typeof getStudentDesk>>["copies"];
  // Chats and ratings are switched on.
  extras: boolean;
}) {
  if (!copies.length) return null;
  async function open(id: string, which: "answer" | "checked") {
    try {
      const { url } = await getMyCopyUrl({ data: { copy_id: id, which } });
      window.open(url, "_blank", "noopener");
    } catch (e) {
      toast.error(errText(e));
    }
  }
  return (
    <section>
      <h3 className="font-extrabold">Your copies</h3>
      <ul className="mt-2 divide-y divide-border/60 rounded-2xl border border-border/60 bg-white/70 dark:bg-black/20">
        {copies.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm">
            <span className="font-mono text-xs font-bold">{c.code}</span>
            <span className="min-w-0 flex-1 truncate">
              {c.kind !== "daily" ? c.title : (c.question_title ?? (c.title || "Daily answer"))}
              {(c.paper || c.question_count > 1) && (
                <span className="block truncate text-xs text-muted-foreground">
                  {[
                    c.paper && c.subject ? `${c.paper} · ${c.subject}` : c.paper,
                    c.kind === "daily" && c.question_count > 1
                      ? `${c.question_count} questions`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              )}
            </span>
            <span className="text-xs text-muted-foreground">
              {c.status === "checked" && c.marks !== null
                ? `${c.marks}/${c.max_marks ?? "?"} marks`
                : COPY_STATUS_TEXT[c.status]}
            </span>
            <button
              type="button"
              className="text-xs font-semibold text-teal-700"
              onClick={() => void open(c.id, "answer")}
            >
              My answer
            </button>
            {c.status === "checked" && (
              <button
                type="button"
                className="text-xs font-semibold text-teal-700"
                onClick={() => void open(c.id, "checked")}
              >
                Checked copy
              </button>
            )}
            {c.status === "checked" && c.feedback && (
              <p className="basis-full whitespace-pre-wrap rounded-xl bg-teal-50 p-2 text-sm dark:bg-teal-950/40">
                {c.feedback}
              </p>
            )}
            {extras && c.status === "checked" && <RatingBox copy={c} />}
            {c.status === "checked" && <ReevalBox copyId={c.id} code={c.code} />}
            {extras && (chatOpen(c) || c.unread > 0) && (
              <div className="basis-full">
                <ChatBox copyId={c.id} unread={c.unread} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
