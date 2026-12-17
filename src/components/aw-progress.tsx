// The student's progress: headline numbers and their score on each checked
// copy over time. Plain SVG; the "Your copies" list below is its table view.
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownRight, ArrowUpRight, BarChart3, Flame, Loader2 } from "lucide-react";
import type { StudentProgress } from "@/lib/aw-copies.server";
import { progress, subjectProgress, type ProgressCopy, type ScorePoint } from "@/lib/aw-progress";

const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// `subjects` is the admin's list of papers and subjects, for the ones not
// practised yet; `student` names the student when staff or the admin look.
export function ProgressPanel({
  copies,
  subjects = [],
  student,
}: {
  copies: ProgressCopy[];
  subjects?: { paper: string; subject: string }[];
  student?: string;
}) {
  const own = !student;
  const p = progress(copies);
  const bySubject = subjectProgress(copies, subjects);
  if (!p.checked && !p.streak && !bySubject.rows.length) return null;
  const tiles: { label: string; value: string; delta?: React.ReactNode }[] = [
    { label: "Copies checked", value: String(p.checked) },
    {
      label: "Average score",
      value: p.average === null ? "—" : `${p.average}%`,
      delta:
        p.change === null ? undefined : (
          <span
            className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
              p.change >= 0
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-red-700 dark:text-red-400"
            }`}
          >
            {p.change >= 0 ? (
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />
            )}
            {p.change > 0 ? "+" : ""}
            {p.change} points over the last five
          </span>
        ),
    },
    {
      label: "Writing streak",
      value: `${p.streak} day${p.streak === 1 ? "" : "s"}`,
      delta: p.streak >= 3 ? <Flame className="h-4 w-4 text-orange-600" aria-hidden /> : undefined,
    },
  ];

  return (
    <section className="space-y-3">
      <h3 className="font-extrabold">{own ? "Your progress" : `${student}'s progress`}</h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {tiles.map((t) => (
          <div
            key={t.label}
            className="rounded-2xl border border-border/60 bg-white/70 p-3 dark:bg-black/30"
          >
            <div className="text-xs text-muted-foreground">{t.label}</div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-xl font-semibold tabular-nums">{t.value}</span>
              {t.delta}
            </div>
          </div>
        ))}
      </div>
      {p.points.length >= 2 && p.average !== null && (
        <ScoreChart points={p.points} average={p.average} />
      )}
      <BySubject p={bySubject} own={own} />
    </section>
  );
}

// Average score per subject as bars, weakest first, with what to practise next.
function BySubject({ p, own }: { p: ReturnType<typeof subjectProgress>; own: boolean }) {
  const [all, setAll] = useState(false);
  if (!p.rows.length) return null;
  const scored = p.rows.filter((r) => r.average !== null);
  const weakest = scored[0];
  const shown = all ? p.rows : p.rows.slice(0, 6);
  return (
    <figure className="rounded-2xl border border-border/60 bg-white/70 p-3 dark:bg-black/30">
      <figcaption className="text-sm font-semibold">
        By subject
        <span className="ml-1 font-normal text-muted-foreground">
          (average score, weakest first)
        </span>
      </figcaption>
      {weakest && scored.length > 1 && (
        <p className="mt-1 text-sm">
          {own ? "Practise next" : "Needs most work"}:{" "}
          <span className="font-semibold">{weakest.subject}</span>{" "}
          <span className="text-muted-foreground">({weakest.average}%)</span>
          {p.untried.length > 0 && (
            <>
              {own ? ", or start " : "; nothing sent yet in "}
              <span className="font-semibold">{p.untried[0].subject}</span>
            </>
          )}
        </p>
      )}
      <ul className="mt-3 space-y-3">
        {shown.map((r) => (
          <li key={`${r.paper}|${r.subject}`} className="space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
              <span className="min-w-0">
                <span className="font-medium">{r.subject}</span>
                <span className="ml-1.5 text-xs text-muted-foreground">{r.paper}</span>
              </span>
              <span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                {r.change !== null && (
                  <span
                    className={`inline-flex items-center font-semibold ${
                      r.change >= 0
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-red-700 dark:text-red-400"
                    }`}
                    title="Last three against the ones before"
                  >
                    {r.change >= 0 ? (
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />
                    )}
                    {r.change > 0 ? "+" : ""}
                    {r.change}
                  </span>
                )}
                {r.checked} checked
                {r.sent > r.checked ? ` · ${r.sent - r.checked} waiting` : ""}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div
                className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label={
                  r.average === null
                    ? `${r.subject}: not checked yet`
                    : `${r.subject}: average ${r.average}%`
                }
              >
                {r.average !== null && (
                  <div
                    className="h-full rounded-full bg-teal-700 dark:bg-teal-400"
                    style={{ width: `${Math.max(2, r.average)}%` }}
                  />
                )}
              </div>
              <span className="w-12 text-right text-sm font-semibold tabular-nums">
                {r.average === null ? "—" : `${r.average}%`}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {p.rows.length > 6 && (
        <button
          type="button"
          onClick={() => setAll((a) => !a)}
          className="mt-2 text-sm font-semibold text-teal-700"
        >
          {all ? "Show fewer" : `Show all ${p.rows.length} subjects`}
        </button>
      )}
      {p.untried.length > 0 && (
        <div className="mt-3 text-xs">
          <div className="text-muted-foreground">
            {own ? "Not practised yet" : "Not sent yet"} ({p.untried.length})
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {p.untried.map((s) => (
              <span
                key={`${s.paper}|${s.subject}`}
                className="rounded-full border border-border px-2 py-0.5"
              >
                {s.subject}
              </span>
            ))}
          </div>
        </div>
      )}
    </figure>
  );
}

const H = 190;
const PAD = { top: 14, right: 14, bottom: 26, left: 40 };

function ScoreChart({ points, average }: { points: ScorePoint[]; average: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const plotW = w - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) =>
    PAD.left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (pct: number) => PAD.top + plotH - (pct / 100) * plotH;
  const line = points.map((pt, i) => `${i ? "L" : "M"}${x(i)},${y(pt.pct)}`).join(" ");
  const nearest = (clientX: number) => {
    const rect = box.current!.getBoundingClientRect();
    const px = clientX - rect.left;
    let best = 0;
    for (let i = 1; i < points.length; i++)
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    return best;
  };
  const h = hover === null ? null : points[hover];
  // Date labels: first, last, and one in the middle when there's room.
  const ticks = [
    ...new Set([
      0,
      points.length > 6 && w > 420 ? Math.floor((points.length - 1) / 2) : 0,
      points.length - 1,
    ]),
  ];

  return (
    <figure className="rounded-2xl border border-border/60 bg-white/70 p-3 dark:bg-black/30">
      <figcaption className="text-sm font-semibold">
        Score on each checked copy
        <span className="ml-1 font-normal text-muted-foreground">
          (last {points.length}, oldest first)
        </span>
      </figcaption>
      <div
        ref={box}
        className="relative mt-2 touch-pan-y select-none"
        onPointerMove={(e) => setHover(nearest(e.clientX))}
        onPointerDown={(e) => setHover(nearest(e.clientX))}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
      >
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={`Scores from ${points[0].pct}% to ${points[points.length - 1].pct}%, average ${average}%`}
          className="block max-w-full"
        >
          {[0, 50, 100].map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={w - PAD.right}
                y1={y(t)}
                y2={y(t)}
                className="stroke-border"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 8}
                y={y(t)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-muted-foreground text-[11px] tabular-nums"
              >
                {t}%
              </text>
            </g>
          ))}
          <line
            x1={PAD.left}
            x2={w - PAD.right}
            y1={y(average)}
            y2={y(average)}
            className="stroke-muted-foreground"
            strokeWidth={1.5}
            strokeDasharray="6 4"
          />
          {h && (
            <line
              x1={x(hover!)}
              x2={x(hover!)}
              y1={PAD.top}
              y2={PAD.top + plotH}
              className="stroke-muted-foreground/60"
              strokeWidth={1}
            />
          )}
          <path
            d={line}
            fill="none"
            className="stroke-teal-700 dark:stroke-teal-400"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {points.map((pt, i) => (
            <circle
              key={pt.code + i}
              cx={x(i)}
              cy={y(pt.pct)}
              r={hover === i ? 6 : 4}
              className="fill-teal-700 stroke-white dark:fill-teal-400 dark:stroke-neutral-950"
              strokeWidth={2}
            />
          ))}
          <text
            x={w - PAD.right}
            y={y(average) - 6}
            textAnchor="end"
            className="fill-muted-foreground stroke-background text-[11px]"
            strokeWidth={4}
            paintOrder="stroke"
            strokeLinejoin="round"
          >
            Average {average}%
          </text>
          {ticks.map((i) => (
            <text
              key={i}
              x={x(i)}
              y={H - 6}
              textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}
              className="fill-muted-foreground text-[11px]"
            >
              {dateText(points[i].at)}
            </text>
          ))}
        </svg>
        {h && (
          <div
            className="pointer-events-none absolute z-10 rounded-xl border border-border bg-background px-3 py-2 text-xs shadow-md"
            style={{
              // Away from the point, so it never covers it.
              top: y(h.pct) < PAD.top + plotH / 2 ? PAD.top + plotH - 62 : 0,
              left: Math.min(Math.max(x(hover!) - 80, 0), w - 160),
              width: 160,
            }}
          >
            <div className="font-mono font-bold">{h.code}</div>
            <div className="text-muted-foreground">
              {h.kind === "daily"
                ? "Daily answer"
                : h.kind === "test"
                  ? "Test series"
                  : "Full paper"}{" "}
              · {dateText(h.at)}
            </div>
            <div className="mt-0.5 text-sm font-semibold tabular-nums">{h.pct}%</div>
          </div>
        )}
      </div>
    </figure>
  );
}

// Staff and the admin: a button that opens one student's progress.
export function StudentProgressButton({
  queryKey,
  load,
}: {
  queryKey: unknown[];
  load: () => Promise<StudentProgress>;
}) {
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey, queryFn: load, enabled: open, staleTime: 60_000 });
  return (
    <div className="basis-full">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700"
      >
        <BarChart3 className="h-3.5 w-3.5" aria-hidden />
        {open ? "Hide the student's progress" : "Student's progress"}
      </button>
      {open && (
        <div className="mt-2">
          {q.isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
          {q.error && (
            <p className="text-sm text-destructive">
              {q.error instanceof Error ? q.error.message : "Couldn't load the progress."}
            </p>
          )}
          {q.data &&
            (q.data.copies.length ? (
              <ProgressPanel
                copies={q.data.copies}
                subjects={q.data.subjects}
                student={q.data.student}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                {q.data.student} hasn't sent copies yet.
              </p>
            ))}
        </div>
      )}
    </div>
  );
}
