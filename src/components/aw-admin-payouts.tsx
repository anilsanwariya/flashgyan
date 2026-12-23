// Admin: pay evaluators and mentors for a period. Pick the dates, see what
// each person earned and hasn't been paid, download it as CSV, pay outside
// the site, then mark it paid with the UPI or bank reference.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Loader2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  adminPayOut,
  adminPayoutHistory,
  adminPayoutLines,
  adminPayoutPreview,
} from "@/lib/aw-payouts.functions";
import { csvName, linesCsv, periodPresets, summaryCsv, type Period } from "@/lib/aw-payouts";

const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const dayText = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const HISTORY = ["aw-admin-payout-history"];

export function PayoutsPanel({ onPaid }: { onPaid?: () => void }) {
  const qc = useQueryClient();
  const presets = useMemo(() => periodPresets(), []);
  const [period, setPeriod] = useState<Period>({ from: presets[0].from, to: presets[0].to });
  const [unpicked, setUnpicked] = useState<Set<string>>(new Set());
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);

  const preview = useQuery({
    queryKey: ["aw-admin-payout-preview", period.from, period.to],
    queryFn: () => adminPayoutPreview({ data: period }),
    enabled: Boolean(period.from && period.to),
  });
  const history = useQuery({ queryKey: HISTORY, queryFn: () => adminPayoutHistory() });

  const staff = preview.data?.staff ?? [];
  const picked = staff.filter((s) => !unpicked.has(s.staff_id));
  const pickedTotal = picked.reduce((n, s) => n + s.amount_paise, 0);
  const pickedIds = new Set(picked.map((s) => s.staff_id));

  function choose(p: Period) {
    setPeriod(p);
    setUnpicked(new Set());
  }

  function toggle(id: string) {
    setUnpicked((u) => {
      const next = new Set(u);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function pay() {
    if (!picked.length) return;
    const who = picked.length === 1 ? picked[0].name : `${picked.length} people`;
    if (
      !window.confirm(
        `Mark ${rupees(pickedTotal)} as paid to ${who} for ${dayText(period.from)} – ${dayText(period.to)}?`,
      )
    )
      return;
    setBusy(true);
    try {
      const r = await adminPayOut({
        data: {
          ...period,
          staff_ids: picked.map((s) => s.staff_id),
          reference,
          as_of: preview.data?.as_of,
        },
      });
      toast.success(
        r.paid.length
          ? `${rupees(r.total_paise)} marked paid to ${r.paid.length === 1 ? r.paid[0].name : `${r.paid.length} people`}`
          : "Nothing left to mark paid",
      );
      setReference("");
      setUnpicked(new Set());
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["aw-admin-payout-preview"] }),
        qc.invalidateQueries({ queryKey: HISTORY }),
      ]);
      onPaid?.();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div>
        <h3 className="font-semibold">Pay staff</h3>
        <p className="text-xs text-muted-foreground">
          Pick a period, download what each person earned in it, pay them outside the site, then
          mark it paid here.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        {presets.map((p) => (
          <Button
            key={p.label}
            type="button"
            size="sm"
            variant={p.from === period.from && p.to === period.to ? "default" : "outline"}
            onClick={() => choose(p)}
          >
            {p.label}
          </Button>
        ))}
        <div className="flex gap-2">
          <div>
            <Label htmlFor="payout-from" className="text-xs">
              From
            </Label>
            <Input
              id="payout-from"
              type="date"
              className="h-9 w-36"
              value={period.from}
              onChange={(e) => choose({ ...period, from: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="payout-to" className="text-xs">
              To
            </Label>
            <Input
              id="payout-to"
              type="date"
              className="h-9 w-36"
              value={period.to}
              onChange={(e) => choose({ ...period, to: e.target.value })}
            />
          </div>
        </div>
      </div>

      {preview.isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : preview.error ? (
        <p className="text-sm text-destructive">{errText(preview.error)}</p>
      ) : !staff.length ? (
        <p className="text-sm text-muted-foreground">Nothing unpaid was earned in this period.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="w-8 p-2" />
                <th className="p-2">Name</th>
                <th className="hidden p-2 sm:table-cell">Role</th>
                <th className="p-2">Items</th>
                <th className="p-2 text-right">To pay</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => (
                <tr key={s.staff_id} className="border-t">
                  <td className="p-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-teal-700"
                      checked={!unpicked.has(s.staff_id)}
                      onChange={() => toggle(s.staff_id)}
                      aria-label={`Pay ${s.name}`}
                    />
                  </td>
                  <td className="p-2">
                    <div className="font-semibold">{s.name}</div>
                    <div className="text-xs text-muted-foreground">
                      <span className="capitalize sm:hidden">{s.role && `${s.role} · `}</span>
                      {s.account}
                      {s.phone && ` · ${s.phone}`}
                    </div>
                  </td>
                  <td className="hidden p-2 capitalize sm:table-cell">{s.role || "—"}</td>
                  <td className="p-2">{s.items}</td>
                  <td className="whitespace-nowrap p-2 text-right font-semibold">
                    {rupees(s.amount_paise)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t bg-muted/30 font-semibold">
                <td className="p-2" />
                <td className="p-2 sm:hidden">{picked.length} picked</td>
                <td className="hidden p-2 sm:table-cell" colSpan={2}>
                  {picked.length} of {staff.length} picked
                </td>
                <td className="p-2">{picked.reduce((n, s) => n + s.items, 0)}</td>
                <td className="whitespace-nowrap p-2 text-right">{rupees(pickedTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {Boolean(preview.data?.older_unpaid_paise) && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs dark:bg-amber-950/30">
          {rupees(preview.data!.older_unpaid_paise)} earned before {dayText(period.from)} is still
          unpaid. Move the start date back to include it.
        </p>
      )}

      {preview.data && picked.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => download(csvName("payouts", period), summaryCsv(picked, period))}
            >
              <Download className="h-4 w-4" /> Amounts CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                download(
                  csvName("payout-lines", period),
                  linesCsv(preview.data!.lines.filter((l) => pickedIds.has(l.staff_id))),
                )
              }
            >
              <Download className="h-4 w-4" /> Every copy and call CSV
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-56 flex-1">
              <Label htmlFor="payout-ref" className="text-xs">
                UPI or bank reference (optional)
              </Label>
              <Input
                id="payout-ref"
                value={reference}
                maxLength={200}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. UTR 4321… or “paid by UPI, 1 Dec”"
              />
            </div>
            <Button disabled={busy} onClick={() => void pay()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
              Mark {rupees(pickedTotal)} paid
            </Button>
          </div>
        </div>
      )}

      <History data={history.data} loading={history.isLoading} />
    </section>
  );
}

function History({
  data,
  loading,
}: {
  data: Awaited<ReturnType<typeof adminPayoutHistory>> | undefined;
  loading: boolean;
}) {
  const [getting, setGetting] = useState<string | null>(null);
  if (loading) return null;
  if (!data?.ready) {
    return (
      <p className="text-xs text-muted-foreground">
        Run <code>20261231230000_answer_writing_payouts.sql</code> in Lovable's SQL editor to keep a
        record of each payout and its reference. Marking paid works without it.
      </p>
    );
  }
  if (!data.payouts.length) return null;

  async function again(id: string) {
    setGetting(id);
    try {
      const r = await adminPayoutLines({ data: { payout_id: id } });
      const p = { from: r.payout.period_from, to: r.payout.period_to };
      const who = r.payout.name.replace(/[^\w@.-]+/g, "-").slice(0, 40);
      download(csvName("payout-lines", p).replace(".csv", `-${who}.csv`), linesCsv(r.lines));
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setGetting(null);
    }
  }

  return (
    <div className="space-y-1">
      <h4 className="text-sm font-semibold">Paid before</h4>
      <ul className="divide-y rounded-lg border text-sm">
        {data.payouts.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-2">
            <span className="font-semibold">{p.name}</span>
            <span className="text-xs text-muted-foreground">
              {dayText(p.period_from)} – {dayText(p.period_to)} · {p.items} items · paid{" "}
              {new Date(p.paid_at).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                timeZone: "Asia/Kolkata",
              })}
              {p.reference && ` · ${p.reference}`}
            </span>
            <span className="ml-auto font-semibold">{rupees(p.amount_paise)}</span>
            <Button
              size="sm"
              variant="ghost"
              disabled={getting === p.id}
              onClick={() => void again(p.id)}
              aria-label={`Download what ${p.name} was paid for`}
            >
              {getting === p.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
