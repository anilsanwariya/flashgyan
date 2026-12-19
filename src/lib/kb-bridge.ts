// The knowledge bridge (RAS Bandhu → FlashGyan): RAS Bandhu's server asks for passages from
// FlashGyan's knowledge base, signed with the shared KB_BRIDGE_SECRET (docs/ARCHITECTURE.md,
// "Knowledge bridge"; ADR-036). Signing, freshness and request checks with Web Crypto and no
// imports, so the same code runs on the website's server and in the Deno tests.

/** A request older (or further in the future) than this is refused, so a copy can't be replayed later. */
export const KB_MAX_AGE_MS = 5 * 60 * 1000;
/** The most passages one search returns. */
export const KB_MAX_LIMIT = 12;
/** A topic match below this is "no topic" (as saathi_mains_context decides). */
export const KB_MIN_TOPIC_SIMILARITY = 0.5;
/** Requests a minute across all callers. */
export const KB_RATE_PER_MINUTE = 120;
/** The most body bytes read; real requests are far smaller. */
export const KB_MAX_BODY_BYTES = 16 * 1024;

export const KB_SIGNATURE_HEADER = "x-kb-signature";

export async function kbSign(secret: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Compares in constant time, so timing reveals nothing about the signature.
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** True when `signature` is the hex HMAC-SHA256 of the raw body with the secret. */
export async function kbSignatureValid(
  secret: string,
  body: string,
  signature: string | null,
): Promise<boolean> {
  if (!secret || !signature) return false;
  return sameText(await kbSign(secret, body), signature.trim().toLowerCase());
}

/** True when `ts` (milliseconds) is within five minutes of now. */
export function kbFresh(ts: unknown, now = Date.now()): boolean {
  return typeof ts === "number" && Number.isFinite(ts) && Math.abs(now - ts) <= KB_MAX_AGE_MS;
}

export type KbSearchRequest = {
  /** The student's question, standalone (RAS Bandhu rewrites follow-ups first). */
  query: string;
  /** The same question in English, for Hindi or Hinglish questions; searched too. */
  english: string | null;
  /** Subjects to search; empty means all. */
  subjects: string[];
  limit: number;
};

export type KbTopicRequest = { text: string };

const text = (v: unknown, max: number) =>
  typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null;

/** A search body, or the reason it's refused. */
export function parseKbSearch(o: Record<string, unknown>): KbSearchRequest | string {
  const query = text(o["query"], 2000);
  if (!query) return "query is required (at most 2000 characters)";
  const english = o["english"] == null ? null : text(o["english"], 2000);
  if (o["english"] != null && !english) return "english must be text (at most 2000 characters)";
  const rawSubjects = o["subjects"] ?? [];
  if (!Array.isArray(rawSubjects) || rawSubjects.length > 50) return "subjects must be a list";
  const subjects: string[] = [];
  for (const s of rawSubjects) {
    const t = text(s, 120);
    if (!t) return "each subject must be text (at most 120 characters)";
    subjects.push(t);
  }
  const limit = o["limit"] ?? 8;
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > KB_MAX_LIMIT)
    return `limit must be 1 to ${KB_MAX_LIMIT}`;
  return { query, english: english && english !== query ? english : null, subjects, limit };
}

/** A topic body, or the reason it's refused. */
export function parseKbTopic(o: Record<string, unknown>): KbTopicRequest | string {
  const t = text(o["text"], 4000);
  return t ? { text: t } : "text is required (at most 4000 characters)";
}

/** What a search returns for each passage. */
export type KbMatch = {
  id: string;
  text: string;
  /** The book or deck. */
  title: string;
  /** Who published it (NCERT, IGNOU...), when known. */
  source: string | null;
  subject: string;
  topic: string | null;
  language: string | null;
  /** The combined score; `vector` and `keyword` are its parts. */
  score: number;
  vector: number;
  keyword: number;
};

type SearchRow = {
  id: string;
  title: string;
  subject: string;
  topic?: string | null;
  medium?: string | null;
  language?: string | null;
  content: string;
  source_file: string | null;
  source?: string | null;
  vector_score: number;
  keyword_score: number;
  similarity: number;
};

const round = (n: number) => Math.round(n * 10_000) / 10_000;

export function toKbMatch(m: SearchRow): KbMatch {
  return {
    id: m.id,
    text: m.content,
    title: m.source_file || m.title,
    source: m.source ?? null,
    subject: m.subject,
    topic: m.topic ?? null,
    language: m.language ?? (m.medium === "Bilingual" ? null : (m.medium ?? null)),
    score: round(m.similarity),
    vector: round(m.vector_score),
    keyword: round(m.keyword_score),
  };
}

export type KbTopic = {
  id: string;
  unit_id: string;
  paper: string;
  unit: string;
  part: string;
  title: string;
  similarity: number;
};

/** The nearest syllabus topic as the bridge returns it, or null when it isn't close enough. */
export function toKbTopic(t: Record<string, unknown> | null | undefined): KbTopic | null {
  if (!t || typeof t !== "object") return null;
  const similarity = Number(t["similarity"]);
  if (!Number.isFinite(similarity) || similarity < KB_MIN_TOPIC_SIMILARITY) return null;
  const s = (k: string) => (typeof t[k] === "string" ? (t[k] as string) : "");
  if (!s("id")) return null;
  return {
    id: s("id"),
    unit_id: s("unit_id"),
    paper: s("paper"),
    unit: s("unit_title"),
    part: s("part"),
    title: s("topic"),
    similarity: round(similarity),
  };
}

// ---------- Mains material export (ADR-055) ----------

/** What the Mains export can list. */
export const KB_MAINS_KINDS = ["formats", "blueprints", "answers"] as const;
export type KbMainsKind = (typeof KB_MAINS_KINDS)[number];
/** Rows a page of the export returns at most (an answer with its embedding is about 25 KB). */
export const KB_MAINS_PAGE = 50;

export type KbMainsRequest = { kind: KbMainsKind; after: string | null; limit: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An export body, or the reason it's refused. Pages go in id order, after the last id seen. */
export function parseKbMains(o: Record<string, unknown>): KbMainsRequest | string {
  const kind = o["kind"];
  if (typeof kind !== "string" || !(KB_MAINS_KINDS as readonly string[]).includes(kind))
    return `kind must be one of ${KB_MAINS_KINDS.join(", ")}`;
  const after = o["after"] ?? null;
  if (after !== null && (typeof after !== "string" || !UUID.test(after)))
    return "after must be an id from the previous page";
  const limit = o["limit"] ?? KB_MAINS_PAGE;
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > KB_MAINS_PAGE)
    return `limit must be 1 to ${KB_MAINS_PAGE}`;
  return { kind: kind as KbMainsKind, after: after as string | null, limit };
}

/** An embedding as PostgREST returns a vector ("[0.1,...]") or as a list, or null. */
export function toEmbedding(v: unknown): number[] | null {
  let list: unknown = v;
  if (typeof v === "string") {
    try {
      list = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(list) || !list.length) return null;
  const nums = list.map(Number);
  return nums.every(Number.isFinite) ? nums : null;
}

export type KbMainsAnswer = {
  id: string;
  question: string;
  answer: string;
  marks: number;
  directive: string;
  exam: string;
  year: number | null;
  paper: string | null;
  subject: string | null;
  source: string | null;
  holdout: boolean;
  word_count: number;
  analysis: unknown;
  unit: string | null;
  topic_id: string | null;
  embedding: number[] | null;
};

export type KbMainsBlueprint = {
  id: string;
  marks: number;
  directive: string;
  unit: string;
  version: number;
  status: string;
  locked: boolean;
  guide: string;
  stats: unknown;
  tips: unknown;
  sample_count: number;
  answer_ids: string[];
};

export type KbMainsFormat = { marks: number; word_limit: number; enabled: boolean };

/** A model answer row as exported: its content and embedding, no timestamps or error notes. */
export function toKbMainsAnswer(r: Record<string, unknown>): KbMainsAnswer {
  const s = (k: string) => (typeof r[k] === "string" ? (r[k] as string) : null);
  const n = (k: string) => (r[k] == null ? null : Number(r[k]));
  return {
    id: String(r["id"]),
    question: s("question") ?? "",
    answer: s("answer") ?? "",
    marks: Number(r["marks"]),
    directive: s("directive") ?? "explain",
    exam: s("exam") ?? "RAS Mains",
    year: n("year"),
    paper: s("paper"),
    subject: s("subject"),
    source: s("source"),
    holdout: r["holdout"] === true,
    word_count: Number(r["word_count"] ?? 0),
    analysis: r["analysis"] ?? null,
    unit: s("unit"),
    topic_id: s("topic_id"),
    embedding: toEmbedding(r["embedding"]),
  };
}
