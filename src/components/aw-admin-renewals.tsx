// Admin: who's due to renew. Plans ending within a week with nothing bought
// after them, students whose plan ended in the last 30 days and have none
// now, and how many renewed in the last 30 days.
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { adminGetRenewals } from "@/lib/aw-plans.functions";
import type { RenewalRow } from "@/lib/aw-renewal.server";
import { LAPSED_DAYS, RENEW_SOON_DAYS } from "@/lib/aw-renewal";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });

function List({
  title,
  rows,
  total,
  empty,
  verb,
}: {
  title: string;
  rows: RenewalRow[];
  total: number;
  empty: string;
  verb: string;
}) {
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <h4 className="text-sm font-semibold">
        {title} ({total})
      </h4>
      {!rows.length ? (
        <p className="text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border text-sm">
          {rows.map((r) => (
            <li key={`${r.user_id}:${r.ends_at}`} className="flex items-center gap-2 px-2 py-1.5">
              <span className="min-w-0 flex-1 truncate" title={r.student}>
                {r.student}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {r.plan} · {verb} {day(r.ends_at)}
              </span>
            </li>
          ))}
          {total > rows.length && (
            <li className="px-2 py-1.5 text-xs text-muted-foreground">
              …and {total - rows.length} more
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

export function RenewalsPanel() {
  const q = useQuery({ queryKey: ["aw-admin-renewals"], queryFn: () => adminGetRenewals() });
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div>
        <h3 className="font-semibold">Renewals</h3>
        <p className="text-sm text-muted-foreground">
          A student who buys a plan they already have gets it added after their current one ends.
          Students with a plan ending soon get a renew button on the page and, with Telegram, a
          reminder 3 days before.
        </p>
      </div>
      {q.isLoading && <Loader2 className="h-5 w-5 animate-spin" />}
      {q.error && <p className="text-sm text-destructive">{errText(q.error)}</p>}
      {q.data?.ready && (
        <>
          <p className="text-sm">
            <b>{q.data.renewed}</b> renewal{q.data.renewed === 1 ? "" : "s"} in the last{" "}
            {LAPSED_DAYS} days.
          </p>
          <div className="flex flex-col gap-4 md:flex-row">
            <List
              title={`Ending in ${RENEW_SOON_DAYS} days, not renewed`}
              rows={q.data.due}
              total={q.data.due_total}
              empty="None right now."
              verb="ends"
            />
            <List
              title={`Ended in the last ${LAPSED_DAYS} days, no plan now`}
              rows={q.data.lapsed}
              total={q.data.lapsed_total}
              empty="None right now."
              verb="ended"
            />
          </div>
        </>
      )}
    </section>
  );
}
