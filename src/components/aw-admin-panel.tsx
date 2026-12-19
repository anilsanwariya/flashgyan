// Admin → Mains answer writing: plans students buy, and sales (bought or given).
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileDown, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  adminDeletePlan,
  adminGetPlans,
  adminGetSales,
  adminGrantPlan,
  adminSavePlan,
  adminSetSaleStatus,
} from "@/lib/aw-plans.functions";
import type { Plan, PlanInput, SubscriptionStatus } from "@/lib/aw-plans.server";
import { CopiesSection, QuestionsSection } from "@/components/aw-admin-questions";
import { StaffSection } from "@/components/aw-admin-staff";
import { RenewalsPanel } from "@/components/aw-admin-renewals";
import { CallsSection } from "@/components/aw-admin-calls";
import { SeriesSection } from "@/components/aw-admin-series";
import { CouponsSection } from "@/components/aw-admin-coupons";
import { OverviewSection } from "@/components/aw-admin-overview";
import { saveBase64File } from "@/lib/save-file";
import { adminGetInvoice } from "@/lib/aw-invoice.functions";

const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const dateText = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "—";

export type AwSection =
  | "overview"
  | "questions"
  | "copies"
  | "plans"
  | "series"
  | "sales"
  | "coupons"
  | "staff"
  | "calls";

export function AnswerWritingAdmin({ section }: { section: AwSection }) {
  const plans = useQuery({ queryKey: ["aw-admin-plans"], queryFn: () => adminGetPlans() });
  return (
    <div className="space-y-4">
      {plans.data && !plans.data.ready && (
        <Notice>
          <p>
            Run{" "}
            <code className="break-all">
              supabase/run-by-hand/2026-12-17_student_accounts_and_answer_writing.sql
            </code>{" "}
            in Lovable's SQL editor to start using answer writing. It holds every answer-writing
            migration in one go. If it already ran without an error, reload this page in a minute.
          </p>
          {plans.data.reason && (
            <p className="mt-2 text-xs opacity-80">Database says: {plans.data.reason}</p>
          )}
        </Notice>
      )}
      {plans.data?.ready && !plans.data.payments && (
        <Notice>
          Payments aren't set up: add <code>RAZORPAY_KEY_ID</code>, <code>RAZORPAY_KEY_SECRET</code>{" "}
          and <code>RAZORPAY_WEBHOOK_SECRET</code> in Lovable's secrets. Until then students see the
          plans with "Payments open soon", and you can still give plans by hand in Sales.
        </Notice>
      )}
      {plans.isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : plans.error ? (
        <p className="text-sm text-destructive">{errText(plans.error)}</p>
      ) : section === "overview" ? (
        <OverviewSection />
      ) : section === "questions" ? (
        <QuestionsSection plans={plans.data?.plans ?? []} />
      ) : section === "copies" ? (
        <CopiesSection />
      ) : section === "calls" ? (
        <CallsSection />
      ) : section === "series" ? (
        <SeriesSection />
      ) : section === "staff" ? (
        <StaffSection />
      ) : section === "coupons" ? (
        <CouponsSection plans={plans.data?.plans ?? []} />
      ) : section === "plans" ? (
        <PlansSection plans={plans.data?.plans ?? []} ready={Boolean(plans.data?.ready)} />
      ) : (
        <SalesSection plans={plans.data?.plans ?? []} />
      )}
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-sm">
      {children}
    </div>
  );
}

// ---------- Plans ----------

const BLANK: PlanInput = {
  name: "",
  description: "",
  price_paise: 49900,
  validity_days: 30,
  daily_answers: 1,
  paper_credits: 0,
  call_credits: 0,
  ai_precheck: true,
  ai_audit: true,
  on_sale: false,
  position: 0,
};

function PlansSection({ plans, ready }: { plans: Plan[]; ready: boolean }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<PlanInput | null>(null);

  async function remove(p: Plan) {
    if (!confirm(`Delete "${p.name}"? A plan someone bought is taken off sale instead.`)) return;
    try {
      const { result } = await adminDeletePlan({ data: { id: p.id } });
      toast.success(
        result === "deleted" ? "Plan deleted" : "Someone bought it, so it's taken off sale",
      );
      await qc.invalidateQueries({ queryKey: ["aw-admin-plans"] });
    } catch (e) {
      toast.error(errText(e));
    }
  }

  return (
    <div className="space-y-4">
      {editing ? (
        <PlanForm initial={editing} onDone={() => setEditing(null)} />
      ) : (
        <Button disabled={!ready} onClick={() => setEditing({ ...BLANK, position: plans.length })}>
          <Plus className="h-4 w-4 mr-1" /> New plan
        </Button>
      )}
      {plans.length === 0 && ready && !editing && (
        <p className="text-sm text-muted-foreground">No plans yet.</p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {plans.map((p) => (
          <div key={p.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold">{p.name}</h3>
                <p className="text-sm text-muted-foreground">
                  {rupees(p.price_paise)} · {p.validity_days} days ·{" "}
                  {p.on_sale ? (
                    <span className="text-emerald-700 font-medium">On sale</span>
                  ) : (
                    "Not on sale"
                  )}
                </p>
              </div>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditing(p)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Delete"
                  onClick={() => void remove(p)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <p className="mt-2 text-sm">
              {p.daily_answers} answer(s)/day · {p.paper_credits} full paper(s) · {p.call_credits}{" "}
              call(s){p.ai_precheck ? " · AI pre-check" : ""}
              {p.ai_audit ? " · AI audit" : ""}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function PlanForm({ initial, onDone }: { initial: PlanInput; onDone: () => void }) {
  const qc = useQueryClient();
  const [p, setP] = useState<PlanInput>(initial);
  const [price, setPrice] = useState(String(initial.price_paise / 100));
  const [saving, setSaving] = useState(false);
  const num = (k: keyof PlanInput) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setP({ ...p, [k]: Math.max(0, Math.round(Number(e.target.value) || 0)) });

  async function save() {
    setSaving(true);
    try {
      const price_paise = Math.round(Number(price) * 100);
      if (!Number.isFinite(price_paise) || price_paise < 100)
        throw new Error("Price must be at least ₹1");
      const { id, ...rest } = p as PlanInput & { id?: string };
      await adminSavePlan({ data: { ...(id ? { id } : {}), ...pickPlan(rest), price_paise } });
      toast.success("Plan saved");
      await qc.invalidateQueries({ queryKey: ["aw-admin-plans"] });
      onDone();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setSaving(false);
    }
  }

  const field = (label: string, k: keyof PlanInput, hint?: string) => (
    <div className="space-y-1">
      <Label htmlFor={`aw-${k}`}>{label}</Label>
      <Input id={`aw-${k}`} type="number" min={0} value={Number(p[k])} onChange={num(k)} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );

  return (
    <div className="rounded-2xl border border-border bg-card p-4 space-y-4">
      <h3 className="font-semibold">
        {(initial as { id?: string }).id ? "Edit plan" : "New plan"}
      </h3>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="aw-name">Name</Label>
          <Input
            id="aw-name"
            value={p.name}
            onChange={(e) => setP({ ...p, name: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="aw-price">Price in ₹ (GST included)</Label>
          <Input
            id="aw-price"
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="aw-desc">Description</Label>
        <Textarea
          id="aw-desc"
          rows={2}
          value={p.description}
          onChange={(e) => setP({ ...p, description: e.target.value })}
        />
      </div>
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        {field("Valid for (days)", "validity_days")}
        {field("Answers a day", "daily_answers", "Unused ones expire each day")}
        {field("Full paper checks", "paper_credits", "Answer sheets from any test series")}
        {field("Mentorship calls", "call_credits")}
        {field("Order on the page", "position", "Lower comes first")}
      </div>
      <div className="flex flex-wrap gap-5">
        {(
          [
            ["AI pre-check for evaluators", "ai_precheck"],
            ["AI audit of checked copies", "ai_audit"],
            ["On sale", "on_sale"],
          ] as const
        ).map(([label, k]) => (
          <label key={k} className="flex items-center gap-2 text-sm">
            <Switch checked={p[k]} onCheckedChange={(v) => setP({ ...p, [k]: v })} /> {label}
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <Button disabled={saving} onClick={() => void save()}>
          {saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Save
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function pickPlan(p: Omit<PlanInput, "id">): Omit<PlanInput, "id"> {
  return {
    name: p.name,
    description: p.description,
    price_paise: p.price_paise,
    validity_days: p.validity_days,
    daily_answers: p.daily_answers,
    paper_credits: p.paper_credits,
    call_credits: p.call_credits,
    ai_precheck: p.ai_precheck,
    ai_audit: p.ai_audit,
    on_sale: p.on_sale,
    position: p.position,
  };
}

// ---------- Sales ----------

const FILTERS: (SubscriptionStatus | "all")[] = [
  "all",
  "active",
  "expired",
  "refunded",
  "cancelled",
  "pending",
];

function SalesSection({ plans }: { plans: Plan[] }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<SubscriptionStatus | "all">("all");
  const sales = useQuery({
    queryKey: ["aw-admin-sales", status],
    queryFn: () => adminGetSales({ data: { status } }),
  });
  const [student, setStudent] = useState("");
  const [planId, setPlanId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function grant() {
    setBusy(true);
    try {
      const r = await adminGrantPlan({ data: { student, plan_id: planId, note } });
      toast.success(`Plan given to ${r.student}`);
      setStudent("");
      setNote("");
      await qc.invalidateQueries({ queryKey: ["aw-admin-sales"] });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function mark(id: string, next: "refunded" | "cancelled") {
    const why = prompt(
      next === "refunded"
        ? "Refund it in Razorpay first. Note (refund id, reason):"
        : "Why is this plan cancelled?",
    );
    if (why === null) return;
    try {
      await adminSetSaleStatus({ data: { id, status: next, note: why } });
      toast.success(next === "refunded" ? "Marked refunded; the plan has ended" : "Plan cancelled");
      await qc.invalidateQueries({ queryKey: ["aw-admin-sales"] });
    } catch (e) {
      toast.error(errText(e));
    }
  }

  async function invoice(id: string) {
    try {
      const f = await adminGetInvoice({ data: { id } });
      saveBase64File(f.base64, f.filename);
    } catch (e) {
      toast.error(errText(e));
    }
  }

  const revenue = (sales.data ?? [])
    .filter((s) => s.source === "razorpay" && (s.status === "active" || s.status === "expired"))
    .reduce((n, s) => n + s.amount_paise, 0);

  return (
    <div className="space-y-5">
      <RenewalsPanel />
      <section className="rounded-2xl border border-border bg-card p-4 space-y-3">
        <h3 className="font-semibold">Give a plan</h3>
        <p className="text-sm text-muted-foreground">
          For a sale made elsewhere, a free plan or a replacement. It starts today, or when the
          student's current copy of the same plan ends. The student needs an account: an email they
          signed up with, or their Telegram @username or id once they've opened Answer writing in
          Telegram.
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          <Input
            placeholder="Email, @username or Telegram id"
            value={student}
            onChange={(e) => setStudent(e.target.value)}
          />
          <select
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            value={planId}
            onChange={(e) => setPlanId(e.target.value)}
          >
            <option value="">Choose a plan</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({rupees(p.price_paise)})
              </option>
            ))}
          </select>
          <Input
            placeholder="Note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <Button disabled={busy || !student.trim() || !planId} onClick={() => void grant()}>
          Give plan
        </Button>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => (
            <Button
              key={f}
              size="sm"
              variant={f === status ? "default" : "outline"}
              onClick={() => setStatus(f)}
            >
              {f === "pending" ? "Unfinished checkouts" : f[0].toUpperCase() + f.slice(1)}
            </Button>
          ))}
          {status === "all" && sales.data && (
            <span className="ml-auto text-sm text-muted-foreground">
              Paid through Razorpay (latest 200): <b>{rupees(revenue)}</b>
            </span>
          )}
        </div>
        {sales.isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : sales.error ? (
          <p className="text-sm text-destructive">{errText(sales.error)}</p>
        ) : !sales.data?.length ? (
          <p className="text-sm text-muted-foreground">Nothing here yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-2">Student</th>
                  <th className="p-2">Plan</th>
                  <th className="p-2">Paid</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Valid</th>
                  <th className="p-2">Payment</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {sales.data.map((s) => (
                  <tr key={s.id} className="border-t border-border align-top">
                    <td className="p-2">{s.student}</td>
                    <td className="p-2">{s.plan.name}</td>
                    <td className="p-2 whitespace-nowrap">
                      {s.source === "admin"
                        ? "Given"
                        : s.source === "coupon"
                          ? "Free (coupon)"
                          : rupees(s.amount_paise)}
                      {s.coupon_code && (
                        <div className="text-xs text-muted-foreground">
                          {s.coupon_code}
                          {s.discount_paise ? `, ${rupees(s.discount_paise)} off` : ""}
                        </div>
                      )}
                    </td>
                    <td className="p-2 capitalize">
                      {s.status}
                      {s.note && (
                        <div className="text-xs text-muted-foreground normal-case">{s.note}</div>
                      )}
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      {dateText(s.starts_at)} – {dateText(s.ends_at)}
                    </td>
                    <td className="p-2 font-mono text-xs">
                      {s.razorpay_payment_id ?? s.razorpay_order_id ?? ""}
                      {s.invoice_no && <div className="font-sans">{s.invoice_no}</div>}
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      {s.source === "razorpay" && s.status !== "pending" && s.amount_paise > 0 && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label="Download invoice"
                          onClick={() => void invoice(s.id)}
                        >
                          <FileDown className="h-4 w-4" />
                        </Button>
                      )}
                      {(s.status === "active" || s.status === "expired") && (
                        <>
                          {s.source === "razorpay" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void mark(s.id, "refunded")}
                            >
                              Refunded
                            </Button>
                          )}
                          {s.status === "active" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void mark(s.id, "cancelled")}
                            >
                              Cancel
                            </Button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
