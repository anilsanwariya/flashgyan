// The student's progress: headline numbers and their score on each checked
// copy over time. Plain SVG; the "Your copies" list below is its table view.
import { useEffect, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Flame } from "lucide-react";
import { progress, type ProgressCopy, type ScorePoint } from "@/lib/aw-progress";

const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function ProgressPanel({ copies }: { copies: ProgressCopy[] }) {
  const p = progress(copies);
  if (!p.checked && !p.streak) return null;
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
            {p.change} points over your last five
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
      <h3 className="font-extrabold">Your progress</h3>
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
    </section>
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
