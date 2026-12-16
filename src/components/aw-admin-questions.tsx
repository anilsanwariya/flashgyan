// Admin → Mains answer writing: each day's questions, and the copies students sent.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileText, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  adminDeleteQuestion,
  adminGetCopies,
  adminGetCopyUrl,
  adminGetQuestions,
  adminQuestionUploadUrl,
  adminSaveQuestion,
} from "@/lib/aw-copies.functions";
import { COPY_STATUS_TEXT, istDay, type CopyStatus } from "@/lib/aw-copies";
import type { QuestionView } from "@/lib/aw-copies.server";
import type { Plan } from "@/lib/aw-plans.server";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dayText = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

function MigrationNotice() {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-sm">
      Run the migration <code>20261231110000_answer_writing_copies.sql</code> in Lovable's SQL
      editor to start posting questions and receiving copies.
    </div>
  );
}

// ---------- Questions ----------

type Draft = {
  id?: string;
  day: string;
  title: string;
  body: string;
  file_path: string | null;
  file_type: "pdf" | "image" | null;
  file_url?: string | null;
  marks: number;
  word_limit: number | null;
  plan_ids: string[];
  position: number;
};

export function QuestionsSection({ plans }: { plans: Plan[] }) {
  const qc = useQueryClient();
  const today = istDay();
  const [from, setFrom] = useState(addDays(today, -7));
  const to = addDays(from, 21);
  const questions = useQuery({
    queryKey: ["aw-admin-questions", from],
    queryFn: () => adminGetQuestions({ data: { from, to } }),
  });
  const [editing, setEditing] = useState<Draft | null>(null);

  const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? "Old plan";

  async function remove(q: QuestionView) {
    if (!confirm("Delete this question?")) return;
    try {
      await adminDeleteQuestion({ data: { id: q.id } });
      toast.success("Question deleted");
      await qc.invalidateQueries({ queryKey: ["aw-admin-questions"] });
    } catch (e) {
      toast.error(errText(e));
    }
  }

  if (questions.data && !questions.data.ready) return <MigrationNotice />;
  const byDay = new Map<string, QuestionView[]>();
  for (const q of questions.data?.questions ?? []) {
    byDay.set(q.day, [...(byDay.get(q.day) ?? []), q]);
  }

  return (
    <div className="space-y-4">
      {editing ? (
        <QuestionForm draft={editing} plans={plans} onDone={() => setEditing(null)} />
      ) : (
        <Button
          onClick={() =>
            setEditing({
              day: today,
              title: "",
              body: "",
              file_path: null,
              file_type: null,
              marks: 10,
              word_limit: 150,
              plan_ids: [],
              position: byDay.get(today)?.length ?? 0,
            })
          }
        >
          <Plus className="h-4 w-4 mr-1" /> New question
        </Button>
      )}

      <div className="flex items-center gap-2 text-sm">
        <Button size="sm" variant="outline" onClick={() => setFrom(addDays(from, -21))}>
          Earlier
        </Button>
        <span className="text-muted-foreground">
          {dayText(from)} – {dayText(to)}
        </span>
        <Button size="sm" variant="outline" onClick={() => setFrom(addDays(from, 21))}>
          Later
        </Button>
      </div>

      {questions.isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : questions.error ? (
        <p className="text-sm text-destructive">{errText(questions.error)}</p>
      ) : byDay.size === 0 ? (
        <p className="text-sm text-muted-foreground">No questions in these days.</p>
      ) : (
        [...byDay.entries()].map(([day, qs]) => (
          <section key={day} className="space-y-2">
            <h3 className="font-semibold">
              {dayText(day)}
              {day === today && <span className="ml-2 text-xs text-emerald-700">Today</span>}
            </h3>
            {qs.map((q) => (
              <div key={q.id} className="rounded-xl border border-border bg-card p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">
                      {q.marks} marks{q.word_limit ? ` · ${q.word_limit} words` : ""} ·{" "}
                      {q.plan_ids.length ? q.plan_ids.map(planName).join(", ") : "All plans"}
                    </div>
                    {q.title && <div className="font-medium">{q.title}</div>}
                    {q.body && <p className="line-clamp-3 whitespace-pre-wrap text-sm">{q.body}</p>}
                    {q.file_url && (
                      <a
                        href={q.file_url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 text-sm text-primary"
                      >
                        <FileText className="h-4 w-4" /> Attached{" "}
                        {q.file_type === "pdf" ? "PDF" : "photo"}
                      </a>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Edit"
                      onClick={() =>
                        setEditing({ ...q, file_type: q.file_type as Draft["file_type"] })
                      }
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Delete"
                      onClick={() => void remove(q)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </section>
        ))
      )}
    </div>
  );
}

function QuestionForm({
  draft,
  plans,
  onDone,
}: {
  draft: Draft;
  plans: Plan[];
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [q, setQ] = useState<Draft>(draft);
  const [busy, setBusy] = useState("");
  const dailyPlans = plans.filter((p) => p.daily_answers > 0);

  async function attach(file: File) {
    const ext =
      file.type === "application/pdf"
        ? "pdf"
        : file.type === "image/png"
          ? "png"
          : file.type === "image/webp"
            ? "webp"
            : file.type === "image/jpeg"
              ? "jpg"
              : null;
    if (!ext) return toast.error("Attach a PDF, JPG, PNG or WebP file.");
    if (file.size > 15 * 1024 * 1024) return toast.error("Keep the file under 15 MB.");
    setBusy("Uploading…");
    try {
      const up = await adminQuestionUploadUrl({ data: { ext } });
      const { error } = await supabase.storage
        .from("aw-copies")
        .uploadToSignedUrl(up.path, up.token, file, { contentType: file.type });
      if (error) throw new Error(error.message);
      setQ({
        ...q,
        file_path: up.path,
        file_type: ext === "pdf" ? "pdf" : "image",
        file_url: null,
      });
      toast.success("Attached");
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy("");
    }
  }

  async function save() {
    setBusy("Saving…");
    try {
      await adminSaveQuestion({
        data: {
          ...(q.id ? { id: q.id } : {}),
          day: q.day,
          title: q.title,
          body: q.body,
          file_path: q.file_path,
          file_type: q.file_type,
          marks: q.marks,
          word_limit: q.word_limit,
          plan_ids: q.plan_ids,
          position: q.position,
        },
      });
      toast.success("Question saved");
      await qc.invalidateQueries({ queryKey: ["aw-admin-questions"] });
      onDone();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy("");
    }
  }

  const togglePlan = (id: string) =>
    setQ({
      ...q,
      plan_ids: q.plan_ids.includes(id) ? q.plan_ids.filter((p) => p !== id) : [...q.plan_ids, id],
    });

  return (
    <div className="rounded-2xl border border-border bg-card p-4 space-y-4">
      <h3 className="font-semibold">{q.id ? "Edit question" : "New question"}</h3>
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor="awq-day">Day (India time)</Label>
          <Input
            id="awq-day"
            type="date"
            value={q.day}
            onChange={(e) => setQ({ ...q, day: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="awq-marks">Marks</Label>
          <Input
            id="awq-marks"
            type="number"
            min={1}
            value={q.marks}
            onChange={(e) =>
              setQ({ ...q, marks: Math.max(1, Math.round(Number(e.target.value) || 1)) })
            }
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="awq-words">Word limit</Label>
          <Input
            id="awq-words"
            type="number"
            min={0}
            value={q.word_limit ?? ""}
            placeholder="None"
            onChange={(e) =>
              setQ({
                ...q,
                word_limit: e.target.value
                  ? Math.max(10, Math.round(Number(e.target.value)))
                  : null,
              })
            }
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="awq-pos">Order that day</Label>
          <Input
            id="awq-pos"
            type="number"
            min={0}
            value={q.position}
            onChange={(e) =>
              setQ({ ...q, position: Math.max(0, Math.round(Number(e.target.value) || 0)) })
            }
          />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="awq-title">Short title (optional)</Label>
        <Input
          id="awq-title"
          value={q.title}
          onChange={(e) => setQ({ ...q, title: e.target.value })}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="awq-body">Question</Label>
        <Textarea
          id="awq-body"
          rows={4}
          value={q.body}
          onChange={(e) => setQ({ ...q, body: e.target.value })}
          placeholder="Type the question, or attach a photo or PDF below"
        />
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input px-3">
          <FileText className="h-4 w-4" />{" "}
          {q.file_path ? "Replace photo or PDF" : "Attach photo or PDF"}
          <input
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void attach(f);
            }}
          />
        </label>
        {q.file_path && (
          <>
            <span className="text-muted-foreground">
              {q.file_type === "pdf" ? "PDF" : "Photo"} attached
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setQ({ ...q, file_path: null, file_type: null })}
            >
              Remove
            </Button>
          </>
        )}
      </div>
      <div className="space-y-2">
        <Label>Plans that get it</Label>
        <p className="text-xs text-muted-foreground">None ticked: every plan with daily answers.</p>
        <div className="flex flex-wrap gap-2">
          {dailyPlans.map((p) => (
            <label
              key={p.id}
              className="inline-flex items-center gap-2 rounded-md border border-input px-3 py-1.5 text-sm"
            >
              <input
                type="checkbox"
                checked={q.plan_ids.includes(p.id)}
                onChange={() => togglePlan(p.id)}
              />
              {p.name}
            </label>
          ))}
          {dailyPlans.length === 0 && (
            <span className="text-sm text-muted-foreground">No plans with daily answers yet.</span>
          )}
        </div>
      </div>
      <div className="flex gap-2">
        <Button disabled={Boolean(busy)} onClick={() => void save()}>
          {busy && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
          {busy || "Save"}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

// ---------- Copies ----------

const COPY_FILTERS: (CopyStatus | "all")[] = [
  "all",
  "submitted",
  "checking",
  "review",
  "checked",
  "rejected",
];

export function CopiesSection() {
  const [status, setStatus] = useState<CopyStatus | "all">("all");
  const copies = useQuery({
    queryKey: ["aw-admin-copies", status],
    queryFn: () => adminGetCopies({ data: { status } }),
  });

  async function open(id: string, which: "answer" | "checked") {
    try {
      const { url } = await adminGetCopyUrl({ data: { copy_id: id, which } });
      window.open(url, "_blank", "noopener");
    } catch (e) {
      toast.error(errText(e));
    }
  }

  if (copies.data && !copies.data.ready) return <MigrationNotice />;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Evaluators and mentors check copies in their own dashboards (coming next). Here you can see
        every copy and open it.
      </p>
      <div className="flex flex-wrap gap-2">
        {COPY_FILTERS.map((f) => (
          <Button
            key={f}
            size="sm"
            variant={f === status ? "default" : "outline"}
            onClick={() => setStatus(f)}
          >
            {f === "all" ? "All" : COPY_STATUS_TEXT[f]}
          </Button>
        ))}
      </div>
      {copies.isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : copies.error ? (
        <p className="text-sm text-destructive">{errText(copies.error)}</p>
      ) : !copies.data?.copies.length ? (
        <p className="text-sm text-muted-foreground">No copies here.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="p-2">Code</th>
                <th className="p-2">Student</th>
                <th className="p-2">Answer to</th>
                <th className="p-2">Pages</th>
                <th className="p-2">Sent</th>
                <th className="p-2">Status</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {copies.data.copies.map((c) => (
                <tr key={c.id} className="border-t border-border align-top">
                  <td className="p-2 font-mono text-xs">{c.code}</td>
                  <td className="p-2">{c.student}</td>
                  <td className="p-2">
                    {c.kind === "paper"
                      ? `Full sheet: ${c.title}`
                      : c.kind === "test"
                        ? `Test: ${c.title}`
                        : (c.question_title ?? "Daily question")}
                  </td>
                  <td className="p-2">{c.pages}</td>
                  <td className="p-2 whitespace-nowrap">
                    {c.submitted_at ? new Date(c.submitted_at).toLocaleString("en-IN") : ""}
                  </td>
                  <td className="p-2">{COPY_STATUS_TEXT[c.status]}</td>
                  <td className="p-2 whitespace-nowrap">
                    <Button size="sm" variant="ghost" onClick={() => void open(c.id, "answer")}>
                      Answer
                    </Button>
                    {c.checked_path && (
                      <Button size="sm" variant="ghost" onClick={() => void open(c.id, "checked")}>
                        Checked
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
