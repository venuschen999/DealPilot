// Claude gains nothing from images above ~1568 px on the long side, and
// Vercel caps request bodies at 4.5 MB, so photos are shrunk before upload.
export const MAX_UPLOAD_EDGE = 1568;

export function fitWithin(
  width: number,
  height: number,
  maxEdge = MAX_UPLOAD_EDGE,
): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
