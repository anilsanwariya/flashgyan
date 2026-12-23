// Admin: evaluators and mentors who check answer copies, their pay per copy,
// their work and what they've earned.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, Loader2, Pencil, Plus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { adminGetStaff, adminMarkPaid, adminSaveStaff } from "@/lib/aw-staff.functions";
import type { StaffAdminRow, StaffRole } from "@/lib/aw-staff.server";
import { RatingText } from "@/components/aw-copy-chat";
import { PayoutsPanel } from "@/components/aw-admin-payouts";
import { LateAlertsPanel } from "@/components/aw-admin-late-alerts";
import { FeedbackAdmin } from "@/components/aw-feedback-snippets";

const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

type Form = {
  user_id?: string;
  account: string;
  role: StaffRole;
  name: string;
  phone: string;
  rate_daily: string;
  rate_paper: string;
  rate_call: string;
  active: boolean;
};

const BLANK: Form = {
  account: "",
  role: "evaluator",
  name: "",
  phone: "",
  rate_daily: "20",
  rate_paper: "150",
  rate_call: "300",
  active: true,
};

const KEY = ["aw-admin-staff"];

export function StaffSection() {
  const qc = useQueryClient();
  const staff = useQuery({ queryKey: KEY, queryFn: () => adminGetStaff() });
  const [editing, setEditing] = useState<Form | null>(null);

  if (staff.isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;
  if (staff.error) return <p className="text-sm text-destructive">{errText(staff.error)}</p>;
  if (!staff.data?.ready) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-sm">
        Run the migration <code>20261231120000_answer_writing_staff.sql</code> in Lovable's SQL
        editor (after <code>20261231110000_answer_writing_copies.sql</code>) to add checking staff.
      </div>
    );
  }
  const rows = staff.data.staff;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => setEditing({ ...BLANK })}>
          <Plus className="h-4 w-4" /> Add staff
        </Button>
        <a
          href="/checking"
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1 text-sm font-semibold text-teal-700"
        >
          Checking page <ExternalLink className="h-3.5 w-3.5" />
        </a>
        <span className="text-xs text-muted-foreground">
          Staff sign in on the Account page, then check copies at /checking.
        </span>
      </div>
      {editing && <StaffForm initial={editing} onDone={() => setEditing(null)} />}
      {!rows.length ? (
        <p className="text-sm text-muted-foreground">No checking staff yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-2">Name</th>
                <th className="p-2">Role</th>
                <th className="p-2">Pay per copy</th>
                <th className="p-2">Now / with mentor / done</th>
                <th className="p-2">Late</th>
                <th className="p-2">Rating</th>
                <th className="p-2">Unpaid</th>
                <th className="p-2">Paid</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <StaffRow
                  key={s.user_id}
                  s={s}
                  asOf={staff.data?.as_of}
                  onEdit={() => setEditing(toForm(s))}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        A checker earns their rate when a mentor approves the copy; a mentor's own checking goes to
        the student without a second approval. Pay outside the site, then mark it paid below, or
        mark everyone's unpaid total paid from their row.
      </p>
      {rows.length > 0 && <LateAlertsPanel />}
      {rows.length > 0 && <FeedbackAdmin />}
      {rows.length > 0 && (
        <PayoutsPanel onPaid={() => void qc.invalidateQueries({ queryKey: KEY })} />
      )}
    </div>
  );
}

function toForm(s: StaffAdminRow): Form {
  return {
    user_id: s.user_id,
    account: s.account,
    role: s.role,
    name: s.name,
    phone: s.phone,
    rate_daily: String(s.rate_daily_paise / 100),
    rate_paper: String(s.rate_paper_paise / 100),
    rate_call: String((s.rate_call_paise ?? 0) / 100),
    active: s.active,
  };
}

function StaffRow({ s, asOf, onEdit }: { s: StaffAdminRow; asOf?: string; onEdit: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  async function pay() {
    if (!window.confirm(`Mark ${rupees(s.unpaid_paise)} as paid to ${s.name}?`)) return;
    setBusy(true);
    try {
      const r = await adminMarkPaid({ data: { staff_id: s.user_id, as_of: asOf } });
      toast.success(`${rupees(r.paise)} for ${r.copies} copies and calls marked paid`);
      await Promise.all([
        qc.invalidateQueries({ queryKey: KEY }),
        qc.invalidateQueries({ queryKey: ["aw-admin-payout-preview"] }),
        qc.invalidateQueries({ queryKey: ["aw-admin-payout-history"] }),
      ]);
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <tr className={`border-t ${s.active ? "" : "opacity-60"}`}>
      <td className="p-2">
        <div className="font-semibold">{s.name}</div>
        <div className="text-xs text-muted-foreground">
          {s.account}
          {s.phone && ` · ${s.phone}`}
        </div>
      </td>
      <td className="p-2 capitalize">
        {s.role}
        {!s.active && " (off)"}
      </td>
      <td className="p-2 text-xs">
        {rupees(s.rate_daily_paise)} daily · {rupees(s.rate_paper_paise)} paper
        {s.role === "mentor" &&
          s.rate_call_paise !== null &&
          ` · ${rupees(s.rate_call_paise)} call`}
      </td>
      <td className="p-2">
        {s.work ? `${s.work.checking} / ${s.work.in_review} / ${s.work.done}` : "—"}
      </td>
      <td className={`p-2 ${s.work?.late ? "font-bold text-red-700" : ""}`}>{s.work?.late ?? 0}</td>
      <td className="p-2 whitespace-nowrap text-xs">
        {s.work ? <RatingText r={s.work.rating} /> : "—"}
      </td>
      <td className="p-2 font-semibold">{rupees(s.unpaid_paise)}</td>
      <td className="p-2">{rupees(s.paid_paise)}</td>
      <td className="p-2 whitespace-nowrap">
        <Button size="sm" variant="ghost" onClick={onEdit} aria-label={`Edit ${s.name}`}>
          <Pencil className="h-4 w-4" />
        </Button>
        {s.unpaid_paise > 0 && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void pay()}>
            <Wallet className="h-4 w-4" /> Paid
          </Button>
        )}
      </td>
    </tr>
  );
}

function StaffForm({ initial, onDone }: { initial: Form; onDone: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const paise = (v: string) => Math.round(Number(v || 0) * 100);

  async function save() {
    setBusy(true);
    try {
      await adminSaveStaff({
        data: {
          ...(f.user_id ? { user_id: f.user_id } : { account: f.account }),
          role: f.role,
          name: f.name,
          phone: f.phone,
          rate_daily_paise: paise(f.rate_daily),
          rate_paper_paise: paise(f.rate_paper),
          rate_call_paise: paise(f.rate_call),
          active: f.active,
        },
      });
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
    <div className="space-y-3 rounded-xl border p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Account</Label>
          <Input
            value={f.account}
            disabled={Boolean(f.user_id)}
            onChange={(e) => set("account", e.target.value)}
            placeholder="Email, Telegram @username or Telegram id"
          />
          {!f.user_id && (
            <p className="mt-1 text-xs text-muted-foreground">
              They sign up on the Account page first.
            </p>
          )}
        </div>
        <div>
          <Label>Name</Label>
          <Input value={f.name} onChange={(e) => set("name", e.target.value)} />
        </div>
        <div>
          <Label>Phone</Label>
          <Input value={f.phone} onChange={(e) => set("phone", e.target.value)} />
        </div>
        <div>
          <Label>Role</Label>
          <div className="mt-1 flex gap-2">
            {(["evaluator", "mentor"] as const).map((r) => (
              <Button
                key={r}
                type="button"
                size="sm"
                variant={f.role === r ? "default" : "outline"}
                onClick={() => set("role", r)}
                className="capitalize"
              >
                {r}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <Label>Pay per daily answer (₹)</Label>
          <Input
            inputMode="decimal"
            value={f.rate_daily}
            onChange={(e) => set("rate_daily", e.target.value)}
          />
        </div>
        <div>
          <Label>Pay per full paper (₹)</Label>
          <Input
            inputMode="decimal"
            value={f.rate_paper}
            onChange={(e) => set("rate_paper", e.target.value)}
          />
        </div>
        {f.role === "mentor" && (
          <div>
            <Label>Pay per mentorship call (₹)</Label>
            <Input
              inputMode="decimal"
              value={f.rate_call}
              onChange={(e) => set("rate_call", e.target.value)}
            />
          </div>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={f.active} onCheckedChange={(v) => set("active", v)} /> Active (switching
        off puts the copies they hold back in the queue)
      </label>
      <p className="text-xs text-muted-foreground">
        Mentors also approve evaluators' checking, send copies back, and see the team's work.
      </p>
      <div className="flex gap-2">
        <Button disabled={busy || !f.name.trim()} onClick={() => void save()}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
