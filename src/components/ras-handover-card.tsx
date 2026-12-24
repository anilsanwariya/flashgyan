// TASK-025: Admin → Home → the switch that hands answer writing, SAATHI, checking and student
// accounts over to RAS Bandhu.
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { getRasHandover, saveRasHandover } from "@/lib/ras-handover.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { RasHandover } from "../../supabase/functions/_shared/ras-handover.ts";

const KEY = ["rasHandover"];

export function RasHandoverCard() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: () => getRasHandover() });
  const [form, setForm] = useState<RasHandover | null>(null);
  useEffect(() => {
    if (q.data && !form) setForm(q.data);
  }, [q.data, form]);

  const save = useMutation({
    mutationFn: (f: RasHandover) => saveRasHandover({ data: f }),
    onSuccess: (saved) => {
      setForm(saved);
      toast.success(saved.on ? "Hand-over is on" : "Hand-over saved (off)");
      void qc.invalidateQueries({ queryKey: KEY });
      void qc.invalidateQueries({ queryKey: ["homeData"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (!form) return null;
  const changed = JSON.stringify(form) !== JSON.stringify(q.data);
  return (
    <section className="rounded-2xl border border-border bg-card p-4 space-y-3">
      <div>
        <h2 className="font-semibold">RAS Bandhu hand-over</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          When on, the answer writing, SAATHI, checking and account pages open the same page on RAS
          Bandhu, their homepage cards are hidden, answer writing reminders and late-copy alerts
          stop, and the bot answers /ask, /answer, /check, /copy, /reminders and answer photos with
          a link to the RAS Bandhu bot. Flashcards, MCQs, current affairs, the atlas and the admin
          pages stay as they are. Before turning it on, finish or move the copies still waiting for
          checking here. Turning it off undoes all of it.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-3">
        <Label htmlFor="ras-handover-on" className="text-sm font-medium">
          Send these features to RAS Bandhu
        </Label>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{form.on ? "On" : "Off"}</span>
          <Switch
            id="ras-handover-on"
            checked={form.on}
            onCheckedChange={(on) => setForm({ ...form, on })}
          />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="ras-handover-site">RAS Bandhu website</Label>
          <Input
            id="ras-handover-site"
            value={form.site}
            inputMode="url"
            placeholder="https://rasbandhu.com"
            onChange={(e) => setForm({ ...form, site: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ras-handover-bot">RAS Bandhu bot username</Label>
          <Input
            id="ras-handover-bot"
            value={form.bot}
            placeholder="RasBandhuBot"
            onChange={(e) => setForm({ ...form, bot: e.target.value })}
          />
        </div>
      </div>
      <div className="flex justify-end">
        <Button
          onClick={() => {
            if (form.on && !q.data?.on && !window.confirm("Send these features to RAS Bandhu now?"))
              return;
            save.mutate(form);
          }}
          disabled={!changed || save.isPending}
        >
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save hand-over
        </Button>
      </div>
    </section>
  );
}
