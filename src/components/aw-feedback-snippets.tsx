// Ready-made feedback: comments an evaluator adds to a copy's feedback in one
// tap, and the editor for them. The team's comments are kept by mentors and
// the admin; each staff member can keep their own.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Settings2, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  adminDeleteFeedback,
  adminGetFeedback,
  adminSaveFeedback,
  deleteFeedbackSnippet,
  getFeedbackSnippets,
  saveFeedbackSnippet,
} from "@/lib/aw-feedback.functions";
import type { FeedbackList } from "@/lib/aw-feedback.server";
import {
  MAX_SNIPPET,
  snippetLabel,
  snippetScope,
  snippetsFor,
  type Snippet,
} from "@/lib/aw-feedback";

const STAFF_KEY = ["aw-feedback-snippets"];
const ADMIN_KEY = ["aw-admin-feedback"];
const SHOWN = 10;
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

type Draft = { id?: string; body: string; paper: string; subject: string; team: boolean };

type Api = {
  save: (d: {
    id?: string;
    body: string;
    paper: string | null;
    subject: string | null;
    team: boolean;
  }) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
};

// Above the feedback box on a copy being checked.
export function FeedbackChips({
  copy,
  onPick,
}: {
  copy: { paper: string | null; subject: string | null };
  onPick: (body: string) => void;
}) {
  const q = useQuery({ queryKey: STAFF_KEY, queryFn: () => getFeedbackSnippets() });
  const [all, setAll] = useState(false);
  const [managing, setManaging] = useState(false);
  const fit = useMemo(() => snippetsFor(q.data?.snippets ?? [], copy), [q.data, copy]);

  if (q.isLoading || q.error || !q.data?.ready) return null;
  const shown = all ? fit : fit.slice(0, SHOWN);

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted-foreground">Ready-made:</span>
        {shown.map((s) => (
          <button
            key={s.id}
            type="button"
            title={s.body}
            onClick={() => onPick(s.body)}
            className={`max-w-full truncate rounded-full border px-2.5 py-1 text-xs font-medium hover:bg-teal-50 dark:hover:bg-teal-950/40 ${
              s.owner_id ? "border-teal-600/50" : "border-border"
            }`}
          >
            {snippetLabel(s.body)}
          </button>
        ))}
        {fit.length > SHOWN && (
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            className="text-xs font-semibold text-teal-700"
          >
            {all ? "Fewer" : `All ${fit.length}`}
          </button>
        )}
        {!fit.length && (
          <span className="text-xs text-muted-foreground">none for this paper yet.</span>
        )}
        <button
          type="button"
          onClick={() => setManaging((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700"
        >
          <Settings2 className="h-3.5 w-3.5" /> {managing ? "Done" : "Manage"}
        </button>
      </div>
      {managing && (
        <SnippetEditor
          data={q.data}
          queryKey={STAFF_KEY}
          admin={false}
          start={{ paper: copy.paper ?? "", subject: copy.subject ?? "" }}
          api={{
            save: (d) => saveFeedbackSnippet({ data: d }),
            remove: (id) => deleteFeedbackSnippet({ data: { id } }),
          }}
        />
      )}
    </div>
  );
}

// The admin's editor for the team's comments (Staff section).
export function FeedbackAdmin() {
  const q = useQuery({ queryKey: ADMIN_KEY, queryFn: () => adminGetFeedback() });
  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div>
        <h3 className="font-semibold">Ready-made feedback</h3>
        <p className="text-xs text-muted-foreground">
          Comments evaluators add to a copy's feedback in one tap. Give one a paper or subject to
          show it only on those copies. Mentors can change these too, and each evaluator can keep
          their own.
        </p>
      </div>
      {q.isLoading && <Loader2 className="h-5 w-5 animate-spin" />}
      {q.error && <p className="text-sm text-destructive">{errText(q.error)}</p>}
      {q.data && !q.data.ready && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
          Run <code>20261231250000_answer_writing_feedback.sql</code> in Lovable's SQL editor to add
          ready-made feedback.
        </p>
      )}
      {q.data?.ready && (
        <SnippetEditor
          data={q.data}
          queryKey={ADMIN_KEY}
          admin
          start={{ paper: "", subject: "" }}
          api={{
            save: (d) => adminSaveFeedback({ data: d }),
            remove: (id) => adminDeleteFeedback({ data: { id } }),
          }}
        />
      )}
    </section>
  );
}

function SnippetEditor({
  data,
  queryKey,
  admin,
  start,
  api,
}: {
  data: FeedbackList;
  queryKey: string[];
  admin: boolean;
  start: { paper: string; subject: string };
  api: Api;
}) {
  const qc = useQueryClient();
  const blank: Draft = { body: "", ...start, team: admin };
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const team = data.snippets.filter((s) => s.owner_id === null);
  const own = data.snippets.filter((s) => s.owner_id !== null);

  async function act(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      setDraft(null);
      await qc.invalidateQueries({ queryKey });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  const edit = (s: Snippet) =>
    setDraft({
      id: s.id,
      body: s.body,
      paper: s.paper ?? "",
      subject: s.subject ?? "",
      team: s.owner_id === null,
    });

  const row = (s: Snippet, editable: boolean) => (
    <li key={s.id} className="flex items-start gap-2 py-1.5 text-sm">
      <div className="min-w-0 flex-1">
        <div className="whitespace-pre-wrap">{s.body}</div>
        <div className="text-xs text-muted-foreground">{snippetScope(s)}</div>
      </div>
      {editable && (
        <>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => edit(s)}
            aria-label="Edit comment"
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            aria-label="Delete comment"
            onClick={() => {
              if (window.confirm("Delete this comment?"))
                void act(() => api.remove(s.id), "Deleted");
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </>
      )}
    </li>
  );

  return (
    <div className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-3">
      {draft ? (
        <Form
          draft={draft}
          setDraft={setDraft}
          data={data}
          admin={admin}
          busy={busy}
          onSave={() =>
            void act(
              () =>
                api.save({
                  ...(draft.id ? { id: draft.id } : {}),
                  body: draft.body,
                  paper: draft.paper || null,
                  subject: draft.paper && draft.subject ? draft.subject : null,
                  team: draft.team,
                }),
              "Saved",
            )
          }
        />
      ) : (
        <Button size="sm" variant="outline" onClick={() => setDraft({ ...blank })}>
          <Plus className="h-4 w-4" /> New comment
        </Button>
      )}
      <div>
        <h4 className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
          <Users className="h-3.5 w-3.5" /> Team ({team.length})
        </h4>
        {team.length ? (
          <ul className="divide-y">{team.map((s) => row(s, data.team_editor))}</ul>
        ) : (
          <p className="text-xs text-muted-foreground">No team comments yet.</p>
        )}
      </div>
      {!admin && (
        <div>
          <h4 className="text-xs font-semibold text-muted-foreground">Yours ({own.length})</h4>
          {own.length ? (
            <ul className="divide-y">{own.map((s) => row(s, true))}</ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              Save comments you write often; only you see them.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Form({
  draft,
  setDraft,
  data,
  admin,
  busy,
  onSave,
}: {
  draft: Draft;
  setDraft: (d: Draft | null) => void;
  data: FeedbackList;
  admin: boolean;
  busy: boolean;
  onSave: () => void;
}) {
  const papers = [...new Set(data.subjects.map((s) => s.paper))];
  // Keep a paper or subject that's no longer in the list, so editing doesn't drop it.
  if (draft.paper && !papers.includes(draft.paper)) papers.push(draft.paper);
  const subjects = data.subjects.filter((s) => s.paper === draft.paper).map((s) => s.subject);
  if (draft.subject && !subjects.includes(draft.subject)) subjects.push(draft.subject);
  const select = "h-9 rounded-lg border border-border bg-background px-2 text-sm";

  return (
    <div className="space-y-2">
      <textarea
        value={draft.body}
        onChange={(e) => setDraft({ ...draft, body: e.target.value })}
        rows={3}
        maxLength={MAX_SNIPPET}
        autoFocus
        className="w-full rounded-lg border border-border bg-background p-2 text-sm"
        placeholder="e.g. Add a relevant Rajasthan example or recent data to support your point."
        aria-label="Comment"
      />
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={draft.paper}
          onChange={(e) => setDraft({ ...draft, paper: e.target.value, subject: "" })}
          className={select}
          aria-label="Paper"
        >
          <option value="">Any paper</option>
          {papers.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        {draft.paper && (
          <select
            value={draft.subject}
            onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
            className={select}
            aria-label="Subject"
          >
            <option value="">Any subject</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
        {!admin && !draft.id && data.team_editor && (
          <label className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-teal-700"
              checked={draft.team}
              onChange={(e) => setDraft({ ...draft, team: e.target.checked })}
            />
            For the whole team
          </label>
        )}
      </div>
      <div className="flex gap-2">
        <Button size="sm" disabled={busy || !draft.body.trim()} onClick={onSave}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
