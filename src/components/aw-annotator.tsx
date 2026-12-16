// Checking an answer copy in the browser: the copy's pages with a pen,
// highlighter, text notes, ticks and crosses, an eraser, undo and zoom.
// Marks are kept as a draft on this device while checking, and saving writes
// them into the PDF and uploads it as the copy's checked PDF.
//
// Input: with a stylus, the pen draws and a finger scrolls (so a resting
// palm doesn't mark the page); without one, a finger draws and two fingers
// scroll. The hand tool scrolls normally.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Eraser,
  Hand,
  Highlighter,
  Loader2,
  PenLine,
  Redo2,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import {
  commit,
  draftKey,
  HIGHLIGHT,
  HIGHLIGHT_OPACITY,
  HIGHLIGHT_WIDTH,
  type History,
  INK,
  type InkColor,
  type Mark,
  markAt,
  MAX_TEXT,
  pagesMarked,
  parseDraft,
  PEN_WIDTH,
  pickSource,
  type Pt,
  redo,
  STAMP_SIZE,
  stampStrokes,
  startHistory,
  strokePath,
  TEXT_SIZE,
  thin,
  undo,
} from "@/lib/aw-annotate";
import { type PageGeometry, TEXT_SCALE, textFont, writeMarks } from "@/lib/aw-annotate-pdf";
import { pdfDocument } from "@/lib/exam-pdf";

type Tool = "pen" | "highlight" | "text" | "tick" | "cross" | "erase" | "hand";
type PdfDoc = Awaited<ReturnType<typeof pdfDocument>>;

const ZOOMS = [1, 1.5, 2];
const MAX_PAGE_WIDTH = 820;
const MAX_CANVAS_PX = 2400;

export type AnnotatorProps = {
  copyId: string;
  code: string;
  checkedPath: string | null;
  // Downloads the student's answer or the current checked PDF.
  download: (which: "answer" | "checked") => Promise<Uint8Array>;
  // Uploads the checked PDF to the copy; resolves with its storage path.
  upload: (file: File) => Promise<{ path: string }>;
  onClose: () => void;
  onSaved: () => void;
};

function errText(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong";
}

function readDraft(copyId: string) {
  try {
    return parseDraft(localStorage.getItem(draftKey(copyId)));
  } catch {
    return null;
  }
}

function writeDraft(copyId: string, value: object | null) {
  try {
    if (value) localStorage.setItem(draftKey(copyId), JSON.stringify(value));
    else localStorage.removeItem(draftKey(copyId));
  } catch {
    // Storage full or blocked: checking still works, only the draft is lost.
  }
}

// Draws the marks of one page onto its overlay canvas, `s` pixels per unit.
function paintMarks(ctx: CanvasRenderingContext2D, marks: Mark[], s: number) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const scaled = (pts: Pt[]) => pts.map(([x, y]) => [x * s, y * s] as Pt);
  for (const m of marks) {
    ctx.globalAlpha = 1;
    switch (m.kind) {
      case "pen":
        ctx.strokeStyle = INK[m.color].css;
        ctx.lineWidth = m.width * s;
        ctx.stroke(new Path2D(strokePath(scaled(m.points))));
        break;
      case "highlight":
        ctx.globalAlpha = HIGHLIGHT_OPACITY;
        ctx.strokeStyle = HIGHLIGHT.css;
        ctx.lineWidth = m.width * s;
        ctx.stroke(new Path2D(strokePath(scaled(m.points))));
        break;
      case "tick":
      case "cross":
        ctx.strokeStyle = INK[m.color].css;
        ctx.lineWidth = m.size * 0.12 * s;
        for (const st of stampStrokes(m.kind, m.at, m.size))
          ctx.stroke(new Path2D(strokePath(scaled(st), false, false)));
        break;
      case "text": {
        // Laid out as aw-annotate-pdf draws it, so the screen matches the PDF.
        const lineH = Math.ceil(m.size * TEXT_SCALE * 1.3) / TEXT_SCALE;
        ctx.fillStyle = INK[m.color].css;
        ctx.font = textFont(m.size * s);
        ctx.textBaseline = "top";
        m.text
          .split("\n")
          .forEach((l, i) =>
            ctx.fillText(
              l,
              (m.at[0] + 2 / TEXT_SCALE) * s,
              (m.at[1] + i * lineH + m.size * 0.1) * s,
            ),
          );
        break;
      }
    }
  }
  ctx.globalAlpha = 1;
}

type Overlay = { canvas: HTMLCanvasElement; scale: number };

type PageProps = {
  index: number;
  geo: PageGeometry;
  width: number;
  doc: PdfDoc;
  tool: Tool;
  register: (index: number, o: Overlay | null) => void;
  input: {
    down: (e: React.PointerEvent<HTMLCanvasElement>, page: number) => void;
    move: (e: React.PointerEvent<HTMLCanvasElement>, page: number) => void;
    up: (e: React.PointerEvent<HTMLCanvasElement>, page: number, cancel: boolean) => void;
  };
  children?: React.ReactNode;
};

// One page: the PDF drawn when it comes near the screen, and the marks
// canvas on top.
const PageView = memo(function PageView({
  index,
  geo,
  width,
  doc,
  tool,
  register,
  input,
  children,
}: PageProps) {
  const box = useRef<HTMLDivElement>(null);
  const pdfCanvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const height = Math.round((width * geo.height) / geo.width);
  const scale = width / geo.width;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), {
      rootMargin: "1200px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // The page itself, redrawn when the zoom changes.
  useEffect(() => {
    if (!near) return;
    const canvas = pdfCanvas.current;
    if (!canvas) return;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    let stopped = false;
    void (async () => {
      const page = await doc.getPage(index + 1);
      if (stopped) return;
      const px = Math.min(MAX_CANVAS_PX, width * Math.min(2, window.devicePixelRatio || 1));
      const viewport = page.getViewport({ scale: px / geo.width });
      const off = document.createElement("canvas");
      off.width = Math.round(viewport.width);
      off.height = Math.round(viewport.height);
      const ctx = off.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, off.width, off.height);
      task = page.render({ canvasContext: ctx, viewport, canvas: off } as Parameters<
        typeof page.render
      >[0]);
      try {
        await task.promise;
      } catch {
        return;
      }
      if (stopped) return;
      canvas.width = off.width;
      canvas.height = off.height;
      canvas.getContext("2d")?.drawImage(off, 0, 0);
    })();
    return () => {
      stopped = true;
      task?.cancel();
    };
  }, [near, width, doc, index, geo.width]);

  // The marks canvas, sized to the screen's pixels.
  useEffect(() => {
    const c = overlay.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(width * dpr);
    c.height = Math.round(height * dpr);
    register(index, { canvas: c, scale: scale * dpr });
    return () => register(index, null);
  }, [width, height, scale, index, register]);

  return (
    <div
      ref={box}
      className="relative mx-auto bg-white shadow-sm ring-1 ring-black/10"
      style={{ width, height }}
      data-page={index + 1}
    >
      <canvas ref={pdfCanvas} className="absolute inset-0 h-full w-full" aria-hidden />
      <canvas
        ref={overlay}
        className="absolute inset-0 h-full w-full"
        style={{
          touchAction: tool === "hand" ? "pan-x pan-y" : "none",
          cursor: tool === "hand" ? "grab" : tool === "erase" ? "cell" : "crosshair",
        }}
        aria-label={`Page ${index + 1}`}
        onPointerDown={(e) => input.down(e, index)}
        onPointerMove={(e) => input.move(e, index)}
        onPointerUp={(e) => input.up(e, index, false)}
        onPointerCancel={(e) => input.up(e, index, true)}
      />
      <span className="pointer-events-none absolute bottom-1 right-2 text-[10px] text-neutral-400">
        {index + 1}
      </span>
      {children}
    </div>
  );
});

type Editing = { page: number; at: Pt; text: string; index: number | null };

export default function Annotator({
  copyId,
  code,
  checkedPath,
  download,
  upload,
  onClose,
  onSaved,
}: AnnotatorProps) {
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "error"; message: string }
    | {
        status: "ready";
        doc: PdfDoc;
        bytes: Uint8Array;
        pages: PageGeometry[];
        base: string | null;
      }
  >({ status: "loading" });
  const [hist, setHist] = useState<History>(() => startHistory());
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<InkColor>("red");
  const [zoom, setZoom] = useState(0);
  const [fit, setFit] = useState(360);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [saving, setSaving] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const overlays = useRef(new Map<number, Overlay>());
  const marksRef = useRef<Mark[]>([]);
  marksRef.current = hist.marks;
  const savedMarks = useRef<Mark[]>([]);
  const savedAs = useRef<string | null>(null);
  const live = useRef<
    | { id: number; page: number; kind: "pen" | "highlight"; points: Pt[] }
    | { id: number; page: number; kind: "erase"; marks: Mark[] }
    | { id: number; page: number; kind: "tap"; at: Pt }
    | null
  >(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const penSeen = useRef(false);
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const colorRef = useRef(color);
  colorRef.current = color;

  // Open the copy: the answer with the draft's marks, or the checked PDF.
  useEffect(() => {
    let stopped = false;
    let doc: PdfDoc | null = null;
    void (async () => {
      try {
        const draft = readDraft(copyId);
        const src = pickSource(draft, checkedPath);
        const bytes = await download(src.which);
        doc = await pdfDocument(bytes.slice());
        const pages: PageGeometry[] = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const vp = (await doc.getPage(i)).getViewport({ scale: 1 });
          pages.push({
            width: vp.width,
            height: vp.height,
            rotation: vp.rotation,
            toPdf: ([x, y]) => vp.convertToPdfPoint(x, y) as Pt,
          });
        }
        if (stopped) return;
        savedAs.current = src.which === "answer" ? (draft?.savedAs ?? null) : null;
        const marks = src.marks.filter((m) => m.page < pages.length);
        savedMarks.current = src.which === "answer" && draft?.savedAs ? marks : [];
        setHist(startHistory(marks));
        setState({
          status: "ready",
          doc,
          bytes,
          pages,
          base: src.which === "checked" ? checkedPath : null,
        });
      } catch (e) {
        if (!stopped) setState({ status: "error", message: errText(e) });
      }
    })();
    return () => {
      stopped = true;
      void doc?.loadingTask.destroy();
    };
  }, [copyId, checkedPath, download]);

  // Keeps the page from scrolling behind the checker.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // The page width that fits the screen.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() =>
      setFit(Math.max(240, Math.min(MAX_PAGE_WIDTH, el.clientWidth - 24))),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ready = state.status === "ready" ? state : null;
  const base = ready?.base ?? null;

  // Keep a draft on this device while checking.
  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => {
      writeDraft(
        copyId,
        hist.marks.length || savedAs.current
          ? {
              v: 1,
              marks: hist.marks,
              base,
              savedAs: savedAs.current,
              at: new Date().toISOString(),
            }
          : null,
      );
    }, 400);
    return () => window.clearTimeout(t);
  }, [hist.marks, ready, base, copyId]);

  const paint = useCallback((page: number) => {
    const o = overlays.current.get(page);
    if (!o) return;
    const ctx = o.canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, o.canvas.width, o.canvas.height);
    const l = live.current;
    // While erasing, the marks left so far.
    const source = l?.kind === "erase" && l.page === page ? l.marks : marksRef.current;
    const pageMarks = source.filter((m) => m.page === page);
    const extra: Mark[] =
      l && l.page === page && (l.kind === "pen" || l.kind === "highlight")
        ? [
            l.kind === "pen"
              ? { kind: "pen", page, color: colorRef.current, width: PEN_WIDTH, points: l.points }
              : { kind: "highlight", page, width: HIGHLIGHT_WIDTH, points: l.points },
          ]
        : [];
    // Highlights under the ink, as on paper.
    const all = [...pageMarks, ...extra];
    paintMarks(
      ctx,
      all.filter((m) => m.kind === "highlight"),
      o.scale,
    );
    paintMarks(
      ctx,
      all.filter((m) => m.kind !== "highlight"),
      o.scale,
    );
  }, []);

  const register = useCallback(
    (index: number, o: Overlay | null) => {
      if (o) {
        overlays.current.set(index, o);
        paint(index);
      } else overlays.current.delete(index);
    },
    [paint],
  );

  // Repaint every page when the marks change.
  useEffect(() => {
    for (const page of overlays.current.keys()) paint(page);
  }, [hist.marks, paint]);

  const frame = useRef(0);
  const repaintSoon = useCallback(
    (page: number) => {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => paint(page));
    },
    [paint],
  );

  const setMarks = useCallback((marks: Mark[]) => setHist((h) => commit(h, marks)), []);

  const input = useMemo<PageProps["input"]>(() => {
    const point = (e: React.PointerEvent<HTMLCanvasElement>, page: number): Pt => {
      const r = e.currentTarget.getBoundingClientRect();
      const o = overlays.current.get(page);
      const s = o ? r.width / (o.canvas.width / o.scale) : 1;
      return [(e.clientX - r.left) / s, (e.clientY - r.top) / s];
    };
    const unitsPerPx = (e: React.PointerEvent<HTMLCanvasElement>, page: number) => {
      const o = overlays.current.get(page);
      return o ? o.canvas.width / o.scale / e.currentTarget.getBoundingClientRect().width : 1;
    };
    const middle = () => {
      const all = [...touches.current.values()];
      return {
        x: all.reduce((a, t) => a + t.x, 0) / all.length,
        y: all.reduce((a, t) => a + t.y, 0) / all.length,
      };
    };
    const dropLive = () => {
      const l = live.current;
      live.current = null;
      if (l) paint(l.page);
    };
    return {
      down(e, page) {
        if (e.pointerType === "pen") penSeen.current = true;
        const t = toolRef.current;
        if (t === "hand") return;
        if (e.pointerType === "touch") {
          touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          // Two fingers scroll; with a stylus around, one finger does too.
          if (touches.current.size > 1 || penSeen.current) {
            dropLive();
            return;
          }
        }
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (live.current) return;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // The pointer already left; the stroke still ends on pointerup.
        }
        const p = point(e, page);
        if (t === "pen" || t === "highlight") {
          live.current = { id: e.pointerId, page, kind: t, points: [p] };
          repaintSoon(page);
        } else if (t === "erase") {
          const marks = marksRef.current;
          const i = markAt(marks, page, p, 8 * unitsPerPx(e, page));
          live.current = {
            id: e.pointerId,
            page,
            kind: "erase",
            marks: i >= 0 ? marks.filter((_, j) => j !== i) : marks,
          };
          repaintSoon(page);
        } else {
          live.current = { id: e.pointerId, page, kind: "tap", at: p };
        }
      },
      move(e, page) {
        if (e.pointerType === "touch" && touches.current.has(e.pointerId)) {
          const before = middle();
          touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (!live.current || live.current.id !== e.pointerId) {
            const after = middle();
            scroller.current?.scrollBy(before.x - after.x, before.y - after.y);
            return;
          }
        }
        const l = live.current;
        if (!l || l.id !== e.pointerId || l.page !== page) return;
        if (l.kind === "pen" || l.kind === "highlight") {
          const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
          const r = e.currentTarget.getBoundingClientRect();
          const per = unitsPerPx(e, page);
          if (events.length)
            for (const ev of events)
              l.points.push([(ev.clientX - r.left) * per, (ev.clientY - r.top) * per]);
          else l.points.push(point(e, page));
          repaintSoon(page);
        } else if (l.kind === "erase") {
          const i = markAt(l.marks, page, point(e, page), 8 * unitsPerPx(e, page));
          if (i >= 0) {
            l.marks = l.marks.filter((_, j) => j !== i);
            repaintSoon(page);
          }
        }
      },
      up(e, page, cancel) {
        touches.current.delete(e.pointerId);
        const l = live.current;
        if (!l || l.id !== e.pointerId) return;
        live.current = null;
        if (cancel) {
          paint(l.page);
          return;
        }
        const marks = marksRef.current;
        if (l.kind === "pen") {
          setMarks([
            ...marks,
            {
              kind: "pen",
              page,
              color: colorRef.current,
              width: PEN_WIDTH,
              points: thin(l.points),
            },
          ]);
        } else if (l.kind === "highlight") {
          setMarks([
            ...marks,
            { kind: "highlight", page, width: HIGHLIGHT_WIDTH, points: thin(l.points) },
          ]);
        } else if (l.kind === "erase") {
          if (l.marks.length !== marks.length) setMarks(l.marks);
          else paint(page);
        } else if (l.kind === "tap") {
          const t = toolRef.current;
          if (t === "tick" || t === "cross") {
            setMarks([
              ...marks,
              { kind: t, page, color: colorRef.current, at: l.at, size: STAMP_SIZE },
            ]);
          } else if (t === "text") {
            const i = markAt(marks, page, l.at, 4 * unitsPerPx(e, page));
            const hit = i >= 0 ? marks[i] : null;
            if (hit?.kind === "text") {
              setEditing({ page, at: hit.at, text: hit.text, index: i });
            } else {
              setEditing({
                page,
                at: [l.at[0], Math.max(0, l.at[1] - TEXT_SIZE * 0.65)],
                text: "",
                index: null,
              });
            }
          }
        }
      },
    };
  }, [paint, repaintSoon, setMarks]);

  const finishText = useCallback(
    (text: string | null) => {
      const ed = editing;
      setEditing(null);
      if (!ed || text === null) return;
      const clean = text.replace(/\s+$/, "").slice(0, MAX_TEXT);
      const marks = marksRef.current;
      if (ed.index !== null) {
        const old = marks[ed.index];
        if (!old || old.kind !== "text") return;
        if (!clean.trim()) setMarks(marks.filter((_, j) => j !== ed.index));
        else if (clean !== old.text)
          setMarks(marks.map((m, j) => (j === ed.index ? { ...old, text: clean } : m)));
      } else if (clean.trim()) {
        setMarks([
          ...marks,
          {
            kind: "text",
            page: ed.page,
            color: colorRef.current,
            at: ed.at,
            size: TEXT_SIZE,
            text: clean,
          },
        ]);
      }
    },
    [editing, setMarks],
  );

  // Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or Y).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editing) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) setHist(undo);
      else if ((k === "z" && e.shiftKey) || k === "y") setHist(redo);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing]);

  const width = Math.round(fit * ZOOMS[zoom]);
  function changeZoom(next: number) {
    const el = scroller.current;
    const ratio = ZOOMS[next] / ZOOMS[zoom];
    setZoom(next);
    if (el) requestAnimationFrame(() => el.scrollTo({ top: el.scrollTop * ratio }));
  }

  const dirty = hist.marks !== savedMarks.current && hist.marks.length > 0;
  const canSave = Boolean(ready) && hist.marks.length > 0 && !saving;

  function close() {
    if (
      dirty &&
      !window.confirm("Close without saving? Your marks stay as a draft on this device.")
    )
      return;
    onClose();
  }

  async function save() {
    if (!ready) return;
    setSaving(true);
    try {
      const out = await writeMarks(ready.bytes, hist.marks, ready.pages);
      const file = new File([out as BlobPart], `${code}-checked.pdf`, { type: "application/pdf" });
      const { path } = await upload(file);
      if (ready.base === null) {
        // Marks on the answer stay editable; remember which upload has them.
        savedAs.current = path;
        savedMarks.current = hist.marks;
        writeDraft(copyId, {
          v: 1,
          marks: hist.marks,
          base: null,
          savedAs: path,
          at: new Date().toISOString(),
        });
      } else {
        // Marks over an earlier checked PDF are now part of the new one.
        writeDraft(copyId, null);
      }
      toast.success(`Checked copy saved to ${code}`);
      onSaved();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setSaving(false);
    }
  }

  const tools: { id: Tool; label: string; icon: React.ReactNode }[] = [
    { id: "pen", label: "Pen", icon: <PenLine className="h-4 w-4" /> },
    { id: "highlight", label: "Highlighter", icon: <Highlighter className="h-4 w-4" /> },
    { id: "text", label: "Text", icon: <Type className="h-4 w-4" /> },
    { id: "tick", label: "Tick", icon: <Check className="h-4 w-4" /> },
    { id: "cross", label: "Cross", icon: <X className="h-4 w-4" /> },
    { id: "erase", label: "Eraser", icon: <Eraser className="h-4 w-4" /> },
    { id: "hand", label: "Scroll", icon: <Hand className="h-4 w-4" /> },
  ];
  const usesColor = tool === "pen" || tool === "text" || tool === "tick" || tool === "cross";
  const btn =
    "inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold disabled:opacity-40";

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-neutral-200 text-foreground dark:bg-neutral-900"
      role="dialog"
      aria-modal="true"
      aria-label={`Check ${code}`}
    >
      <div className="flex items-center gap-2 border-b border-border bg-background px-3 py-2">
        <button type="button" onClick={close} className={`${btn} border border-border`}>
          <X className="h-4 w-4" /> Close
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-sm font-bold">{code}</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {ready
              ? `${ready.pages.length} page${ready.pages.length === 1 ? "" : "s"} · marks on ${pagesMarked(hist.marks)}${
                  ready.base ? " · over the uploaded checked copy" : ""
                }`
              : "Opening the copy…"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void save()}
          disabled={!canSave}
          className={`${btn} bg-teal-700 px-3 text-white`}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          Save checked copy
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1 border-b border-border bg-background px-2 py-1.5">
        {tools.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tool === t.id}
            title={t.label}
            onClick={() => setTool(t.id)}
            className={`${btn} ${tool === t.id ? "bg-teal-700 text-white" : "hover:bg-muted"}`}
          >
            {t.icon}
            <span className="hidden sm:inline">{t.label}</span>
          </button>
        ))}
        <span className="mx-1 h-6 w-px shrink-0 bg-border" />
        {(Object.keys(INK) as InkColor[]).map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`${c} ink`}
            aria-pressed={color === c}
            disabled={!usesColor}
            onClick={() => setColor(c)}
            className={`${btn} w-9`}
          >
            <span
              className={`h-5 w-5 rounded-full ${color === c ? "ring-2 ring-offset-2 ring-offset-background" : ""}`}
              style={{ background: INK[c].css, ["--tw-ring-color" as string]: INK[c].css }}
            />
          </button>
        ))}
        <span className="mx-1 h-6 w-px shrink-0 bg-border" />
        <button
          type="button"
          title="Undo"
          aria-label="Undo"
          disabled={!hist.past.length}
          onClick={() => setHist(undo)}
          className={`${btn} hover:bg-muted`}
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Redo"
          aria-label="Redo"
          disabled={!hist.undone.length}
          onClick={() => setHist(redo)}
          className={`${btn} hover:bg-muted`}
        >
          <Redo2 className="h-4 w-4" />
        </button>
        <span className="mx-1 h-6 w-px shrink-0 bg-border" />
        <button
          type="button"
          title="Zoom out"
          aria-label="Zoom out"
          disabled={zoom === 0}
          onClick={() => changeZoom(zoom - 1)}
          className={`${btn} hover:bg-muted`}
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <span className="w-10 shrink-0 text-center text-xs tabular-nums">
          {Math.round(ZOOMS[zoom] * 100)}%
        </span>
        <button
          type="button"
          title="Zoom in"
          aria-label="Zoom in"
          disabled={zoom === ZOOMS.length - 1}
          onClick={() => changeZoom(zoom + 1)}
          className={`${btn} hover:bg-muted`}
        >
          <ZoomIn className="h-4 w-4" />
        </button>
      </div>

      <div ref={scroller} className="flex-1 overflow-auto overscroll-contain px-3 py-4">
        {state.status === "loading" && (
          <p className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Opening the copy…
          </p>
        )}
        {state.status === "error" && (
          <div className="mx-auto max-w-sm space-y-3 py-16 text-center">
            <p className="text-sm">{state.message}</p>
            <button type="button" onClick={onClose} className={`${btn} border border-border px-3`}>
              Close
            </button>
          </div>
        )}
        {ready && (
          <div className="flex w-max min-w-full flex-col items-center gap-4">
            {ready.pages.map((geo, i) => (
              <PageView
                key={i}
                index={i}
                geo={geo}
                width={width}
                doc={ready.doc}
                tool={tool}
                register={register}
                input={input}
              >
                {editing?.page === i && (
                  <TextEditor
                    key={`${editing.at[0]}-${editing.at[1]}`}
                    editing={editing}
                    scale={width / geo.width}
                    pageWidth={width}
                    color={
                      editing.index !== null && hist.marks[editing.index]?.kind === "text"
                        ? INK[(hist.marks[editing.index] as Extract<Mark, { kind: "text" }>).color]
                            .css
                        : INK[color].css
                    }
                    onDone={finishText}
                  />
                )}
              </PageView>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TextEditor({
  editing,
  scale,
  pageWidth,
  color,
  onDone,
}: {
  editing: Editing;
  scale: number;
  pageWidth: number;
  color: string;
  onDone: (text: string | null) => void;
}) {
  const [text, setText] = useState(editing.text);
  return (
    <div
      className="absolute z-10 w-56 max-w-full rounded-lg bg-background p-1.5 shadow-lg ring-1 ring-border"
      style={{
        left: Math.max(0, Math.min(editing.at[0] * scale, pageWidth - 232)),
        top: editing.at[1] * scale,
      }}
    >
      <textarea
        autoFocus
        value={text}
        maxLength={MAX_TEXT}
        rows={3}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onDone(null);
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) onDone(text);
        }}
        placeholder="Comment"
        className="w-full resize-none rounded-md border border-border bg-background p-1.5 text-sm"
        style={{ color }}
      />
      <div className="mt-1 flex justify-end gap-1">
        {editing.index !== null && (
          <button
            type="button"
            onClick={() => onDone("")}
            className="rounded-md px-2 py-1 text-xs font-semibold text-red-700"
          >
            Delete
          </button>
        )}
        <button
          type="button"
          onClick={() => onDone(null)}
          className="rounded-md px-2 py-1 text-xs font-semibold text-muted-foreground"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onDone(text)}
          className="rounded-md bg-teal-700 px-2 py-1 text-xs font-semibold text-white"
        >
          Done
        </button>
      </div>
    </div>
  );
}
