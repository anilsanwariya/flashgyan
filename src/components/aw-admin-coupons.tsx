// Admin → Mains answer writing → Coupons & invoices: coupon codes for plans
// and test series, and the seller details printed on GST invoices.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  adminDeleteCoupon,
  adminGetCoupons,
  adminGetInvoiceSettings,
  adminSaveCoupon,
  adminSaveInvoiceSettings,
} from "@/lib/aw-invoice.functions";
import { adminGetSeries } from "@/lib/aw-series.functions";
import { couponLabel, GST_STATES, gstinValid, type Coupon } from "@/lib/aw-invoice";
import type { InvoiceSettings } from "@/lib/aw-invoice.server";
import type { Plan } from "@/lib/aw-plans.server";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const dateText = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "";

// <input type="datetime-local"> works in local time.
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null);

export function CouponsSection({ plans }: { plans: Plan[] }) {
  return (
    <div className="space-y-8">
      <CouponList plans={plans} />
      <InvoiceDetails />
    </div>
  );
}

type Form = Omit<Coupon, "id" | "uses"> & { id?: string };

const BLANK: Form = {
  code: "",
  kind: "percent",
  value: 10,
  plan_ids: [],
  max_uses: null,
  once_per_student: true,
  starts_at: null,
  ends_at: null,
  active: true,
  note: "",
};

function CouponList({ plans }: { plans: Plan[] }) {
  const qc = useQueryClient();
  const coupons = useQuery({ queryKey: ["aw-admin-coupons"], queryFn: () => adminGetCoupons() });
  // Test series are sold through hidden plans; coupons can name them too.
  const series = useQuery({ queryKey: ["aw-admin-series"], queryFn: () => adminGetSeries() });
  const [editing, setEditing] = useState<Form | null>(null);

  const targets: { id: string; label: string }[] = [
    ...plans.map((p) => ({ id: p.id, label: p.name })),
    ...(series.data?.series ?? []).map((s) => ({
      id: s.plan_id,
      label: `${s.name} (test series)`,
    })),
  ];
  const nameOf = new Map(targets.map((t) => [t.id, t.label]));

  async function remove(c: Coupon) {
    if (!confirm(`Delete coupon ${c.code}?`)) return;
    try {
      const r = await adminDeleteCoupon({ data: { id: c.id } });
      toast.success(
        r.result === "deleted" ? "Coupon deleted" : "It has been used, so it was switched off",
      );
      await qc.invalidateQueries({ queryKey: ["aw-admin-coupons"] });
    } catch (e) {
      toast.error(errText(e));
    }
  }

  if (coupons.isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;
  if (coupons.error) return <p className="text-sm text-destructive">{errText(coupons.error)}</p>;
  if (!coupons.data?.ready)
    return (
      <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
        Run the migration <code>20261231190000_answer_writing_invoices_coupons.sql</code> in
        Lovable's SQL editor to use coupons and invoices.
      </p>
    );

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">Coupons</h3>
          <p className="text-sm text-muted-foreground">
            Students type a code under a plan's or test series' buy button. A coupon that takes the
            whole price gives it free, with no payment.
          </p>
        </div>
        {!editing && (
          <Button size="sm" onClick={() => setEditing({ ...BLANK })}>
            <Plus className="mr-1 h-4 w-4" /> New coupon
          </Button>
        )}
      </div>
      {editing && (
        <CouponForm
          initial={editing}
          targets={targets}
          onDone={() => {
            setEditing(null);
            void qc.invalidateQueries({ queryKey: ["aw-admin-coupons"] });
          }}
        />
      )}
      {!coupons.data.coupons.length ? (
        <p className="text-sm text-muted-foreground">No coupons yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="p-2">Code</th>
                <th className="p-2">Off</th>
                <th className="p-2">For</th>
                <th className="p-2">Used</th>
                <th className="p-2">Dates</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {coupons.data.coupons.map((c) => (
                <tr key={c.id} className="border-t border-border align-top">
                  <td className="p-2 font-mono">
                    {c.code}
                    {!c.active && <div className="text-xs text-muted-foreground">Off</div>}
                    {c.note && <div className="text-xs text-muted-foreground">{c.note}</div>}
                  </td>
                  <td className="p-2">{couponLabel(c)}</td>
                  <td className="p-2">
                    {c.plan_ids.length
                      ? c.plan_ids.map((id) => nameOf.get(id) ?? "Removed plan").join(", ")
                      : "Everything"}
                  </td>
                  <td className="p-2 whitespace-nowrap">
                    {c.uses}
                    {c.max_uses ? ` / ${c.max_uses}` : ""}
                    {c.once_per_student && (
                      <div className="text-xs text-muted-foreground">Once each</div>
                    )}
                  </td>
                  <td className="p-2 whitespace-nowrap">
                    {c.starts_at || c.ends_at
                      ? `${dateText(c.starts_at) || "Now"} – ${dateText(c.ends_at) || "no end"}`
                      : "Any time"}
                  </td>
                  <td className="p-2 whitespace-nowrap">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Edit ${c.code}`}
                      onClick={() => setEditing({ ...c })}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete ${c.code}`}
                      onClick={() => void remove(c)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function CouponForm({
  initial,
  targets,
  onDone,
}: {
  initial: Form;
  targets: { id: string; label: string }[];
  onDone: () => void;
}) {
  const [f, setF] = useState<Form>(initial);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  // Flat amounts are typed in rupees and kept in paise.
  const [rupeesOff, setRupeesOff] = useState(
    initial.kind === "flat" ? String(initial.value / 100) : "100",
  );

  async function save() {
    setBusy(true);
    try {
      const value = f.kind === "flat" ? Math.round(Number(rupeesOff) * 100) : f.value;
      await adminSaveCoupon({
        data: {
          id: f.id,
          code: f.code,
          kind: f.kind,
          value,
          plan_ids: f.plan_ids,
          max_uses: f.max_uses,
          once_per_student: f.once_per_student,
          starts_at: f.starts_at,
          ends_at: f.ends_at,
          active: f.active,
          note: f.note,
        },
      });
      toast.success("Coupon saved");
      onDone();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-4">
      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="cp-code">Code</Label>
          <Input
            id="cp-code"
            value={f.code}
            maxLength={24}
            onChange={(e) => set("code", e.target.value.toUpperCase())}
            placeholder="DIWALI20"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="cp-kind">Discount</Label>
          <select
            id="cp-kind"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={f.kind}
            onChange={(e) => set("kind", e.target.value as Form["kind"])}
          >
            <option value="percent">Percent off</option>
            <option value="flat">Rupees off</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="cp-value">{f.kind === "percent" ? "Percent" : "Rupees"}</Label>
          {f.kind === "percent" ? (
            <Input
              id="cp-value"
              type="number"
              min={1}
              max={100}
              value={f.value}
              onChange={(e) => set("value", Math.round(Number(e.target.value)))}
            />
          ) : (
            <Input
              id="cp-value"
              type="number"
              min={1}
              step="0.01"
              value={rupeesOff}
              onChange={(e) => setRupeesOff(e.target.value)}
            />
          )}
        </div>
        <div className="space-y-1">
          <Label htmlFor="cp-max">Total uses (blank for no limit)</Label>
          <Input
            id="cp-max"
            type="number"
            min={1}
            value={f.max_uses ?? ""}
            onChange={(e) =>
              set(
                "max_uses",
                e.target.value ? Math.max(1, Math.round(Number(e.target.value))) : null,
              )
            }
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="cp-start">Starts (optional)</Label>
          <Input
            id="cp-start"
            type="datetime-local"
            value={toLocal(f.starts_at)}
            onChange={(e) => set("starts_at", fromLocal(e.target.value))}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="cp-end">Ends (optional)</Label>
          <Input
            id="cp-end"
            type="datetime-local"
            value={toLocal(f.ends_at)}
            onChange={(e) => set("ends_at", fromLocal(e.target.value))}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Works for (none ticked: every plan and test series)</Label>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {targets.map((t) => (
            <label key={t.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={f.plan_ids.includes(t.id)}
                onChange={(e) =>
                  set(
                    "plan_ids",
                    e.target.checked
                      ? [...f.plan_ids, t.id]
                      : f.plan_ids.filter((id) => id !== t.id),
                  )
                }
              />
              {t.label}
            </label>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 text-sm">
          <Switch
            checked={f.once_per_student}
            onCheckedChange={(v) => set("once_per_student", v)}
          />
          Once per student
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={f.active} onCheckedChange={(v) => set("active", v)} />
          Active
        </label>
      </div>
      <div className="space-y-1">
        <Label htmlFor="cp-note">Note for yourself (optional)</Label>
        <Textarea
          id="cp-note"
          rows={2}
          value={f.note}
          onChange={(e) => set("note", e.target.value)}
        />
      </div>
      <div className="flex gap-2">
        <Button disabled={busy || f.code.trim().length < 3} onClick={() => void save()}>
          Save coupon
        </Button>
        <Button variant="outline" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function InvoiceDetails() {
  const settings = useQuery({
    queryKey: ["aw-admin-invoice-settings"],
    queryFn: () => adminGetInvoiceSettings(),
  });
  if (settings.isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;
  if (settings.error) return <p className="text-sm text-destructive">{errText(settings.error)}</p>;
  if (!settings.data) return null;
  return <InvoiceForm initial={settings.data} />;
}

function InvoiceForm({ initial }: { initial: InvoiceSettings }) {
  const qc = useQueryClient();
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof InvoiceSettings>(k: K, v: InvoiceSettings[K]) =>
    setF((x) => ({ ...x, [k]: v }));

  async function save() {
    setBusy(true);
    try {
      const saved = await adminSaveInvoiceSettings({ data: f });
      setF(saved);
      toast.success("Invoice details saved");
      await qc.invalidateQueries({ queryKey: ["aw-admin-invoice-settings"] });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  const complete =
    initial.legal_name.trim() &&
    gstinValid(initial.gstin) &&
    initial.address.trim() &&
    initial.state;

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <h3 className="font-semibold">GST invoice details</h3>
      <p className="text-sm text-muted-foreground">
        Printed on every invoice. Prices include GST: the invoice takes the tax out of the price
        paid, as CGST and SGST for a student in your state (or whose state isn't known) and IGST for
        another state. Invoice numbers run in order each financial year, like{" "}
        <code>{(f.prefix || "FG").toUpperCase()}/2026-27/0001</code>.{" "}
        {complete
          ? "Students can download invoices now."
          : "Students can download invoices once the name, GSTIN, address and state are saved."}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="inv-name">Legal name</Label>
          <Input
            id="inv-name"
            value={f.legal_name}
            onChange={(e) => set("legal_name", e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="inv-gstin">GSTIN</Label>
          <Input
            id="inv-gstin"
            value={f.gstin}
            maxLength={15}
            onChange={(e) => set("gstin", e.target.value.toUpperCase())}
          />
        </div>
        <div className="space-y-1 md:col-span-2">
          <Label htmlFor="inv-address">Address</Label>
          <Textarea
            id="inv-address"
            rows={2}
            value={f.address}
            onChange={(e) => set("address", e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="inv-state">State</Label>
          <select
            id="inv-state"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={f.state}
            onChange={(e) => set("state", e.target.value)}
          >
            <option value="">Choose</option>
            {GST_STATES.map(([code, n]) => (
              <option key={code} value={n}>
                {n} ({code})
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="inv-email">Email (optional)</Label>
          <Input id="inv-email" value={f.email} onChange={(e) => set("email", e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="inv-phone">Phone (optional)</Label>
          <Input id="inv-phone" value={f.phone} onChange={(e) => set("phone", e.target.value)} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1">
            <Label htmlFor="inv-sac">SAC</Label>
            <Input id="inv-sac" value={f.sac} onChange={(e) => set("sac", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="inv-rate">GST %</Label>
            <Input
              id="inv-rate"
              type="number"
              min={0}
              max={28}
              step="0.5"
              value={f.gst_rate}
              onChange={(e) => set("gst_rate", Number(e.target.value))}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="inv-prefix">Prefix</Label>
            <Input
              id="inv-prefix"
              value={f.prefix}
              maxLength={8}
              onChange={(e) => set("prefix", e.target.value.toUpperCase())}
            />
          </div>
        </div>
      </div>
      <Button disabled={busy} onClick={() => void save()}>
        Save invoice details
      </Button>
    </section>
  );
}
