// Admin → Mains answer writing → Overview: this month's sales, the checking
// work waiting, and how the team is doing, on one page.
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminGetAwOverview } from "@/lib/aw-plans.functions";
import type { AwOverview } from "@/lib/aw-dashboard.server";
import { changePct, hoursText, type DayTotal } from "@/lib/aw-dashboard";
import { TURNAROUND_HOURS } from "@/lib/aw-copies";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const rupees = (paise: number) =>
  `₹${Math.round(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const dayLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

export function OverviewSection() {
  const q = useQuery({
    queryKey: ["aw-admin-overview"],
    queryFn: () => adminGetAwOverview(),
    refetchOnWindowFocus: true,
  });
  if (q.isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;
  if (q.error) return <p className="text-sm text-destructive">{errText(q.error)}</p>;
  const o = q.data!;
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        Updated {new Date(o.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
        <Button
          size="sm"
          variant="ghost"
          aria-label="Refresh"
          disabled={q.isFetching}
          onClick={() => void q.refetch()}
        >
          <RefreshCw className={`h-4 w-4 ${q.isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>
      <Work o={o} />
      {o.sales && <Sales s={o.sales} />}
      {o.team && o.team.length > 0 && <Team team={o.team} />}
    </div>
  );
}

function Tile({
  label,
  value,
  note,
  alert,
}: {
  label: string;
  value: string | number;
  note?: string;
  alert?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-3 ${
        alert
          ? "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40"
          : "border-border bg-card"
      }`}
    >
      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        {alert && <AlertTriangle className="h-3.5 w-3.5 text-red-700 dark:text-red-300" />}
        {label}
      </div>
      <div className="mt-1 text-2xl font-extrabold tabular-nums">{value}</div>
      {note && <div className="text-xs text-muted-foreground">{note}</div>}
    </div>
  );
}

function Work({ o }: { o: AwOverview }) {
  const c = o.copies;
  return (
    <section className="space-y-2">
      <h3 className="font-semibold">Work waiting</h3>
      {!c ? (
        <p className="text-sm text-muted-foreground">
          Copies show here once the answer writing copies migration has run.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Tile label="Waiting for an evaluator" value={c.waiting} />
          <Tile label="Being checked" value={c.checking} />
          <Tile label="With a mentor" value={c.with_mentor} />
          <Tile
            label="Late"
            value={c.late}
            note={`Sent over ${TURNAROUND_HOURS}h ago, not back yet`}
            alert={c.late > 0}
          />
          <Tile label="Checked in the last 7 days" value={c.checked_week} />
          <Tile
            label="Time to check (median)"
            value={hoursText(c.turnaround.median_hours)}
            note={
              c.turnaround.on_time_pct === null
                ? "No copies checked in 30 days"
                : `${c.turnaround.on_time_pct}% back within ${TURNAROUND_HOURS}h · last 30 days`
            }
          />
          {o.reevals_open !== null && (
            <Tile label="Re-evaluations waiting" value={o.reevals_open} />
          )}
          {o.calls_to_set !== null && <Tile label="Calls to set a time" value={o.calls_to_set} />}
          {o.tests_open !== null && <Tile label="Tests open now" value={o.tests_open} />}
        </div>
      )}
    </section>
  );
}

function Sales({ s }: { s: NonNullable<AwOverview["sales"]> }) {
  const change = changePct(s.month_paise, s.last_month_to_date_paise);
  return (
    <section className="space-y-3">
      <h3 className="font-semibold">Sales</h3>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile
          label="Paid this month"
          value={rupees(s.month_paise)}
          note={
            change === null
              ? `Last month ${rupees(s.last_month_paise)}`
              : `${change >= 0 ? "+" : ""}${change}% on the same days last month`
          }
        />
        <Tile
          label="Sales this month"
          value={s.month_count}
          note={[
            s.free_month ? `${s.free_month} free with a coupon` : "",
            s.refunds_month ? `${s.refunds_month} refunded` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <Tile label="Students with an active plan" value={s.active_students} />
        <Tile label="New students this month" value={s.new_students_month} />
      </div>
      <RevenueChart days={s.days} />
      {s.top.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border">
          <table className="w-full text-sm">
            <caption className="p-2 text-left font-semibold">Best sellers this month</caption>
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="p-2">Plan or test series</th>
                <th className="p-2 text-right">Sales</th>
                <th className="p-2 text-right">Paid</th>
              </tr>
            </thead>
            <tbody>
              {s.top.map((p) => (
                <tr key={p.name} className="border-t border-border">
                  <td className="p-2">
                    {p.name}
                    {p.series && <span className="text-muted-foreground"> · test series</span>}
                  </td>
                  <td className="p-2 text-right tabular-nums">{p.count}</td>
                  <td className="p-2 text-right tabular-nums">{rupees(p.paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const H = 170;
const PAD = { top: 12, right: 8, bottom: 24, left: 52 };

// Money paid each day for the last 30 India days: one series, so no legend;
// hover or tap a bar for the day's figures, or open the table.
function RevenueChart({ days }: { days: DayTotal[] }) {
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

  const max = Math.max(...days.map((d) => d.paise), 100);
  // A round top for the axis: 1, 2 or 5 times a power of ten (in rupees).
  const r = max / 100;
  const pow = 10 ** Math.floor(Math.log10(r));
  const top = ([1, 2, 5, 10].find((m) => m * pow >= r) ?? 10) * pow * 100;
  const plotW = w - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / days.length;
  const barW = Math.max(2, slot - 2);
  const y = (p: number) => PAD.top + plotH - (p / top) * plotH;
  const total = days.reduce((n, d) => n + d.paise, 0);
  const h = hover === null ? null : days[hover];

  return (
    <figure className="rounded-2xl border border-border bg-card p-3">
      <figcaption className="text-sm font-semibold">
        Paid each day
        <span className="ml-1 font-normal text-muted-foreground">
          (last 30 days, {rupees(total)})
        </span>
      </figcaption>
      <div
        ref={box}
        className="relative mt-2 touch-pan-y select-none"
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
      >
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={`Money paid each day over the last 30 days, ${rupees(total)} in all`}
          className="block max-w-full"
        >
          {[0, top / 2, top].map((t) => (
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
                {rupees(t)}
              </text>
            </g>
          ))}
          {days.map((d, i) => {
            const x = PAD.left + i * slot + (slot - barW) / 2;
            const bh = Math.max(0, y(0) - y(d.paise));
            const rad = Math.min(4, barW / 2, bh);
            return (
              <g key={d.day}>
                {bh > 0 && (
                  <path
                    d={`M${x},${y(0)} V${y(d.paise) + rad} Q${x},${y(d.paise)} ${x + rad},${y(d.paise)} H${x + barW - rad} Q${x + barW},${y(d.paise)} ${x + barW},${y(d.paise) + rad} V${y(0)} Z`}
                    className={
                      hover === i
                        ? "fill-teal-900 dark:fill-teal-300"
                        : "fill-teal-700 dark:fill-teal-400"
                    }
                  />
                )}
                {/* A hit area the full height of the plot, wider than the bar. */}
                <rect
                  x={PAD.left + i * slot}
                  y={PAD.top}
                  width={slot}
                  height={plotH}
                  fill="transparent"
                  onPointerEnter={() => setHover(i)}
                  onPointerDown={() => setHover(i)}
                />
              </g>
            );
          })}
          {[0, Math.floor(days.length / 2), days.length - 1].map((i) => (
            <text
              key={i}
              x={PAD.left + i * slot + slot / 2}
              y={H - 6}
              textAnchor={i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"}
              className="fill-muted-foreground text-[11px]"
            >
              {dayLabel(days[i].day)}
            </text>
          ))}
        </svg>
        {h && (
          <div
            className="pointer-events-none absolute top-0 rounded-lg border border-border bg-popover px-2 py-1 text-xs shadow"
            style={{
              left: Math.min(
                Math.max(0, PAD.left + hover! * slot + slot / 2 - 60),
                Math.max(0, w - 130),
              ),
            }}
          >
            <div className="font-semibold">{dayLabel(h.day)}</div>
            <div className="tabular-nums">
              {rupees(h.paise)} · {h.count} sale{h.count === 1 ? "" : "s"}
            </div>
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-muted-foreground">Show as a table</summary>
        <table className="mt-2 w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="p-1">Day</th>
              <th className="p-1 text-right">Sales</th>
              <th className="p-1 text-right">Paid</th>
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map((d) => (
              <tr key={d.day} className="border-t border-border">
                <td className="p-1">{dayLabel(d.day)}</td>
                <td className="p-1 text-right tabular-nums">{d.count}</td>
                <td className="p-1 text-right tabular-nums">{rupees(d.paise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function Team({ team }: { team: NonNullable<AwOverview["team"]> }) {
  return (
    <section className="space-y-2">
      <h3 className="font-semibold">Team</h3>
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="p-2">Name</th>
              <th className="p-2 text-right">Checking</th>
              <th className="p-2 text-right">With a mentor</th>
              <th className="p-2 text-right">Late</th>
              <th className="p-2 text-right">Done this week</th>
              <th className="p-2 text-right">Done in all</th>
              <th className="p-2 text-right">Rating</th>
            </tr>
          </thead>
          <tbody>
            {team.map((m) => (
              <tr key={m.user_id} className="border-t border-border">
                <td className="p-2">
                  {m.name}
                  <span className="text-muted-foreground">
                    {" "}
                    · {m.role === "mentor" ? "mentor" : "evaluator"}
                  </span>
                </td>
                <td className="p-2 text-right tabular-nums">{m.checking}</td>
                <td className="p-2 text-right tabular-nums">{m.in_review}</td>
                <td
                  className={`p-2 text-right tabular-nums ${m.late ? "font-bold text-red-700 dark:text-red-300" : ""}`}
                >
                  {m.late}
                </td>
                <td className="p-2 text-right tabular-nums">{m.done_week}</td>
                <td className="p-2 text-right tabular-nums">{m.done}</td>
                <td className="p-2 text-right tabular-nums whitespace-nowrap">
                  {m.rating?.average != null
                    ? `${m.rating.average.toFixed(1)} ★ (${m.rating.count})`
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
