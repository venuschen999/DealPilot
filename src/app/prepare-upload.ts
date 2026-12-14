import { fitWithin } from "@/lib/search-form/resize";

// Vercel accepts request bodies up to 4.5 MB; a photo the browser can't
// re-encode is sent as is only below this.
const MAX_RAW_UPLOAD = 4 * 1024 * 1024;

// Browser-only: shrinks a photo to ≤ 1568 px as JPEG before upload. jsdom has
// no canvas, so the sizing rule is unit-tested in lib/search-form/resize.ts
// and this wrapper is checked in the browser.
export async function prepareUpload(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (blob) return blob;
  } catch {
    // fall through: send the original if it is small enough
  }
  if (file.size <= MAX_RAW_UPLOAD) return file;
  throw new Error("We couldn't shrink that photo. Try a smaller one.");
}
