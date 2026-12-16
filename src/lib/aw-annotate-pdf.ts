// Writes the marks made in the browser into the copy's PDF (browser only).
// Lines, ticks and crosses go in as vector paths; text goes in as a sharp
// image, so Hindi and any other script comes out exactly as typed.
import { degrees, LineCapStyle, PDFDocument, rgb } from "pdf-lib";
import {
  HIGHLIGHT,
  HIGHLIGHT_OPACITY,
  INK,
  type Mark,
  type Pt,
  stampStrokes,
  strokePath,
} from "@/lib/aw-annotate";
import { MAX_COPY_BYTES } from "@/lib/aw-copies";

// How a page is shown: its size in page units (scale 1, rotation applied)
// and the way back to the PDF's own coordinates.
export type PageGeometry = {
  width: number;
  height: number;
  rotation: number;
  toPdf: (p: Pt) => Pt;
};

export const TEXT_FONT = `600 SIZEpx ui-sans-serif, system-ui, "Noto Sans Devanagari", "Nirmala UI", sans-serif`;
export const TEXT_SCALE = 4;

export function textFont(size: number) {
  return TEXT_FONT.replace("SIZE", String(size));
}

// The text as a PNG at TEXT_SCALE, with its size in page units.
async function textImage(m: Extract<Mark, { kind: "text" }>) {
  const lines = m.text.split("\n");
  const size = m.size * TEXT_SCALE;
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = textFont(size);
  const w = Math.ceil(Math.max(...lines.map((l) => measure.measureText(l).width), 1)) + 4;
  const lineH = Math.ceil(size * 1.3);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = lineH * lines.length;
  const ctx = canvas.getContext("2d")!;
  ctx.font = textFont(size);
  ctx.fillStyle = INK[m.color].css;
  ctx.textBaseline = "top";
  lines.forEach((l, i) => ctx.fillText(l, 2, i * lineH + size * 0.1));
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob) throw new Error("Couldn't prepare a text note.");
  return {
    png: new Uint8Array(await blob.arrayBuffer()),
    w: canvas.width / TEXT_SCALE,
    h: canvas.height / TEXT_SCALE,
  };
}

// The copy's PDF with the marks drawn on its pages.
export async function writeMarks(
  source: Uint8Array,
  marks: Mark[],
  pages: PageGeometry[],
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(source, { ignoreEncryption: true });
  const pdfPages = pdf.getPages();
  for (const m of marks) {
    const page = pdfPages[m.page];
    const geo = pages[m.page];
    if (!page || !geo) continue;
    const line = (
      points: Pt[],
      width: number,
      color: [number, number, number],
      opacity = 1,
      smooth = true,
    ) =>
      page.drawSvgPath(strokePath(points.map(geo.toPdf), true, smooth), {
        x: 0,
        y: 0,
        borderColor: rgb(...color),
        borderWidth: width,
        borderOpacity: opacity,
        borderLineCap: LineCapStyle.Round,
      });
    switch (m.kind) {
      case "pen":
        line(m.points, m.width, INK[m.color].rgb);
        break;
      case "highlight":
        line(m.points, m.width, HIGHLIGHT.rgb, HIGHLIGHT_OPACITY);
        break;
      case "tick":
      case "cross":
        for (const s of stampStrokes(m.kind, m.at, m.size))
          line(s, m.size * 0.12, INK[m.color].rgb, 1, false);
        break;
      case "text": {
        const t = await textImage(m);
        const img = await pdf.embedPng(t.png);
        const [x, y] = geo.toPdf([m.at[0], m.at[1] + t.h]);
        page.drawImage(img, { x, y, width: t.w, height: t.h, rotate: degrees(geo.rotation) });
        break;
      }
    }
  }
  const bytes = await pdf.save();
  if (bytes.byteLength > MAX_COPY_BYTES) throw new Error("The checked copy is over 25 MB.");
  return bytes;
}
