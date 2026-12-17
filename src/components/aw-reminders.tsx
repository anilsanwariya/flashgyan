// Telegram reminders: the student's on/off switch, and the admin's settings.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bell, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  adminGetReminders,
  adminSaveReminders,
  getMyReminders,
  setMyReminders,
} from "@/lib/aw-reminders.functions";
import type { ReminderSettings } from "@/lib/aw-reminders";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const MY_KEY = ["aw-my-reminders"];
const ADMIN_KEY = ["aw-admin-reminders"];

export function RemindersSwitch() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: MY_KEY, queryFn: () => getMyReminders(), staleTime: 60_000 });
  const [busy, setBusy] = useState(false);
  if (!q.data?.ready) return null;
  const r = q.data;

  async function change(on: boolean) {
    setBusy(true);
    try {
      qc.setQueryData(MY_KEY, await setMyReminders({ data: { on } }));
      toast.success(on ? "Reminders are on." : "Reminders are off.");
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex items-start gap-3 rounded-2xl border border-border/60 bg-white/70 p-4 dark:bg-black/20">
      <Bell className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" aria-hidden />
      <div className="min-w-0 flex-1">
        <label htmlFor="aw-reminders" className="font-semibold">
          Reminders on Telegram
        </label>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {r.linked
            ? "Today's questions in the morning, a nudge in the evening if you haven't sent an answer, before a test closes, and before your plan ends with checks or calls unused. In the bot: /reminders off."
            : "Connect Telegram on your account page to get today's questions, evening nudges and test deadlines there."}
        </p>
      </div>
      <Switch
        id="aw-reminders"
        checked={r.linked && r.on}
        disabled={!r.linked || busy}
        onCheckedChange={(v) => void change(v)}
      />
    </section>
  );
}

export function RemindersAdmin() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ADMIN_KEY, queryFn: () => adminGetReminders() });
  const [draft, setDraft] = useState<ReminderSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const d = draft ?? q.data?.settings ?? null;

  async function save() {
    if (!d) return;
    setBusy(true);
    try {
      await adminSaveReminders({ data: d });
      toast.success("Saved");
      setDraft(null);
      await qc.invalidateQueries({ queryKey: ADMIN_KEY });
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border p-4">
      <div>
        <h3 className="font-semibold">Reminders on Telegram</h3>
        <p className="text-sm text-muted-foreground">
          Sent by the bot to students with a plan and a linked Telegram (India time): the morning
          note with the day's questions and answers left, the evening nudge if none were sent, a
          reminder 6 hours before a test closes if the sheet isn't sent, and one 3 days before a
          plan ends with checks or calls unused. Each is sent once; students can turn them off.
        </p>
      </div>
      {q.isLoading && <Loader2 className="h-5 w-5 animate-spin" />}
      {q.error && <p className="text-sm text-destructive">{errText(q.error)}</p>}
      {q.data && !q.data.ready && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
          Run the 20261231220000_answer_writing_reminders migration to send reminders.
        </p>
      )}
      {q.data && !q.data.bot && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
          The website has no TELEGRAM_BOT_TOKEN, so no reminders can be sent.
        </p>
      )}
      {q.data?.ready && d && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex items-center gap-2 self-end text-sm">
              <Switch checked={d.enabled} onCheckedChange={(v) => setDraft({ ...d, enabled: v })} />
              Send reminders
            </label>
            <div className="space-y-1">
              <Label htmlFor="aw-rem-morning">Morning note at</Label>
              <Input
                id="aw-rem-morning"
                type="time"
                value={d.morning}
                onChange={(e) => setDraft({ ...d, morning: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="aw-rem-evening">Evening nudge at</Label>
              <Input
                id="aw-rem-evening"
                type="time"
                value={d.evening}
                onChange={(e) => setDraft({ ...d, evening: e.target.value })}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={busy || !draft} onClick={() => void save()}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
            </Button>
            <span className="text-xs text-muted-foreground">
              Last 7 days: {q.data.week.morning} morning · {q.data.week.evening} evening ·{" "}
              {q.data.week.test} test · {q.data.week.plan_end} plan ending · {q.data.turned_off}{" "}
              student{q.data.turned_off === 1 ? "" : "s"} turned them off
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Reminders go out with the background schedule (Admin → Current affairs), every five
            minutes.
          </p>
        </>
      )}
    </section>
  );
}
