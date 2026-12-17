// A student's answer writing progress, worked out from their copies.
import { istDay } from "./aw-copies.ts";

export type ProgressCopy = {
  kind: "daily" | "paper" | "test";
  status: string;
  marks: number | null;
  max_marks: number | null;
  submitted_at: string | null;
  checked_at: string | null;
  code: string;
  // Picked when sent (copies from before papers and subjects have none).
  paper?: string | null;
  subject?: string | null;
};

export type ScorePoint = {
  code: string;
  kind: "daily" | "paper" | "test";
  pct: number;
  at: string;
};

export type Progress = {
  checked: number;
  // Average score in percent, or null before the first checked copy.
  average: number | null;
  // Last five scores against the five before them, in percentage points.
  change: number | null;
  // Days in a row (India time) with a daily answer sent, up to today or yesterday.
  streak: number;
  points: ScorePoint[];
};

export const CHART_POINTS = 30;

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const round1 = (n: number) => Math.round(n * 10) / 10;

export function scorePoints(copies: ProgressCopy[]): ScorePoint[] {
  return copies
    .filter(
      (c) =>
        c.status === "checked" &&
        c.marks !== null &&
        c.max_marks &&
        c.max_marks > 0 &&
        c.checked_at,
    )
    .map((c) => ({
      code: c.code,
      kind: c.kind,
      pct: round1((c.marks! / c.max_marks!) * 100),
      at: c.checked_at!,
    }))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

// Days in a row with a daily answer sent. A streak still counts today if the
// student wrote yesterday but hasn't written yet today.
export function writingStreak(copies: ProgressCopy[], now: Date = new Date()): number {
  const days = new Set(
    copies
      .filter((c) => c.kind === "daily" && c.status !== "draft" && c.submitted_at)
      .map((c) => istDay(new Date(c.submitted_at!))),
  );
  const dayBefore = (d: string) => istDay(new Date(Date.parse(`${d}T12:00:00+05:30`) - 86_400_000));
  let day = istDay(now);
  if (!days.has(day)) day = dayBefore(day);
  let n = 0;
  while (days.has(day)) {
    n++;
    day = dayBefore(day);
  }
  return n;
}

export function progress(copies: ProgressCopy[], now: Date = new Date()): Progress {
  const points = scorePoints(copies);
  const pcts = points.map((p) => p.pct);
  const last = pcts.slice(-5);
  const before = pcts.slice(-10, -5);
  return {
    checked: points.length,
    average: pcts.length ? round1(mean(pcts)) : null,
    change: before.length >= 3 && last.length === 5 ? round1(mean(last) - mean(before)) : null,
    streak: writingStreak(copies, now),
    points: points.slice(-CHART_POINTS),
  };
}

// ---------- By subject ----------

export type SubjectRow = {
  paper: string;
  subject: string;
  sent: number;
  checked: number;
  // Average score in percent, or null while none is checked.
  average: number | null;
  // The last three scores against the ones before them, in percentage points,
  // once there are at least five.
  change: number | null;
  last_at: string | null;
};

export type SubjectProgress = {
  rows: SubjectRow[];
  // Subjects on the list with nothing sent yet, in list order.
  untried: { paper: string; subject: string }[];
};

// Progress per paper and subject, the weakest (lowest average) first; subjects
// with nothing checked yet come after them. `list` is the admin's subjects.
export function subjectProgress(
  copies: ProgressCopy[],
  list: { paper: string; subject: string }[] = [],
): SubjectProgress {
  const key = (paper: string, subject: string) => `${paper}\u0000${subject}`;
  const groups = new Map<string, { paper: string; subject: string; copies: ProgressCopy[] }>();
  for (const c of copies) {
    if (c.status === "draft" || c.status === "rejected" || !c.paper || !c.subject) continue;
    const k = key(c.paper, c.subject);
    const g = groups.get(k) ?? { paper: c.paper, subject: c.subject, copies: [] };
    g.copies.push(c);
    groups.set(k, g);
  }
  const rows: SubjectRow[] = [...groups.values()].map((g) => {
    const pts = scorePoints(g.copies);
    const pcts = pts.map((p) => p.pct);
    const last = pcts.slice(-3);
    const before = pcts.slice(0, -3);
    return {
      paper: g.paper,
      subject: g.subject,
      sent: g.copies.length,
      checked: pts.length,
      average: pcts.length ? round1(mean(pcts)) : null,
      change: pcts.length >= 5 ? round1(mean(last) - mean(before)) : null,
      last_at: pts.length ? pts[pts.length - 1].at : null,
    };
  });
  rows.sort((a, b) =>
    a.average === null || b.average === null
      ? (a.average === null ? 1 : 0) - (b.average === null ? 1 : 0)
      : a.average - b.average || a.subject.localeCompare(b.subject),
  );
  return {
    rows,
    untried: list.filter((s) => !groups.has(key(s.paper, s.subject))),
  };
}
