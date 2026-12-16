// Admin → Mains answer writing → Test series: series sold on their own
// (price, validity, on sale), their tests (paper, opening time, deadline,
// marks, model answers, discussion), giving a series by hand, and how many
// answer sheets each test got and how they scored.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileText, Gift, Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import {
  adminDeleteSeries,
  adminDeleteTest,
  adminGetSeries,
  adminSaveSeries,
  adminSaveTest,
  adminTestUploadUrl,
} from "@/lib/aw-series.functions";
import { adminGrantPlan } from "@/lib/aw-plans.functions";
import type { AdminSeries } from "@/lib/aw-series.server";
import { isoToIstInput, istInputToIso, istText } from "@/lib/aw-series";

const KEY = ["aw-admin-series"];
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

type SeriesDraft = {
  id?: string;
  name: string;
  description: string;
  price: string;
  validity_days: number;
  on_sale: boolean;
  ai_precheck: boolean;
  ai_audit: boolean;
  position: number;
};

export function SeriesSection() {
  const series = useQuery({ queryKey: KEY, queryFn: () => adminGetSeries() });
  const [editing, setEditing] = useState<SeriesDraft | null>(null);

  if (series.isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;
  if (series.error) return <p className="text-sm text-destructive">{errText(series.error)}</p>;
  if (!series.data?.ready) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
        Run the migration <code>20261231160000_answer_writing_test_series.sql</code> in Lovable's
        SQL editor (after <code>20261231150000_answer_writing_audit.sql</code>) to start test
        series.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Each series is bought on its own with Razorpay, like a plan, and shows in Sales. Students
        download each test's paper when it opens and send their answer sheet by the deadline (30
        minutes' grace for an upload started in time); evaluators check it like any copy, with the
        test's marks. After the deadline, students see their rank and percentile, the model answers
        and the discussion link.
      </p>
      {editing ? (
        <SeriesForm initial={editing} onDone={() => setEditing(null)} />
      ) : (
        <Button
          onClick={() =>
            setEditing({
              name: "",
              description: "",
              price: "1999",
              validity_days: 180,
              on_sale: false,
              ai_precheck: true,
              ai_audit: true,
              position: series.data.series.length,
            })
          }
        >
          <Plus className="mr-1 h-4 w-4" /> New test series
        </Button>
      )}
      {series.data.series.length === 0 && !editing && (
        <p className="text-sm text-muted-foreground">No test series yet.</p>
      )}
      {series.data.series.map((s) => (
        <SeriesCard
          key={s.id}
          s={s}
          onEdit={() =>
            setEditing({
              id: s.id,
              name: s.name,
              description: s.description,
              price: String(s.price_paise / 100),
              validity_days: s.validity_days,
              on_sale: s.on_sale,
              ai_precheck: s.ai_precheck,
              ai_audit: s.ai_audit,
              position: s.position,
            })
          }
        />
      ))}
    </div>
  );
}

function SeriesForm({ initial, onDone }: { initial: SeriesDraft; onDone: () => void }) {
  const qc = useQueryClient();
  const [d, setD] = useState(initial);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const price_paise = Math.round(Number(d.price) * 100);
      if (!Number.isFinite(price_paise) || price_paise < 100)
        throw new Error("Price must be at least ₹1");
      await adminSaveSeries({
        data: {
          ...(d.id ? { id: d.id } : {}),
          name: d.name,
          description: d.description,
          price_paise,
          validity_days: d.validity_days,
          on_sale: d.on_sale,
          ai_precheck: d.ai_precheck,
          ai_audit: d.ai_audit,
          position: d.position,
        },
      });
      toast.success("Test series saved");
      await qc.invalidateQueries({ queryKey: KEY });
      onDone();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-4">
      <h3 className="font-semibold">{d.id ? "Edit test series" : "New test series"}</h3>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="ts-name">Name</Label>
          <Input
            id="ts-name"
            value={d.name}
            placeholder="RAS Mains 2027 Test Series"
            onChange={(e) => setD({ ...d, name: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ts-price">Price in ₹ (GST included)</Label>
          <Input
            id="ts-price"
            inputMode="decimal"
            value={d.price}
            onChange={(e) => setD({ ...d, price: e.target.value })}
          />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="ts-desc">Description</Label>
        <Textarea
          id="ts-desc"
          rows={3}
          value={d.description}
          placeholder="What it covers: papers, sectional tests, full-length tests…"
          onChange={(e) => setD({ ...d, description: e.target.value })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor="ts-days">Access for (days)</Label>
          <Input
            id="ts-days"
            type="number"
            min={1}
            max={730}
            value={d.validity_days}
            onChange={(e) => setD({ ...d, validity_days: Math.round(Number(e.target.value) || 1) })}
          />
          <p className="text-xs text-muted-foreground">From purchase; cover the last test.</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="ts-pos">Order on the page</Label>
          <Input
            id="ts-pos"
            type="number"
            min={0}
            value={d.position}
            onChange={(e) =>
              setD({ ...d, position: Math.max(0, Math.round(Number(e.target.value) || 0)) })
            }
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-5">
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={d.ai_precheck} onCheckedChange={(v) => setD({ ...d, ai_precheck: v })} />{" "}
          AI pre-check for evaluators
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={d.ai_audit} onCheckedChange={(v) => setD({ ...d, ai_audit: v })} /> AI
          audit of checked copies
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={d.on_sale} onCheckedChange={(v) => setD({ ...d, on_sale: v })} /> On sale
        </label>
      </div>
      <div className="flex gap-2">
        <Button disabled={saving} onClick={() => void save()}>
          {saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Save
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

type TestDraft = {
  id?: string;
  title: string;
  instructions: string;
  max_marks: number;
  opens: string;
  due: string;
  paper_path: string | null;
  model_answer_path: string | null;
  discussion_url: string;
  position: number;
};

function SeriesCard({ s, onEdit }: { s: AdminSeries; onEdit: () => void }) {
  const qc = useQueryClient();
  const [test, setTest] = useState<TestDraft | null>(null);
  const [giving, setGiving] = useState(false);
  const [student, setStudent] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!window.confirm(`Delete ${s.name}? If anyone bought it, it's taken off sale instead.`))
      return;
    try {
      const { result } = await adminDeleteSeries({ data: { id: s.id } });
      toast.success(result === "deleted" ? "Deleted" : "Students have it, so it's off sale now");
      await qc.invalidateQueries({ queryKey: KEY });
    } catch (e) {
      toast.error(errText(e));
    }
  }

  async function give() {
    setBusy(true);
    try {
      const r = await adminGrantPlan({ data: { student, plan_id: s.plan_id, note } });
      toast.success(`${s.name} given to ${r.student}`);
      setGiving(false);
      setStudent("");
      setNote("");
      await qc.invalidateQueries({ queryKey: KEY });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function removeTest(id: string, title: string) {
    if (!window.confirm(`Delete the test "${title}"?`)) return;
    try {
      await adminDeleteTest({ data: { id } });
      toast.success("Test deleted");
      await qc.invalidateQueries({ queryKey: KEY });
    } catch (e) {
      toast.error(errText(e));
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-bold">{s.name}</h3>
          <p className="text-sm text-muted-foreground">
            {rupees(s.price_paise)} · {s.validity_days} days · {s.buyers} student
            {s.buyers === 1 ? "" : "s"} ·{" "}
            <span className={s.on_sale ? "font-semibold text-teal-700" : ""}>
              {s.on_sale ? "On sale" : "Not on sale"}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" onClick={() => setGiving(!giving)}>
            <Gift className="mr-1 h-4 w-4" /> Give
          </Button>
          <Button size="sm" variant="outline" onClick={onEdit}>
            <Pencil className="mr-1 h-4 w-4" /> Edit
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void remove()} aria-label="Delete">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {giving && (
        <div className="grid gap-2 rounded-xl bg-muted/40 p-3 md:grid-cols-[1fr_1fr_auto]">
          <Input
            placeholder="Email, Telegram @username or id"
            value={student}
            onChange={(e) => setStudent(e.target.value)}
          />
          <Input
            placeholder="Note (paid elsewhere, scholarship…)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button disabled={busy || student.trim().length < 2} onClick={() => void give()}>
            {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Give series
          </Button>
        </div>
      )}

      {s.tests.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {s.tests.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3 text-sm">
              <div className="min-w-[14rem] flex-1">
                <div className="font-semibold">{t.title}</div>
                <div className="text-xs text-muted-foreground">
                  Opens {istText(t.opens_at)} · due {istText(t.due_at)} · {t.max_marks} marks
                </div>
                <div className="text-xs text-muted-foreground">
                  {t.sent} sent · {t.checked} checked
                  {t.average !== null && ` · average ${t.average}`}
                  {!t.paper_path && " · no paper yet"}
                </div>
              </div>
              <div className="flex items-center gap-3">
                {t.paper_url && (
                  <a
                    href={t.paper_url}
                    target="_blank"
                    rel="noopener"
                    className="text-xs font-semibold text-teal-700"
                  >
                    Paper
                  </a>
                )}
                {t.model_answer_url && (
                  <a
                    href={t.model_answer_url}
                    target="_blank"
                    rel="noopener"
                    className="text-xs font-semibold text-teal-700"
                  >
                    Model answers
                  </a>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Edit test"
                  onClick={() =>
                    setTest({
                      id: t.id,
                      title: t.title,
                      instructions: t.instructions,
                      max_marks: t.max_marks,
                      opens: isoToIstInput(t.opens_at),
                      due: isoToIstInput(t.due_at),
                      paper_path: t.paper_path,
                      model_answer_path: t.model_answer_path,
                      discussion_url: t.discussion_url ?? "",
                      position: t.position,
                    })
                  }
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Delete test"
                  onClick={() => void removeTest(t.id, t.title)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {test ? (
        <TestForm seriesId={s.id} initial={test} onDone={() => setTest(null)} />
      ) : (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            setTest({
              title: `Test ${s.tests.length + 1}`,
              instructions: "",
              max_marks: 200,
              opens: "",
              due: "",
              paper_path: null,
              model_answer_path: null,
              discussion_url: "",
              position: s.tests.length,
            })
          }
        >
          <Plus className="mr-1 h-4 w-4" /> Add test
        </Button>
      )}
    </section>
  );
}

async function uploadPdf(file: File): Promise<string> {
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name))
    throw new Error("Choose a PDF.");
  if (file.size > 25 * 1024 * 1024) throw new Error("The PDF is over 25 MB.");
  const up = await adminTestUploadUrl();
  const { error } = await supabase.storage
    .from("aw-copies")
    .uploadToSignedUrl(up.path, up.token, file, { contentType: "application/pdf" });
  if (error) throw new Error(error.message);
  return up.path;
}

function TestForm({
  seriesId,
  initial,
  onDone,
}: {
  seriesId: string;
  initial: TestDraft;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState("");

  async function attach(which: "paper_path" | "model_answer_path", file: File | undefined) {
    if (!file) return;
    setBusy(which);
    try {
      const path = await uploadPdf(file);
      setD((x) => ({ ...x, [which]: path }));
      toast.success(`${file.name} attached. Save the test to keep it.`);
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy("");
    }
  }

  async function save() {
    setBusy("save");
    try {
      const opens_at = istInputToIso(d.opens);
      const due_at = istInputToIso(d.due);
      if (!opens_at || !due_at) throw new Error("Set when the paper opens and the deadline.");
      await adminSaveTest({
        data: {
          ...(d.id ? { id: d.id } : {}),
          series_id: seriesId,
          title: d.title,
          instructions: d.instructions,
          max_marks: d.max_marks,
          opens_at,
          due_at,
          paper_path: d.paper_path,
          model_answer_path: d.model_answer_path,
          discussion_url: d.discussion_url.trim() || null,
          position: d.position,
        },
      });
      toast.success("Test saved");
      await qc.invalidateQueries({ queryKey: KEY });
      onDone();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy("");
    }
  }

  const fileButton = (which: "paper_path" | "model_answer_path", label: string) => (
    <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium">
      {busy === which ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : d[which] ? (
        <FileText className="h-4 w-4 text-teal-700" />
      ) : (
        <Upload className="h-4 w-4" />
      )}
      {d[which] ? `Replace ${label}` : `Upload ${label}`}
      <input
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        disabled={Boolean(busy)}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          void attach(which, f);
        }}
      />
    </label>
  );

  return (
    <div className="space-y-3 rounded-xl border border-border p-3">
      <h4 className="font-semibold">{d.id ? "Edit test" : "New test"}</h4>
      <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
        <div className="space-y-1">
          <Label htmlFor="tt-title">Title</Label>
          <Input
            id="tt-title"
            value={d.title}
            placeholder="Test 3 · Paper II (full length)"
            onChange={(e) => setD({ ...d, title: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="tt-marks">Total marks</Label>
          <Input
            id="tt-marks"
            type="number"
            min={1}
            max={1000}
            value={d.max_marks}
            onChange={(e) => setD({ ...d, max_marks: Math.round(Number(e.target.value) || 1) })}
          />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="tt-opens">Paper opens (India time)</Label>
          <Input
            id="tt-opens"
            type="datetime-local"
            value={d.opens}
            onChange={(e) => setD({ ...d, opens: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="tt-due">Answer sheet due (India time)</Label>
          <Input
            id="tt-due"
            type="datetime-local"
            value={d.due}
            onChange={(e) => setD({ ...d, due: e.target.value })}
          />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="tt-ins">Instructions for students</Label>
        <Textarea
          id="tt-ins"
          rows={2}
          value={d.instructions}
          placeholder="3 hours. Attempt all questions. Write within the word limits."
          onChange={(e) => setD({ ...d, instructions: e.target.value })}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {fileButton("paper_path", "question paper")}
        {fileButton("model_answer_path", "model answers")}
      </div>
      <div className="space-y-1">
        <Label htmlFor="tt-disc">Discussion link (shown after the deadline)</Label>
        <Input
          id="tt-disc"
          value={d.discussion_url}
          placeholder="https://youtube.com/…"
          onChange={(e) => setD({ ...d, discussion_url: e.target.value })}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Students see the paper from the opening time, and the model answers and discussion after the
        deadline.
      </p>
      <div className="flex gap-2">
        <Button disabled={Boolean(busy)} onClick={() => void save()}>
          {busy === "save" && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Save test
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
