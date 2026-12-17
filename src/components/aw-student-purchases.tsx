// A student's answer writing purchases on the answer writing page, with GST
// invoices to download and the billing details printed on them.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileDown, Loader2, Pencil } from "lucide-react";
import { getMyInvoice, getMyPurchases, saveMyBilling } from "@/lib/aw-invoice.functions";
import type { Purchase } from "@/lib/aw-invoice.server";
import { GST_STATES } from "@/lib/aw-invoice";
import { saveBase64File } from "@/lib/save-file";

const rupees = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);

const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

const STATUS: Record<string, string> = {
  active: "Active",
  expired: "Ended",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export function MyPurchases() {
  const q = useQuery({ queryKey: ["aw-purchases"], queryFn: () => getMyPurchases() });
  if (!q.data?.ready || !q.data.purchases.length) return null;
  return (
    <section className="rounded-3xl border border-border/50 bg-white/80 p-5 dark:bg-black/30">
      <h2 className="text-lg font-extrabold">Your purchases</h2>
      <p className="text-sm text-muted-foreground">
        {q.data.invoices
          ? "Download a GST invoice for anything you paid for. Add your GSTIN first if you need it on the invoice."
          : "GST invoices will be available here soon."}
      </p>
      <ul className="mt-3 divide-y divide-border/60">
        {q.data.purchases.map((p) => (
          <PurchaseRow key={p.id} p={p} />
        ))}
      </ul>
    </section>
  );
}

function PurchaseRow({ p }: { p: Purchase }) {
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const f = await getMyInvoice({ data: { id: p.id } });
      saveBase64File(f.base64, f.filename);
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  const paid =
    p.source === "admin"
      ? "Given by FlashGyan"
      : p.source === "coupon"
        ? `Free with ${p.coupon_code ?? "a coupon"}`
        : rupees(p.amount_paise);

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-semibold">{p.plan_name}</div>
          <div className="text-xs text-muted-foreground">
            {dateText(p.paid_at)} · {paid}
            {p.source === "razorpay" && p.discount_paise > 0 && p.coupon_code
              ? ` (${rupees(p.discount_paise)} off with ${p.coupon_code})`
              : ""}{" "}
            · {STATUS[p.status] ?? p.status}
            {p.invoice_no ? ` · Invoice ${p.invoice_no}` : ""}
          </div>
        </div>
        {p.can_invoice && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold"
            >
              <Pencil className="h-3.5 w-3.5" /> GST details
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void download()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}
              Invoice
            </button>
          </div>
        )}
      </div>
      {editing && <BillingForm p={p} onDone={() => setEditing(false)} />}
    </li>
  );
}

function BillingForm({ p, onDone }: { p: Purchase; onDone: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(p.billing.name ?? "");
  const [gstin, setGstin] = useState(p.billing.gstin ?? "");
  const [state, setState] = useState(p.billing.state ?? "");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await saveMyBilling({ data: { id: p.id, name, gstin, state } });
      toast.success("Saved. Your invoice will show these details.");
      await qc.invalidateQueries({ queryKey: ["aw-purchases"] });
      onDone();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="mt-3 grid gap-2 rounded-2xl bg-muted/40 p-3 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Name or business name"
        aria-label="Name on the invoice"
        className="h-10 rounded-xl border border-input bg-background px-3 text-sm"
      />
      <input
        value={gstin}
        onChange={(e) => setGstin(e.target.value.toUpperCase())}
        placeholder="GSTIN (optional)"
        aria-label="GSTIN"
        maxLength={15}
        className="h-10 rounded-xl border border-input bg-background px-3 text-sm uppercase"
      />
      <select
        value={state}
        onChange={(e) => setState(e.target.value)}
        aria-label="State"
        className="h-10 rounded-xl border border-input bg-background px-3 text-sm"
      >
        <option value="">State (optional)</option>
        {GST_STATES.map(([code, n]) => (
          <option key={code} value={n}>
            {n}
          </option>
        ))}
      </select>
      <div className="flex gap-2 sm:col-span-3">
        <button
          type="submit"
          disabled={busy}
          className="h-9 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white disabled:opacity-60"
        >
          Save
        </button>
        <button type="button" onClick={onDone} className="h-9 rounded-xl px-3 text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}
