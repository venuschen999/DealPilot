// Reads a JSON request body with a byte limit. Content-Length is checked
// first so an oversized body is never read into memory; the byte count after
// reading is the backstop for a missing or wrong header.
export type LimitedJson =
  | { ok: true; json: unknown }
  | { ok: false; reason: "too-large" | "invalid-json" };

export async function readLimitedJson(
  request: Request,
  maxBytes: number,
): Promise<LimitedJson> {
  if (Number(request.headers.get("content-length")) > maxBytes) {
    return { ok: false, reason: "too-large" };
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxBytes) {
    return { ok: false, reason: "too-large" };
  }
  try {
    return { ok: true, json: JSON.parse(text) };
  } catch {
    return { ok: false, reason: "invalid-json" };
  }
}
