// Answer copies as one PDF, made in the browser: photos (shrunk) and PDFs
// joined in order, with the copy's code and page number stamped at the top of
// every page. The code brings a copy checked in another app (GoodNotes,
// Samsung Notes…) back to the right place.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { MAX_COPY_BYTES, MAX_COPY_PAGES } from "@/lib/aw-copies";

const A4_WIDTH = 595.28;
const MAX_IMAGE_SIDE = 1800;

// Stamps "AW-001234 · 2/5" in a white box at the top right of each page.
export async function stampCopy(pdf: PDFDocument, code: string) {
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pages = pdf.getPages();
  pages.forEach((page, i) => {
    const { width, height } = page.getSize();
    const size = Math.max(8, Math.min(12, width / 55));
    const text = `${code}  ·  ${i + 1}/${pages.length}`;
    const w = font.widthOfTextAtSize(text, size);
    const x = width - w - size * 2;
    const y = height - size * 2.4;
    page.drawRectangle({
      x: x - size * 0.6,
      y: y - size * 0.5,
      width: w + size * 1.2,
      height: size * 1.8,
      color: rgb(1, 1, 1),
      borderColor: rgb(0.06, 0.46, 0.43),
      borderWidth: 0.8,
      opacity: 0.95,
    });
    page.drawText(text, { x, y, size, font, color: rgb(0.06, 0.46, 0.43) });
  });
}

async function imageAsJpeg(file: File): Promise<Uint8Array> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`${file.name}: this photo format can't be read. Use JPG or PNG.`);
  });
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't prepare photos.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8));
  if (!blob) throw new Error(`${file.name}: couldn't prepare this photo.`);
  return new Uint8Array(await blob.arrayBuffer());
}

export function isPdfFile(file: File) {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

// The copy's PDF from the student's files, in the order given, with how many
// pages each file became.
export async function buildCopyPdf(
  files: File[],
  code: string,
): Promise<{ bytes: Uint8Array; filePages: number[] }> {
  if (!files.length) throw new Error("Add photos or a PDF of your answer.");
  const out = await PDFDocument.create();
  const filePages: number[] = [];
  for (const file of files) {
    const before = out.getPageCount();
    if (isPdfFile(file)) {
      const src = await PDFDocument.load(new Uint8Array(await file.arrayBuffer()), {
        ignoreEncryption: true,
      }).catch(() => {
        throw new Error(`${file.name}: this PDF can't be read.`);
      });
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach((p) => out.addPage(p));
    } else {
      const jpg = await out.embedJpg(await imageAsJpeg(file));
      const height = (A4_WIDTH * jpg.height) / jpg.width;
      const page = out.addPage([A4_WIDTH, height]);
      page.drawImage(jpg, { x: 0, y: 0, width: A4_WIDTH, height });
    }
    filePages.push(out.getPageCount() - before);
    if (out.getPageCount() > MAX_COPY_PAGES) {
      throw new Error(`A copy can have at most ${MAX_COPY_PAGES} pages.`);
    }
  }
  await stampCopy(out, code);
  out.setTitle(code);
  const bytes = await out.save();
  if (bytes.byteLength > MAX_COPY_BYTES) {
    throw new Error("The copy is over 25 MB. Send fewer or smaller photos.");
  }
  return { bytes, filePages };
}

// The copy's PDF on the server, from pages sent through the Telegram bot
// (Telegram's JPEG photos, JPG or PNG files, PDFs), in order, stamped like a
// copy made in the browser. No resizing: Telegram has already shrunk photos.
export async function copyPdfFromPages(
  pages: { kind: "photo" | "jpeg" | "png" | "pdf"; bytes: Uint8Array }[],
  code: string,
): Promise<{ bytes: Uint8Array; pages: number }> {
  const out = await PDFDocument.create();
  for (const p of pages) {
    if (p.kind === "pdf") {
      const src = await PDFDocument.load(p.bytes, { ignoreEncryption: true }).catch(() => {
        throw new Error("A PDF you sent can't be read. Please send photos of the pages instead.");
      });
      for (const page of await out.copyPages(src, src.getPageIndices())) out.addPage(page);
    } else {
      const img =
        p.kind === "png"
          ? await out.embedPng(p.bytes)
          : await out.embedJpg(p.bytes).catch(() => {
              throw new Error("A photo couldn't be read. Please send it again as a photo.");
            });
      const height = (A4_WIDTH * img.height) / img.width;
      out.addPage([A4_WIDTH, height]).drawImage(img, { x: 0, y: 0, width: A4_WIDTH, height });
    }
    if (out.getPageCount() > MAX_COPY_PAGES)
      throw new Error(`A copy can have at most ${MAX_COPY_PAGES} pages.`);
  }
  if (!out.getPageCount()) throw new Error("Send photos of your pages, or a PDF.");
  await stampCopy(out, code);
  out.setTitle(code);
  const bytes = await out.save();
  if (bytes.byteLength > MAX_COPY_BYTES)
    throw new Error("The copy is over 25 MB. Send the pages as photos rather than files.");
  return { bytes, pages: out.getPageCount() };
}
