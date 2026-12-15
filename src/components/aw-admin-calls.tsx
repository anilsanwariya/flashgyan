// Admin: every mentorship call, by status.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { adminGetCalls } from "@/lib/aw-calls.functions";
import { CALL_STATUS_TEXT, type CallStatus } from "@/lib/aw-calls";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const timeText = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";
const FILTERS: (CallStatus | "all")[] = [
  "requested",
  "scheduled",
  "done",
  "missed",
  "cancelled",
  "all",
];

export function CallsSection() {
  const [status, setStatus] = useState<CallStatus | "all">("requested");
  const calls = useQuery({
    queryKey: ["aw-admin-calls", status],
    queryFn: () => adminGetCalls({ data: { status } }),
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setStatus(f)}
            className={`h-9 rounded-full border px-3 text-sm ${
              status === f ? "border-primary bg-primary text-primary-foreground" : ""
            }`}
          >
            {f === "all" ? "All" : CALL_STATUS_TEXT[f]}
          </button>
        ))}
      </div>
      {calls.isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : calls.error ? (
        <p className="text-sm text-destructive">{errText(calls.error)}</p>
      ) : !calls.data?.ready ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
          Run the migration <code>20261231130000_answer_writing_calls.sql</code> in Lovable's SQL
          editor (after <code>20261231120000_answer_writing_staff.sql</code>) to open mentorship
          calls.
        </div>
      ) : !calls.data.calls.length ? (
        <p className="text-sm text-muted-foreground">No calls.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-2">Student</th>
                <th className="p-2">Topic</th>
                <th className="p-2">Status</th>
                <th className="p-2">When</th>
                <th className="p-2">Mentor</th>
                <th className="p-2">Asked</th>
              </tr>
            </thead>
            <tbody>
              {calls.data.calls.map((c) => (
                <tr key={c.id} className="border-t align-top">
                  <td className="p-2">
                    <div>{c.student}</div>
                    <div className="text-xs text-muted-foreground">{c.phone}</div>
                  </td>
                  <td className="max-w-xs p-2">
                    <div className="line-clamp-3">{c.topic}</div>
                    {c.notes && (
                      <div className="mt-1 line-clamp-3 text-xs text-muted-foreground">
                        Notes: {c.notes}
                      </div>
                    )}
                    {c.cancel_reason && (
                      <div className="mt-1 text-xs text-muted-foreground">{c.cancel_reason}</div>
                    )}
                  </td>
                  <td className="p-2">{CALL_STATUS_TEXT[c.status]}</td>
                  <td className="p-2">
                    {timeText(c.scheduled_at)}
                    {c.mode && (
                      <div className="text-xs text-muted-foreground">
                        {c.mode === "video" ? "Video" : "Phone"}
                      </div>
                    )}
                  </td>
                  <td className="p-2">{c.mentor ?? "—"}</td>
                  <td className="p-2">{timeText(c.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
