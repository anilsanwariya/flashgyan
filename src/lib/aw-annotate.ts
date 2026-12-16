// Checking a copy in the browser: the marks an evaluator puts on its pages,
// kept as shapes in page units (PDF points at scale 1, origin top-left, as
// pdf.js shows the page), so they redraw at any zoom and go into the checked
// PDF as sharp vector lines. Pure logic only, so it can be tested.

export type Pt = [number, number];

export type InkColor = "red" | "blue" | "green";

export const INK: Record<InkColor, { css: string; rgb: [number, number, number] }> = {
  red: { css: "#dc2626", rgb: [0.86, 0.15, 0.15] },
  blue: { css: "#1d4ed8", rgb: [0.11, 0.31, 0.85] },
  green: { css: "#15803d", rgb: [0.08, 0.5, 0.24] },
};

export const HIGHLIGHT = { css: "#facc15", rgb: [0.98, 0.8, 0.08] as [number, number, number] };
export const HIGHLIGHT_OPACITY = 0.35;

export type Mark =
  | { kind: "pen"; page: number; color: InkColor; width: number; points: Pt[] }
  | { kind: "highlight"; page: number; width: number; points: Pt[] }
  | { kind: "tick" | "cross"; page: number; color: InkColor; at: Pt; size: number }
  | { kind: "text"; page: number; color: InkColor; at: Pt; size: number; text: string };

export const PEN_WIDTH = 1.6;
export const HIGHLIGHT_WIDTH = 12;
export const STAMP_SIZE = 22;
export const TEXT_SIZE = 13;
export const MAX_TEXT = 300;

// Drops points closer than `min` to the last kept one, so a slow stroke
// doesn't store hundreds of points; the last point is always kept.
export function thin(points: Pt[], min = 0.8): Pt[] {
  if (points.length <= 2) return points.map(round);
  const out: Pt[] = [round(points[0])];
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [lx, ly] = out[out.length - 1];
    if (Math.hypot(x - lx, y - ly) >= min) out.push(round(points[i]));
  }
  out.push(round(points[points.length - 1]));
  return out;
}

function round(p: Pt): Pt {
  return [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
}

// An SVG path through the points: smooth (quadratic curves through
// midpoints) for handwriting, straight for ticks and crosses; y is negated
// when `flipY` (pdf-lib's drawSvgPath flips it back).
export function strokePath(points: Pt[], flipY = false, smooth = true): string {
  const f = (n: number) => String(Math.round(n * 100) / 100);
  const y = (n: number) => (flipY ? -n : n);
  if (!points.length) return "";
  const [x0, y0] = points[0];
  if (points.length === 1) return `M${f(x0)} ${f(y(y0))} L${f(x0 + 0.1)} ${f(y(y0))}`;
  let d = `M${f(x0)} ${f(y(y0))}`;
  if (!smooth)
    return (
      d +
      points
        .slice(1)
        .map(([px, py]) => ` L${f(px)} ${f(y(py))}`)
        .join("")
    );
  for (let i = 1; i < points.length - 1; i++) {
    const [cx, cy] = points[i];
    const [nx, ny] = points[i + 1];
    d += ` Q${f(cx)} ${f(y(cy))} ${f((cx + nx) / 2)} ${f(y((cy + ny) / 2))}`;
  }
  const [lx, ly] = points[points.length - 1];
  return `${d} L${f(lx)} ${f(y(ly))}`;
}

// The two strokes of a tick or a cross of the given size, centred on `at`.
export function stampStrokes(kind: "tick" | "cross", at: Pt, size: number): Pt[][] {
  const [x, y] = at;
  const h = size / 2;
  if (kind === "tick")
    return [
      [
        [x - h, y],
        [x - h * 0.3, y + h * 0.7],
        [x + h, y - h * 0.8],
      ],
    ];
  return [
    [
      [x - h * 0.8, y - h * 0.8],
      [x + h * 0.8, y + h * 0.8],
    ],
    [
      [x + h * 0.8, y - h * 0.8],
      [x - h * 0.8, y + h * 0.8],
    ],
  ];
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const [px, py] = p;
  const [ax, ay] = a;
  const [bx, by] = b;
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// The rough box a text mark covers (width estimated from its length).
export function textBox(m: Extract<Mark, { kind: "text" }>) {
  const lines = m.text.split("\n");
  const longest = Math.max(...lines.map((l) => l.length), 1);
  return {
    x: m.at[0],
    y: m.at[1],
    w: longest * m.size * 0.55,
    h: lines.length * m.size * 1.3,
  };
}

// Whether `p` (page units) touches the mark, within `tolerance`.
export function hits(m: Mark, p: Pt, tolerance: number): boolean {
  switch (m.kind) {
    case "pen":
    case "highlight": {
      const reach = tolerance + m.width / 2;
      if (m.points.length === 1)
        return Math.hypot(p[0] - m.points[0][0], p[1] - m.points[0][1]) <= reach;
      for (let i = 1; i < m.points.length; i++)
        if (distToSegment(p, m.points[i - 1], m.points[i]) <= reach) return true;
      return false;
    }
    case "tick":
    case "cross":
      return (
        Math.abs(p[0] - m.at[0]) <= m.size / 2 + tolerance &&
        Math.abs(p[1] - m.at[1]) <= m.size / 2 + tolerance
      );
    case "text": {
      const b = textBox(m);
      return (
        p[0] >= b.x - tolerance &&
        p[0] <= b.x + b.w + tolerance &&
        p[1] >= b.y - tolerance &&
        p[1] <= b.y + b.h + tolerance
      );
    }
  }
}

// The index of the newest mark on `page` under `p`, or -1.
export function markAt(marks: Mark[], page: number, p: Pt, tolerance: number): number {
  for (let i = marks.length - 1; i >= 0; i--)
    if (marks[i].page === page && hits(marks[i], p, tolerance)) return i;
  return -1;
}

// Undo and redo over the list of marks.
export type History = { marks: Mark[]; past: Mark[][]; undone: Mark[][] };

export function startHistory(marks: Mark[] = []): History {
  return { marks, past: [], undone: [] };
}

export function commit(h: History, marks: Mark[]): History {
  return { marks, past: [...h.past.slice(-99), h.marks], undone: [] };
}

export function undo(h: History): History {
  if (!h.past.length) return h;
  return {
    marks: h.past[h.past.length - 1],
    past: h.past.slice(0, -1),
    undone: [h.marks, ...h.undone],
  };
}

export function redo(h: History): History {
  if (!h.undone.length) return h;
  return { marks: h.undone[0], past: [...h.past, h.marks], undone: h.undone.slice(1) };
}

// A draft kept in this browser, so closing the checker loses nothing.
// `base` is the PDF the marks sit on: null for the student's answer, or the
// checked PDF's path when checking goes on over one (from a notes app).
// `savedAs` is the checked PDF the marks were last saved into. Marks on the
// answer stay editable after saving; marks over a checked PDF are flattened
// into the new one, and that draft is then dropped.
export type Draft = {
  v: 1;
  marks: Mark[];
  base: string | null;
  savedAs: string | null;
  at: string;
};

export function draftKey(copyId: string) {
  return `aw-annotate:${copyId}`;
}

const COLORS = new Set(["red", "blue", "green"]);
const num = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const pt = (p: unknown): p is Pt => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]);

function validMark(m: unknown): m is Mark {
  if (!m || typeof m !== "object") return false;
  const o = m as Record<string, unknown>;
  if (!num(o.page) || o.page < 0) return false;
  switch (o.kind) {
    case "pen":
      return (
        COLORS.has(o.color as string) &&
        num(o.width) &&
        Array.isArray(o.points) &&
        o.points.length > 0 &&
        o.points.every(pt)
      );
    case "highlight":
      return num(o.width) && Array.isArray(o.points) && o.points.length > 0 && o.points.every(pt);
    case "tick":
    case "cross":
      return COLORS.has(o.color as string) && pt(o.at) && num(o.size);
    case "text":
      return (
        COLORS.has(o.color as string) &&
        pt(o.at) &&
        num(o.size) &&
        typeof o.text === "string" &&
        o.text.length > 0
      );
    default:
      return false;
  }
}

// Reads a stored draft; anything unreadable counts as no draft, and broken
// marks are dropped rather than breaking the checker.
export function parseDraft(raw: string | null): Draft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<Draft>;
    if (d?.v !== 1 || !Array.isArray(d.marks)) return null;
    return {
      v: 1,
      marks: d.marks.filter(validMark),
      base: typeof d.base === "string" ? d.base : null,
      savedAs: typeof d.savedAs === "string" ? d.savedAs : null,
      at: typeof d.at === "string" ? d.at : "",
    };
  } catch {
    return null;
  }
}

// When a checked PDF was uploaded, from its name (checked/AW-001234-<ms>.pdf).
export function checkedTime(path: string | null): number | null {
  const m = path?.match(/-(\d{10,})\.pdf$/);
  return m ? Number(m[1]) : null;
}

// Which PDF the checker opens, and with which marks.
// - A draft on the answer is current when saved as today's checked PDF, or
//   never saved and newer than any checked PDF.
// - A draft over a checked PDF is current while that is still the checked PDF.
// Otherwise: the checked PDF if there is one, so checking done in a notes app
// is kept, else the clean answer.
export function pickSource(
  draft: Draft | null,
  checkedPath: string | null,
): { which: "answer" | "checked"; marks: Mark[] } {
  if (draft && draft.marks.length) {
    if (draft.base === null) {
      if (draft.savedAs !== null && draft.savedAs === checkedPath)
        return { which: "answer", marks: draft.marks };
      if (draft.savedAs === null) {
        const uploaded = checkedTime(checkedPath);
        const drafted = Date.parse(draft.at);
        if (!checkedPath || (uploaded !== null && Number.isFinite(drafted) && drafted > uploaded))
          return { which: "answer", marks: draft.marks };
      }
    } else if (draft.base === checkedPath && draft.savedAs === null) {
      return { which: "checked", marks: draft.marks };
    }
  }
  if (checkedPath) return { which: "checked", marks: [] };
  return { which: "answer", marks: [] };
}

// Pages that have at least one mark, as a count, for the save summary.
export function pagesMarked(marks: Mark[]): number {
  return new Set(marks.map((m) => m.page)).size;
}
