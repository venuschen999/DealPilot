import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES, sniffImage } from "./image";

const bytes = (...head: number[]) => new Uint8Array([...head, 0, 0, 0, 0]);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const WEBP = bytes(...ascii("RIFF"), 1, 2, 3, 4, ...ascii("WEBP"));

function sized(head: Uint8Array, length: number): Uint8Array {
  const out = new Uint8Array(length);
  out.set(head.subarray(0, Math.min(head.length, length)));
  return out;
}

describe("sniffImage", () => {
  it("US-1 AC2: allows images up to 10 MB", () => {
    expect(MAX_IMAGE_BYTES).toBe(10 * 1024 * 1024);
  });

  it.each([
    ["JPEG", JPEG, "image/jpeg"],
    ["PNG", PNG, "image/png"],
    ["WEBP", WEBP, "image/webp"],
  ])("US-1 AC2 / #15 AC1: accepts %s by its bytes", (_name, data, type) => {
    expect(sniffImage(data)).toEqual({ ok: true, mediaType: type });
  });

  it.each([
    ["GIF", bytes(...ascii("GIF89a"))],
    [
      "a text file renamed .jpg",
      new TextEncoder().encode("hello, not an image"),
    ],
    [
      "a RIFF file that is not WEBP",
      bytes(...ascii("RIFF"), 1, 2, 3, 4, ...ascii("WAVE")),
    ],
    ["a truncated PNG signature", new Uint8Array([0x89, 0x50, 0x4e])],
  ])("#15 AC1: rejects %s", (_name, data) => {
    expect(sniffImage(data)).toEqual({ ok: false, reason: "type" });
  });

  it("#15 AC1: rejects an empty file", () => {
    expect(sniffImage(new Uint8Array())).toEqual({
      ok: false,
      reason: "empty",
    });
  });

  it("#15 AC1: accepts exactly 10 MB and rejects one byte more", () => {
    expect(sniffImage(sized(JPEG, MAX_IMAGE_BYTES)).ok).toBe(true);
    expect(sniffImage(sized(JPEG, MAX_IMAGE_BYTES + 1))).toEqual({
      ok: false,
      reason: "size",
    });
  });
});
