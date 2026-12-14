// PRD US-1: images must be JPG, PNG or WEBP up to 10 MB.
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export type ImageMediaType = "image/jpeg" | "image/png" | "image/webp";

export type SniffResult =
  | { ok: true; mediaType: ImageMediaType }
  | { ok: false; reason: "empty" | "size" | "type" };

const startsWith = (data: Uint8Array, sig: readonly number[], at = 0) =>
  data.length >= at + sig.length && sig.every((b, i) => data[at + i] === b);

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

// The declared Content-Type and file name are client-controlled, so the type
// is read from the file's own signature, and that is what Claude is told.
export function sniffImage(data: Uint8Array): SniffResult {
  if (data.length === 0) return { ok: false, reason: "empty" };
  if (data.length > MAX_IMAGE_BYTES) return { ok: false, reason: "size" };
  if (startsWith(data, [0xff, 0xd8, 0xff])) {
    return { ok: true, mediaType: "image/jpeg" };
  }
  if (startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { ok: true, mediaType: "image/png" };
  }
  if (startsWith(data, ascii("RIFF")) && startsWith(data, ascii("WEBP"), 8)) {
    return { ok: true, mediaType: "image/webp" };
  }
  return { ok: false, reason: "type" };
}
