// AI pre-check of a full answer sheet (a full paper or a test series sheet):
// SAATHI reads every answer and suggests marks per question, so the evaluator
// starts from a first read. Prompt, parsing and totals; no network. Shared by
// the server and the tests.
import type { ChatMessage } from "../../supabase/functions/_shared/saathi-core.ts";

export type SheetQuestion = {
  // As written on the sheet: "1", "2(a)", "Q7".
  number: string;
  // The question (or its topic, when only a number is written).
  question: string;
  // The marks the question carries, when printed or written; null when unknown.
  out_of: number | null;
  // Suggested marks (whole or half marks), 0 for a question left blank.
  suggested: number;
  attempted: boolean;
  // One line on this answer.
  comment: string;
  // Points a good answer would have had.
  missing: string[];
};

export type SheetPrecheck = {
  kind: "sheet";
  questions: SheetQuestion[];
  // Totals worked out here from the questions, not taken from the AI.
  awarded: number;
  // The paper's total: the test's marks when known, else the sum of the
  // questions' marks; null when no question showed its marks.
  out_of: number | null;
  pages: number;
  language: "English" | "Hindi" | "Mixed";
  strengths: string[];
  improve: string[];
  summary: string;
  // Whether the question paper was sent with the sheet (a test's paper).
  with_paper: boolean;
  at: string;
};

// A kept pre-check is a full sheet's (a daily answer's has no kind, or "daily").
export const isSheet = <P extends { kind?: string }>(p: P): p is Extract<P, { kind: "sheet" }> =>
  p.kind === "sheet";

// The most a reply may list, so a misread sheet can't flood the page.
export const SHEET_MAX_QUESTIONS = 60;

// Kept the same for every sheet (no per-copy notes), so the prompt is cached.
export const SHEET_SYSTEM = `You are a senior RAS Mains (RPSC) evaluator giving a first read of a student's full handwritten answer sheet, before a human evaluator checks it. The evaluator decides the marks; your marks are a suggestion to start from.

The answer sheet is a PDF. When a question paper PDF is also given, it comes first and the answer sheet second: use the paper for each question's wording and marks. Otherwise read the questions from the answer sheet itself (printed in the booklet or written by the student); if only a number is written, name the topic from the answer and say so in "question".

For each question the student answered, in the sheet's order:
- Read the answer fully (Hindi or English) and judge content and accuracy, demand of the question (explain, analyse, discuss, Rajasthan-specific when asked), structure (intro, body, conclusion), facts, data, examples and schemes, and length against the word limit.
- Mark the way RPSC marks: an average answer gets about 40-50% of the question's marks, a good one 55-65%, above 70% only an excellent one; an answer that misses what was asked gets little whatever its length. Use whole or half marks only.
- When the paper lists a question the student didn't answer, include it with "attempted": false and 0 marks.
- "out_of" is the marks the question carries when the paper or sheet shows them, else null. Never invent a question's marks.

Be specific: name the missing facts, dimensions or examples, not "add more points". Write the comments in the sheet's language (Hindi for a Hindi sheet).

Reply with JSON only: {"pages": n, "language": "English" | "Hindi" | "Mixed", "questions": [{"number": "1", "question": "short wording", "out_of": n or null, "suggested": n, "attempted": true, "comment": "one line on this answer", "missing": ["specific missing point", ...at most 3]}], "strengths": ["across the sheet", ...at most 3], "improve": ["across the sheet, most important first", ...at most 4], "summary": "two sentences for the evaluator"}`;

export function sheetMessages(opts: {
  withPaper: boolean;
  maxMarks: number | null;
  title: string;
}): ChatMessage[] {
  const lines = [
    opts.withPaper
      ? "Two PDFs: the question paper first, then the student's answer sheet."
      : "One PDF: the student's answer sheet (no separate question paper).",
  ];
  if (opts.title.trim()) lines.push(`The student named it: ${opts.title.trim()}`);
  if (opts.maxMarks) lines.push(`The paper is out of ${opts.maxMarks} marks.`);
  lines.push("Pre-check every answer on the sheet.");
  return [
    { role: "system", content: SHEET_SYSTEM },
    { role: "user", content: lines.join("\n") },
  ];
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v: unknown, n: number, max = 300) =>
  (Array.isArray(v) ? v : [])
    .map((x) => str(x, max))
    .filter(Boolean)
    .slice(0, n);
const num = (v: unknown) => {
  const n = Number(v);
  return v === null || v === "" || !Number.isFinite(n) ? null : n;
};
// Whole or half marks.
export const half = (n: number) => Math.round(n * 2) / 2;

export function parseSheet(
  raw: string,
  opts: { maxMarks: number | null; withPaper: boolean },
  now: Date = new Date(),
): SheetPrecheck | null {
  const text = raw.replace(/^```(?:json)?\s*|\s*```$/g, "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) return null;
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!Array.isArray(o.questions)) return null;

  const questions: SheetQuestion[] = [];
  for (const q of o.questions.slice(0, SHEET_MAX_QUESTIONS)) {
    if (!q || typeof q !== "object") continue;
    const r = q as Record<string, unknown>;
    const outRaw = num(r.out_of);
    const out_of = outRaw !== null && outRaw > 0 && outRaw <= 1000 ? half(outRaw) : null;
    const attempted = r.attempted !== false;
    let suggested = attempted ? half(Math.max(0, num(r.suggested) ?? 0)) : 0;
    if (out_of !== null) suggested = Math.min(suggested, out_of);
    const number = str(r.number, 12) || String(questions.length + 1);
    questions.push({
      number,
      question: str(r.question, 300),
      out_of,
      suggested,
      attempted,
      comment: str(r.comment, 400),
      missing: attempted ? list(r.missing, 3) : [],
    });
  }
  if (!questions.some((q) => q.attempted)) return null;

  const known = questions.filter((q) => q.out_of !== null);
  const sumOut = known.reduce((n, q) => n + (q.out_of ?? 0), 0);
  const out_of = opts.maxMarks ?? (known.length === questions.length && sumOut ? sumOut : null);
  let awarded = half(questions.reduce((n, q) => n + q.suggested, 0));
  if (out_of !== null) awarded = Math.min(awarded, out_of);

  const lang = o.language;
  return {
    kind: "sheet",
    questions,
    awarded,
    out_of,
    pages: Math.max(0, Math.min(500, Math.round(num(o.pages) ?? 0))),
    language: lang === "Hindi" || lang === "Mixed" ? lang : "English",
    strengths: list(o.strengths, 3),
    improve: list(o.improve, 4),
    summary: str(o.summary, 600),
    with_paper: opts.withPaper,
    at: now.toISOString(),
  };
}

// Questions whose marks the sheet didn't show, so the total may be partial.
export function unknownMarks(p: SheetPrecheck): number {
  return p.questions.filter((q) => q.attempted && q.out_of === null).length;
}
