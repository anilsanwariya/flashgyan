// Admin: late-copy alerts on Telegram. Mentors (and the evaluator holding a
// copy) are told when a copy passes the warning hours and again at two days.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { adminGetLateAlerts, adminSaveLateAlerts } from "@/lib/aw-late-alerts.functions";
import {
  LATE_HOURS,
  MAX_WARN_HOURS,
  MIN_WARN_HOURS,
  type LateSettings,
} from "@/lib/aw-late-alerts";

const KEY = ["aw-admin-late-alerts"];
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
      {children}
    </p>
  );
}

export function LateAlertsPanel() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: () => adminGetLateAlerts() });
  const [draft, setDraft] = useState<{ enabled: boolean; warn_hours: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const saved = q.data?.settings;
  const d = draft ?? (saved ? { ...saved, warn_hours: String(saved.warn_hours) } : null);
  const hours = Number(d?.warn_hours);
  const hoursOk = Number.isInteger(hours) && hours >= MIN_WARN_HOURS && hours <= MAX_WARN_HOURS;

  async function save() {
    if (!d || !hoursOk) return;
    setBusy(true);
    try {
      const s: LateSettings = { enabled: d.enabled, warn_hours: hours };
      await adminSaveLateAlerts({ data: s });
      toast.success("Saved");
      setDraft(null);
      await qc.invalidateQueries({ queryKey: KEY });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div>
        <h3 className="font-semibold">Late-copy alerts on Telegram</h3>
        <p className="text-xs text-muted-foreground">
          Mentors get a message listing copies not yet back with their students once they've waited
          the hours below, and again once they pass {LATE_HOURS} hours. The evaluator checking a
          copy is told about theirs. Each copy is flagged once at each stage.
        </p>
      </div>
      {q.isLoading && <Loader2 className="h-5 w-5 animate-spin" />}
      {q.error && <p className="text-sm text-destructive">{errText(q.error)}</p>}
      {q.data && !q.data.ready && (
        <Notice>
          Run <code>20261231240000_answer_writing_late_alerts.sql</code> in Lovable's SQL editor to
          send late-copy alerts.
        </Notice>
      )}
      {q.data && !q.data.bot && (
        <Notice>The website has no TELEGRAM_BOT_TOKEN, so no alerts can be sent.</Notice>
      )}
      {q.data && q.data.mentors_without_telegram.length > 0 && (
        <Notice>
          No Telegram linked, so no alerts for: {q.data.mentors_without_telegram.join(", ")}. They
          link it from the Account page.
        </Notice>
      )}
      {q.data && d && (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={d.enabled} onCheckedChange={(v) => setDraft({ ...d, enabled: v })} />
              Send alerts
            </label>
            <div className="space-y-1">
              <Label htmlFor="aw-late-hours">First alert after (hours)</Label>
              <Input
                id="aw-late-hours"
                type="number"
                inputMode="numeric"
                min={MIN_WARN_HOURS}
                max={MAX_WARN_HOURS}
                className="w-28"
                value={d.warn_hours}
                onChange={(e) => setDraft({ ...d, warn_hours: e.target.value })}
              />
            </div>
            <Button disabled={busy || !draft || !hoursOk} onClick={() => void save()}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
            </Button>
          </div>
          {!hoursOk && (
            <p className="text-xs text-destructive">
              Between {MIN_WARN_HOURS} and {MAX_WARN_HOURS} hours.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Waiting now: {q.data.now.warn} past {q.data.settings.warn_hours} hours ·{" "}
            <span className={q.data.now.late ? "font-semibold text-red-700 dark:text-red-400" : ""}>
              {q.data.now.late} late
            </span>
            {q.data.ready &&
              ` · flagged in the last 7 days: ${q.data.week.warn} early, ${q.data.week.late} late`}
            . Alerts go out with the background schedule, every five minutes.
          </p>
        </>
      )}
    </section>
  );
}
