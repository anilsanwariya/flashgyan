// Images for flashcards, MCQs and homepage banners, made light before upload:
// every student downloads them, so a 4 MB phone photo would cost 4 MB per view.
// Large images are scaled to STUDY_IMAGE_SIDE on their longest side and saved
// as WebP (JPEG where the browser can't make WebP). Small images and GIFs
// (which may be animated) are kept as they are.
import { toBase64 } from "@/lib/ca-image-file";
import {
  KEEP_BYTES,
  STUDY_IMAGE_SIDE,
  shrinkPlan,
} from "../../supabase/functions/_shared/study-image-plan.ts";

export { KEEP_BYTES, STUDY_IMAGE_SIDE, shrinkPlan };

async function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((r) => canvas.toBlob(r, type, quality));
}

// The image to upload: a smaller copy, or the original when that is lighter.
export async function shrinkImage(blob: Blob, maxSide = STUDY_IMAGE_SIDE): Promise<Blob> {
  const bitmap = await createImageBitmap(blob).catch(() => null);
  if (!bitmap) return blob; // Not readable here: the server checks it anyway.
  const plan = shrinkPlan(
    { type: blob.type, bytes: blob.size, w: bitmap.width, h: bitmap.height },
    maxSide,
  );
  if (plan === "keep") {
    bitmap.close();
    return blob;
  }
  const canvas = document.createElement("canvas");
  canvas.width = plan.w;
  canvas.height = plan.h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, plan.w, plan.h);
  let out = await encode(canvas, "image/webp", 0.82);
  if (!out || out.type !== "image/webp") {
    // No WebP (older Safari): JPEG on white, as JPEG has no transparency.
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, plan.w, plan.h);
    out = await encode(canvas, "image/jpeg", 0.85);
  }
  bitmap.close();
  return out && out.size < blob.size ? out : blob;
}

// What the upload server functions take.
export async function studyImageUpload(file: File, maxSide = STUDY_IMAGE_SIDE) {
  const out = await shrinkImage(file, maxSide);
  return {
    filename: file.name,
    contentType: out.type || file.type || "application/octet-stream",
    dataBase64: await toBase64(out),
  };
}
