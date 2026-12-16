// AI pre-check of answer copies: who gets one, and turning the PDF into what
// the AI reads. Shared by the server and the tests.

// The PDF is sent as base64 (a third bigger); the AI provider takes up to 32 MB.
export const PRECHECK_MAX_BYTES = 20 * 1024 * 1024;

// Why a copy can't have an AI pre-check, or null when it can. A daily answer
// needs its question typed; a full answer sheet is read with its questions
// (and a test's question paper). `bytes` is every PDF sent, together.
export function precheckProblem(opts: {
  kind: "daily" | "paper" | "test";
  planHasPrecheck: boolean;
  questionText: string;
  bytes: number | null;
}): string | null {
  if (!opts.planHasPrecheck) return "This student's plan doesn't include the AI pre-check.";
  if (opts.kind === "daily" && opts.questionText.trim().length < 10)
    return "The question has no typed text. Add it in Admin → Questions to use the AI pre-check.";
  if (opts.bytes !== null && opts.bytes > PRECHECK_MAX_BYTES)
    return "This copy is too large for the AI pre-check.";
  return null;
}

// The question as the AI reads it: its title and text, without repeats.
export function questionText(q: { title: string; body: string }): string {
  const title = q.title.trim();
  const body = q.body.trim();
  if (!title) return body;
  if (!body || body.startsWith(title)) return body || title;
  return `${title}\n${body}`;
}

// Base64 without Node's Buffer, in chunks so large files don't overflow the stack.
export function toBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(out);
}
