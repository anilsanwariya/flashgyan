// Browser side of the answer writing AI routes (pre-check, audit): posts the
// copy id with the staff member's session and reads the streamed events.
import { supabase } from "@/integrations/supabase/client";

type Streamed = { type: string; message?: string };

export async function streamCopyAi<E extends Streamed, D extends E>(
  url: string,
  copyId: string,
  onEvent: (e: E) => void,
  isDone: (e: E) => e is D,
): Promise<D> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${data.session?.access_token ?? ""}`,
    },
    body: JSON.stringify({ copy_id: copyId }),
  });
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "This isn't available right now. Try again in a minute.");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const ev = JSON.parse(line) as E;
      if (isDone(ev)) return ev;
      if (ev.type === "error") throw new Error(ev.message ?? "Failed");
      onEvent(ev);
    }
  }
  throw new Error("It stopped unexpectedly. Try again.");
}
