// When a study image (flashcard, MCQ, banner) is made smaller before upload,
// and to what size. Used by src/lib/study-image.ts in the admin's browser.

export const STUDY_IMAGE_SIDE = 1600;
export const KEEP_BYTES = 300_000;

// "keep" or the size to draw at.
export function shrinkPlan(
  img: { type: string; bytes: number; w: number; h: number },
  maxSide = STUDY_IMAGE_SIDE,
): "keep" | { w: number; h: number } {
  if (img.type === "image/gif") return "keep";
  const scale = Math.min(1, maxSide / Math.max(img.w, img.h));
  if (scale === 1 && img.bytes <= KEEP_BYTES) return "keep";
  return {
    w: Math.max(1, Math.round(img.w * scale)),
    h: Math.max(1, Math.round(img.h * scale)),
  };
}
