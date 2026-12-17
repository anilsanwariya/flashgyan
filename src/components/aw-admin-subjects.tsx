// Admin → Mains answer writing → Questions: the papers and subjects students
// pick from when they send a copy.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { adminDeleteSubject, adminGetSubjects, adminSaveSubject } from "@/lib/aw-copies.functions";
import type { Subject } from "@/lib/aw-copy-extras.server";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const KEY = ["aw-admin-subjects"];

type Draft = Omit<Subject, "id"> & { id?: string };

export function SubjectsEditor() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: () => adminGetSubjects() });
  const [editing, setEditing] = useState<Draft | null>(null);

  async function remove(s: Subject) {
    if (!confirm(`Delete ${s.paper} · ${s.subject}? Copies already sent keep it.`)) return;
    try {
      await adminDeleteSubject({ data: { id: s.id } });
      toast.success("Subject deleted");
      await qc.invalidateQueries({ queryKey: KEY });
    } catch (e) {
      toast.error(errText(e));
    }
  }

  const subjects = q.data?.subjects ?? [];
  const byPaper = new Map<string, Subject[]>();
  for (const s of subjects) byPaper.set(s.paper, [...(byPaper.get(s.paper) ?? []), s]);
  const nextPosition = subjects.reduce((n, s) => Math.max(n, s.position), 0) + 1;

  return (
    <section className="space-y-3 rounded-2xl border border-border p-4">
      <div>
        <h3 className="font-semibold">Papers and subjects</h3>
        <p className="text-sm text-muted-foreground">
          Students pick one when they send daily answers or a full answer sheet. Switch one off to
          hide it; copies already sent keep their paper and subject.
        </p>
      </div>
      {q.isLoading && <Loader2 className="h-5 w-5 animate-spin" />}
      {q.error && <p className="text-sm text-destructive">{errText(q.error)}</p>}
      {q.data && !q.data.ready && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
          Run the 20261231210000_answer_writing_subjects_chat_ratings migration to edit papers and
          subjects.
        </p>
      )}
      {q.data?.ready && (
        <>
          {[...byPaper].map(([paper, list]) => (
            <div key={paper}>
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {paper}
              </div>
              <ul className="mt-1 divide-y divide-border rounded-xl border border-border">
                {list.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 p-2 text-sm">
                    <span className={`min-w-0 flex-1 ${s.active ? "" : "text-muted-foreground"}`}>
                      {s.subject}
                      {!s.active && " (hidden)"}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Edit ${s.subject}`}
                      onClick={() => setEditing(s)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete ${s.subject}`}
                      onClick={() => void remove(s)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {editing ? (
            <SubjectForm
              draft={editing}
              papers={[...byPaper.keys()]}
              onDone={() => setEditing(null)}
            />
          ) : (
            <Button
              variant="outline"
              onClick={() =>
                setEditing({ paper: "", subject: "", position: nextPosition, active: true })
              }
            >
              <Plus className="h-4 w-4" /> Add a subject
            </Button>
          )}
        </>
      )}
    </section>
  );
}

function SubjectForm({
  draft,
  papers,
  onDone,
}: {
  draft: Draft;
  papers: string[];
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [d, setD] = useState(draft);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await adminSaveSubject({ data: d });
      toast.success("Saved");
      await qc.invalidateQueries({ queryKey: KEY });
      onDone();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2">
      <div className="space-y-1">
        <Label htmlFor="aw-subject-paper">Paper</Label>
        <Input
          id="aw-subject-paper"
          list="aw-subject-papers"
          value={d.paper}
          maxLength={80}
          placeholder="e.g. Paper II"
          onChange={(e) => setD({ ...d, paper: e.target.value })}
        />
        <datalist id="aw-subject-papers">
          {papers.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </div>
      <div className="space-y-1">
        <Label htmlFor="aw-subject-name">Subject</Label>
        <Input
          id="aw-subject-name"
          value={d.subject}
          maxLength={120}
          onChange={(e) => setD({ ...d, subject: e.target.value })}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="aw-subject-position">Order</Label>
        <Input
          id="aw-subject-position"
          type="number"
          min={0}
          value={d.position}
          onChange={(e) => setD({ ...d, position: Math.max(0, Number(e.target.value) || 0) })}
        />
      </div>
      <label className="flex items-center gap-2 self-end text-sm">
        <Switch checked={d.active} onCheckedChange={(v) => setD({ ...d, active: v })} />
        Students can pick it
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <Button disabled={busy || !d.paper.trim() || !d.subject.trim()} onClick={() => void save()}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
