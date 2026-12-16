// Server-only: the shared parts of the answer writing AI routes (pre-check,
// audit): who is calling, which copy, and a streamed reply with pings so a
// minute-long AI call isn't cut off by an idle connection.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// The signed-in caller (Bearer token), or a JSON error response.
export async function callerFrom(request: Request): Promise<string | Response> {
  const token = /^Bearer\s+(\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  let userId: string | undefined;
  try {
    userId = token ? (await supabaseAdmin.auth.getUser(token)).data.user?.id : undefined;
  } catch {
    return Response.json({ error: "Couldn't check your sign-in. Try again." }, { status: 503 });
  }
  return userId ?? Response.json({ error: "Sign in again." }, { status: 401 });
}

// The copy id in the JSON body, or a JSON error response.
export async function copyIdFrom(request: Request): Promise<string | Response> {
  try {
    const body = (await request.json()) as { copy_id?: unknown };
    if (typeof body.copy_id === "string" && /^[0-9a-f-]{36}$/.test(body.copy_id))
      return body.copy_id;
  } catch {
    // fall through
  }
  return Response.json({ error: "Invalid request." }, { status: 400 });
}

// Newline-delimited JSON events, with { type: "ping" } every 15 seconds.
export function eventStream<E extends { type: string }>(
  label: string,
  run: (emit: (event: E) => void) => Promise<void>,
  onCrash: (emit: (event: E) => void) => void,
): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: E) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // the page was closed
        }
      };
      const ping = setInterval(() => emit({ type: "ping" } as E), 15_000);
      try {
        await run(emit);
      } catch (e) {
        console.error(`answer writing ${label}:`, e);
        onCrash(emit);
      } finally {
        clearInterval(ping);
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
