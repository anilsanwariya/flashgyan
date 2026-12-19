// Server-only: the knowledge bridge's endpoints for RAS Bandhu (ADR-054, ADR-055). Each request is
// signed with KB_BRIDGE_SECRET over its raw body and carries a timestamp; anything unsigned,
// badly signed or older than five minutes is refused before any work. It only reads: it
// returns passages or a syllabus topic and can't change the knowledge base. FlashGyan pays for
// embedding the question (Gemini); no student data arrives, only the question text, which is
// never logged.
import {
  SAATHI_CANDIDATES,
  relevantMatches,
  saathiEmbed,
  saathiSearchQuery,
} from "../../supabase/functions/_shared/saathi-core.ts";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  KB_MAX_BODY_BYTES,
  KB_RATE_PER_MINUTE,
  KB_SIGNATURE_HEADER,
  kbFresh,
  kbSignatureValid,
  parseKbMains,
  parseKbSearch,
  parseKbTopic,
  toKbMainsAnswer,
  toKbMatch,
  toKbTopic,
  type KbMainsRequest,
} from "@/lib/kb-bridge";
import { saathiRpc } from "@/lib/saathi-ask.server";

type Route = "search" | "topic" | "mains";

const fail = (status: number, error: string) =>
  Response.json({ error }, { status, headers: { "cache-control": "no-store" } });

/** The checked JSON body, or the response refusing it. */
async function verified(request: Request): Promise<Record<string, unknown> | Response> {
  const secret = process.env.KB_BRIDGE_SECRET ?? "";
  if (!secret) return fail(503, "The knowledge bridge isn't set up.");
  if (Number(request.headers.get("content-length") ?? 0) > KB_MAX_BODY_BYTES)
    return fail(413, "Request too large.");
  const raw = await request.text();
  if (raw.length > KB_MAX_BODY_BYTES) return fail(413, "Request too large.");
  if (!(await kbSignatureValid(secret, raw, request.headers.get(KB_SIGNATURE_HEADER))))
    return fail(401, "Bad signature.");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, "Invalid JSON.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Invalid JSON.");
  const o = body as Record<string, unknown>;
  if (!kbFresh(o["ts"])) return fail(401, "Request expired; check the clock and sign again.");
  if (!(await withinRate())) return fail(429, "Too many requests; try again in a minute.");
  return o;
}

/** One shared limit for the bridge; a limiter problem lets the request through. */
async function withinRate(): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc(
    "saathi_consume_rate_limit" as never,
    { rl_key: "kb-bridge:min", window_seconds: 60, max_hits: KB_RATE_PER_MINUTE } as never,
  );
  if (error) {
    console.error("kb bridge rate limit:", error.message);
    return true;
  }
  return data !== false;
}

/** The knowledge base's version, so RAS Bandhu can drop cached answers when it changes. */
async function kbVersion(): Promise<number | null> {
  const { data } = await supabaseAdmin
    .from("saathi_kb_version" as never)
    .select("version")
    .eq("id", 1)
    .maybeSingle();
  const v = (data as { version: number | string } | null)?.version;
  return v == null ? null : Number(v);
}

function logCall(route: Route, started: number, status: number, count: number) {
  // Timing and counts only: the question text is never logged.
  console.info(JSON.stringify({ kb_bridge: route, status, count, ms: Date.now() - started }));
}

export async function handleKbSearch(request: Request): Promise<Response> {
  const started = Date.now();
  const body = await verified(request);
  if (body instanceof Response) {
    logCall("search", started, body.status, 0);
    return body;
  }
  const req = parseKbSearch(body);
  if (typeof req === "string") {
    logCall("search", started, 400, 0);
    return fail(400, req);
  }
  try {
    const [candidates, version] = await Promise.all([
      saathiSearchQuery(
        "",
        saathiRpc,
        { standalone: req.query, english: req.english },
        req.subjects.length ? req.subjects : null,
        Math.max(SAATHI_CANDIDATES, req.limit),
      ),
      kbVersion(),
    ]);
    const matches = relevantMatches(candidates).slice(0, req.limit).map(toKbMatch);
    logCall("search", started, 200, matches.length);
    return Response.json({ matches, version }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("kb bridge search:", e instanceof Error ? e.message : e);
    logCall("search", started, 502, 0);
    return fail(502, "Search failed; try again.");
  }
}

export async function handleKbTopic(request: Request): Promise<Response> {
  const started = Date.now();
  const body = await verified(request);
  if (body instanceof Response) {
    logCall("topic", started, body.status, 0);
    return body;
  }
  const req = parseKbTopic(body);
  if (typeof req === "string") {
    logCall("topic", started, 400, 0);
    return fail(400, req);
  }
  try {
    const embedding = await saathiEmbed("", req.text);
    const { data, error } = await saathiRpc("saathi_nearest_syllabus_topic", {
      p_embedding: embedding,
    });
    if (error) throw new Error(error.message);
    const topic = toKbTopic(data as Record<string, unknown> | null);
    logCall("topic", started, 200, topic ? 1 : 0);
    return Response.json({ topic }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("kb bridge topic:", e instanceof Error ? e.message : e);
    logCall("topic", started, 502, 0);
    return fail(502, "Topic lookup failed; try again.");
  }
}

const MAINS_COLUMNS = {
  formats: "marks, word_limit, enabled",
  blueprints:
    "id, marks, directive, unit, version, status, locked, guide, stats, tips, sample_count, answer_ids",
  answers:
    "id, question, answer, marks, directive, exam, year, paper, subject, source, holdout, word_count, analysis, unit, topic_id, embedding",
} as const;

/** One page of the Mains material (word limits, blueprints or model answers), in id order. */
async function mainsPage(req: KbMainsRequest): Promise<unknown[]> {
  const table = {
    formats: "saathi_answer_formats",
    blueprints: "saathi_blueprints",
    answers: "saathi_model_answers",
  }[req.kind];
  if (req.kind === "formats") {
    const { data, error } = await supabaseAdmin
      .from(table as never)
      .select(MAINS_COLUMNS.formats)
      .order("marks" as never);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown[];
  }
  let q = supabaseAdmin
    .from(table as never)
    .select(MAINS_COLUMNS[req.kind])
    .order("id" as never)
    .limit(req.limit);
  if (req.after) q = q.gt("id" as never, req.after as never);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Record<string, unknown>[];
  return req.kind === "answers" ? rows.map(toKbMainsAnswer) : rows;
}

/**
 * The Mains material RAS Bandhu imports once (and can import again to catch up). Read-only;
 * nothing a student wrote is in it.
 */
export async function handleKbMains(request: Request): Promise<Response> {
  const started = Date.now();
  const body = await verified(request);
  if (body instanceof Response) {
    logCall("mains", started, body.status, 0);
    return body;
  }
  const req = parseKbMains(body);
  if (typeof req === "string") {
    logCall("mains", started, 400, 0);
    return fail(400, req);
  }
  try {
    const rows = await mainsPage(req);
    const last = rows.at(-1) as { id?: string } | undefined;
    const next = req.kind !== "formats" && rows.length === req.limit ? (last?.id ?? null) : null;
    logCall("mains", started, 200, rows.length);
    return Response.json({ rows, next }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("kb bridge mains:", e instanceof Error ? e.message : e);
    logCall("mains", started, 502, 0);
    return fail(502, "Export failed; try again.");
  }
}
