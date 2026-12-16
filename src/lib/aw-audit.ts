// AI audit of a checked copy: a second read of the evaluator's checking before
// a mentor approves it. Prompt, parsing and rules; no network. Shared by the
// server and the tests.
import type { ChatMessage } from "../../supabase/functions/_shared/saathi-core.ts";

export type AuditFinding = "ok" | "review";
export type MarksView = "low" | "fair" | "high" | "unsure";

export type Audit = {
  // "ok": the checking looks thorough and fair; "review": the mentor should look closely.
  finding: AuditFinding;
  // How thorough the checking is, 0-10.
  thoroughness: number;
  pages: number;
  // Pages with the checker's marks or comments on them.
  pages_marked: number;
  // Are the given marks low, fair or high for the comments and the answer?
  marks: MarksView;
  // Specific concerns for the mentor, most important first.
  concerns: string[];
  // One line for the mentor.
  summary: string;
  at: string;
};

// Kept the same for every audit (no per-copy notes), so the prompt is cached.
export const AUDIT_SYSTEM = `You review the checking of a RAS Mains answer copy before a senior mentor approves it. The PDF is the checked copy: the student's handwritten answer with the evaluator's marks, ticks, underlines and comments written on the pages (usually in red or another ink). You are told the marks the evaluator gave and their written feedback.

Judge the CHECKING, not the student:
- Thoroughness: are there comments or marks on the pages that have writing, pointing out specific strengths, errors and missing points, or only ticks or nothing? A good check comments on content, structure and facts, not just presentation.
- Marks: are the marks given consistent with the comments, the feedback and the answer's quality as RPSC would mark it (an average answer about 40-50% of the marks, a good one 55-65%, above 70% only an excellent one)?
- Feedback: is the written feedback specific to this answer and useful to the student, or generic?
- Problems: pages with writing but no checking, comments that contradict the marks, a total that doesn't match marks written per question, wrong facts in the evaluator's comments.

Be fair to the evaluator: brief checking of a short, weak answer can be enough. Flag "review" only for a real problem a mentor should look at.

Reply with JSON only: {"finding": "ok" or "review", "thoroughness": 0-10, "pages": n, "pages_marked": n, "marks": "low" | "fair" | "high" | "unsure", "concerns": ["specific concern, naming the page", ...at most 4, empty when there are none], "summary": "one sentence for the mentor"}`;

export function auditMessages(opts: {
  kind: "daily" | "paper";
  question: string;
  marks: number;
  maxMarks: number;
  feedback: string;
}): ChatMessage[] {
  return [
    { role: "system", content: AUDIT_SYSTEM },
    {
      role: "user",
      content: `${
        opts.kind === "daily"
          ? `A daily answer. Question: ${opts.question || "(not typed; see the copy)"}`
          : "A full answer sheet with several questions; marks per question may be written on it."
      }\nMarks given: ${opts.marks} out of ${opts.maxMarks}.\nEvaluator's written feedback:\n${opts.feedback.trim() || "(none)"}`,
    },
  ];
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v: unknown, lo: number, hi: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
};

export function parseAudit(raw: string, now: Date = new Date()): Audit | null {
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
  const thoroughness = int(o.thoroughness, 0, 10);
  if (thoroughness === null || (o.finding !== "ok" && o.finding !== "review")) return null;
  const pages = int(o.pages, 0, 200) ?? 0;
  const concerns = (Array.isArray(o.concerns) ? o.concerns : [])
    .map((c) => str(c, 300))
    .filter(Boolean)
    .slice(0, 4);
  const marks = ["low", "fair", "high", "unsure"].includes(o.marks as string)
    ? (o.marks as MarksView)
    : "unsure";
  return {
    // A concern or marks out of line always asks the mentor to look.
    finding:
      o.finding === "review" || concerns.length || marks === "low" || marks === "high"
        ? "review"
        : "ok",
    thoroughness,
    pages,
    pages_marked: Math.min(pages, int(o.pages_marked, 0, 200) ?? 0),
    marks,
    concerns,
    summary: str(o.summary, 400),
    at: now.toISOString(),
  };
}

// Why a copy can't be audited, or null when it can.
export function auditProblem(opts: {
  status: string;
  planHasAudit: boolean;
  hasChecked: boolean;
  bytes: number | null;
  maxBytes: number;
}): string | null {
  if (!opts.planHasAudit) return "This student's plan doesn't include the AI audit.";
  if (opts.status !== "review") return "Only copies waiting for approval are audited.";
  if (!opts.hasChecked) return "There's no checked copy to audit.";
  if (opts.bytes !== null && opts.bytes > opts.maxBytes)
    return "This checked copy is too large for the AI audit.";
  return null;
}
