// Admin → Mains answer writing → Questions: the month calendar, the warning
// about empty days ahead, pasting many questions at once, and copying a
// question to other days.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  adminCopyQuestion,
  adminGetQuestionDays,
  adminSaveQuestionsBulk,
} from "@/lib/aw-copies.functions";
import {
  BULK_MAX,
  LOOKAHEAD_DAYS,
  addDays,
  countByDay,
  dayText,
  emptyDaysAhead,
  monthGrid,
  monthOf,
  monthRange,
  planBulk,
  shiftMonth,
  splitQuestions,
} from "@/lib/aw-calendar";
import type { Plan } from "@/lib/aw-plans.server";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const monthText = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// Under the questions key, so any change to questions refreshes the counts too.
const DAYS_KEY = ["aw-admin-questions", "days"];

function useDays(from: string, to: string) {
  return useQuery({
    queryKey: [...DAYS_KEY, from, to],
    queryFn: () => adminGetQuestionDays({ data: { from, to } }),
  });
}

// "No questions yet for …" over the next week.
export function EmptyDaysWarning({
  today,
  onPick,
}: {
  today: string;
  onPick: (day: string) => void;
}) {
  const days = useDays(today, addDays(today, LOOKAHEAD_DAYS - 1));
  if (!days.data?.ready) return null;
  const empty = emptyDaysAhead(today, countByDay(days.data.days));
  if (!empty.length) return null;
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-sm">
      <p>
        {empty.length === LOOKAHEAD_DAYS
          ? "No questions planned for the next 7 days."
          : `No questions yet for ${empty.length === 1 ? "this day" : "these days"} in the next week:`}{" "}
        Students still get the morning note, but with no question from you.
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {empty.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => onPick(d)}
            className="rounded-full border border-amber-400 px-2.5 py-0.5 text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-900/40"
          >
            {dayText(d)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function QuestionCalendar({
  today,
  selected,
  onSelect,
}: {
  today: string;
  selected: string;
  onSelect: (day: string) => void;
}) {
  const [month, setMonth] = useState(monthOf(selected));
  const range = monthRange(month);
  const days = useDays(range.from, range.to);
  const counts = useMemo(() => countByDay(days.data?.days ?? []), [days.data]);

  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className="mb-2 flex items-center justify-between">
        <Button
          size="icon"
          variant="ghost"
          aria-label="Previous month"
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div className="flex items-center gap-2 font-semibold">
          {monthText(month)}
          {days.isFetching && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        </div>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Next month"
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">
        {WEEKDAYS.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {monthGrid(month)
          .flat()
          .map((d, i) => {
            if (!d) return <div key={`pad-${i}`} />;
            const n = counts.get(d) ?? 0;
            const ahead = d >= today;
            const tone =
              n > 0
                ? "bg-emerald-50 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-800"
                : ahead
                  ? "bg-amber-50 border-amber-300 dark:bg-amber-950/30 dark:border-amber-800"
                  : "border-border text-muted-foreground";
            return (
              <button
                key={d}
                type="button"
                onClick={() => onSelect(d)}
                aria-label={`${dayText(d)}: ${n} question${n === 1 ? "" : "s"}`}
                aria-pressed={d === selected}
                className={`flex h-12 flex-col items-center justify-center rounded-lg border text-sm ${tone} ${
                  d === selected ? "ring-2 ring-primary" : ""
                } ${d === today ? "font-bold" : ""}`}
              >
                <span>{Number(d.slice(8))}</span>
                <span className="text-[10px] leading-none">
                  {n > 0 ? `${n} Q` : ahead ? "—" : ""}
                </span>
              </button>
            );
          })}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm border border-emerald-300 bg-emerald-50" /> Has
          questions
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm border border-amber-300 bg-amber-50" /> Nothing
          planned yet
        </span>
        <span className="font-bold">Bold: today</span>
      </div>
    </div>
  );
}

// Paste many questions; they go one (or more) to a day from a start date.
export function BulkQuestions({
  today,
  plans,
  onDone,
}: {
  today: string;
  plans: Plan[];
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [start, setStart] = useState(addDays(today, 1));
  const [perDay, setPerDay] = useState(1);
  const [skipFilled, setSkipFilled] = useState(true);
  const [marks, setMarks] = useState(10);
  const [words, setWords] = useState<number | null>(150);
  const [planIds, setPlanIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const dailyPlans = plans.filter((p) => p.daily_answers > 0);

  const from = start < today ? today : start;
  const days = useDays(from, addDays(from, 365));
  const bodies = splitQuestions(text);
  const plan = days.data
    ? planBulk(bodies.slice(0, BULK_MAX), {
        start: from,
        perDay,
        skipFilled,
        counts: countByDay(days.data.days),
        today,
      })
    : [];

  async function add() {
    setBusy(true);
    try {
      const res = await adminSaveQuestionsBulk({
        data: {
          items: plan.map(({ day, body }) => ({ day, body })),
          marks,
          word_limit: words,
          plan_ids: planIds,
        },
      });
      toast.success(`${res.added} question${res.added === 1 ? "" : "s"} added`);
      await qc.invalidateQueries({ queryKey: ["aw-admin-questions"] });
      onDone();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">Paste many questions</h3>
          <p className="text-xs text-muted-foreground">
            Leave a blank line between questions. Numbers like “1.” or “Q2)” are removed. Up to{" "}
            {BULK_MAX} at once; add photos or model answers later by editing each one.
          </p>
        </div>
        <Button size="icon" variant="ghost" aria-label="Close" onClick={onDone}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      <Textarea
        rows={8}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={
          "1. Discuss the contribution of Rajasthan's folk deities to social reform.\n\n2. Explain the significance of the 73rd Amendment for Rajasthan."
        }
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor="bulk-start">From</Label>
          <Input
            id="bulk-start"
            type="date"
            min={today}
            value={start}
            onChange={(e) => setStart(e.target.value || today)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="bulk-per">Per day</Label>
          <Input
            id="bulk-per"
            type="number"
            min={1}
            max={10}
            value={perDay}
            onChange={(e) => setPerDay(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="bulk-marks">Marks</Label>
          <Input
            id="bulk-marks"
            type="number"
            min={1}
            max={250}
            value={marks}
            onChange={(e) => setMarks(Math.max(1, Math.min(250, Number(e.target.value) || 1)))}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="bulk-words">Word limit</Label>
          <Input
            id="bulk-words"
            type="number"
            min={10}
            max={5000}
            value={words ?? ""}
            placeholder="None"
            onChange={(e) =>
              setWords(e.target.value ? Math.max(10, Math.min(5000, Number(e.target.value))) : null)
            }
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={skipFilled}
          onChange={(e) => setSkipFilled(e.target.checked)}
        />
        Skip days that already have questions
      </label>
      <div className="space-y-1">
        <Label>Plans that get them</Label>
        <p className="text-xs text-muted-foreground">None ticked: every plan with daily answers.</p>
        <div className="flex flex-wrap gap-2">
          {dailyPlans.map((p) => (
            <label
              key={p.id}
              className="inline-flex items-center gap-2 rounded-md border border-input px-3 py-1.5 text-sm"
            >
              <input
                type="checkbox"
                checked={planIds.includes(p.id)}
                onChange={() =>
                  setPlanIds(
                    planIds.includes(p.id) ? planIds.filter((x) => x !== p.id) : [...planIds, p.id],
                  )
                }
              />
              {p.name}
            </label>
          ))}
        </div>
      </div>
      {bodies.length > BULK_MAX && (
        <p className="text-sm text-destructive">
          {bodies.length} questions pasted; only the first {BULK_MAX} will be added.
        </p>
      )}
      {plan.length > 0 && (
        <div className="space-y-1">
          <Label>Where they go</Label>
          <ol className="max-h-60 space-y-1 overflow-y-auto rounded-lg border border-border p-2 text-sm">
            {plan.map((p, i) => (
              <li key={i} className="flex gap-2">
                <span className="w-24 shrink-0 text-xs font-medium text-muted-foreground">
                  {dayText(p.day)}
                </span>
                <span className="line-clamp-2 min-w-0">{p.body}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <Button disabled={busy || !plan.length} onClick={() => void add()}>
        {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
        {plan.length
          ? `Add ${plan.length} question${plan.length === 1 ? "" : "s"}`
          : "Paste questions above"}
      </Button>
    </div>
  );
}

// The same question on other days (its model answer stays with this day).
export function CopyQuestion({
  id,
  day,
  today,
  onDone,
}: {
  id: string;
  day: string;
  today: string;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [pick, setPick] = useState(addDays(day < today ? today : day, 7));
  const [days, setDays] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const addPick = () => {
    if (pick && pick !== day && !days.includes(pick)) setDays([...days, pick].sort());
  };

  async function copy() {
    setBusy(true);
    try {
      const res = await adminCopyQuestion({ data: { id, days } });
      toast.success(`Copied to ${res.added} day${res.added === 1 ? "" : "s"}`);
      await qc.invalidateQueries({ queryKey: ["aw-admin-questions"] });
      onDone();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 space-y-2 rounded-lg border border-dashed border-border p-2">
      <p className="text-xs text-muted-foreground">
        Copy to other days: the text, file, marks and plans. Add a model answer on each day.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          aria-label="Day to copy to"
          className="w-auto"
          value={pick}
          onChange={(e) => setPick(e.target.value)}
        />
        <Button size="sm" variant="outline" onClick={addPick} disabled={!pick || pick === day}>
          Add day
        </Button>
      </div>
      {days.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {days.map((d) => (
            <span
              key={d}
              className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs"
            >
              {dayText(d)}
              <button
                type="button"
                aria-label={`Remove ${dayText(d)}`}
                onClick={() => setDays(days.filter((x) => x !== d))}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Button size="sm" disabled={busy || !days.length} onClick={() => void copy()}>
          {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
          Copy
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
