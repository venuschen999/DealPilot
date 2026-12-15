import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import notJson from "../../../../tests/fixtures/anthropic/extract-not-json.json";
import valid from "../../../../tests/fixtures/anthropic/extract-valid.json";
import { MAX_IMAGE_BYTES } from "@/lib/ai/image";
import {
  RATE_LIMIT_MAX,
  type RateLimiter,
  createMemoryRateLimiter,
} from "@/lib/search/rate-limit";
import { type ExtractDeps, handleExtract } from "./handler";

// Recorded model responses replayed through the real SDK (#15 AC4).
function clientReplaying(...bodies: unknown[]) {
  const queue = [...bodies];
  const fetch = vi.fn(
    async () =>
      new Response(JSON.stringify(queue.shift()), {
        headers: { "content-type": "application/json" },
      }),
  );
  const client = new Anthropic({
    apiKey: "test-key-not-real",
    maxRetries: 0,
    fetch: fetch as unknown as typeof globalThis.fetch,
  });
  return { client, fetch };
}

function deps(overrides: Partial<ExtractDeps> = {}): ExtractDeps {
  return {
    client: clientReplaying(valid).client,
    limiter: createMemoryRateLimiter(),
    getUserId: async () => null,
    now: () => new Date("2026-12-14T12:00:00Z"),
    ...overrides,
  };
}

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

function form(fields: Record<string, string | Blob>, headers?: HeadersInit) {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  return new Request("http://localhost/api/extract", {
    method: "POST",
    body,
    headers,
  });
}

const file = (
  bytes: Uint8Array<ArrayBuffer>,
  name = "photo.jpg",
  type = "image/jpeg",
) => new File([bytes], name, { type });

// Guests get per-IP limits only on Vercel, which sets the IP headers (#64).
beforeEach(() => vi.stubEnv("VERCEL", "1"));
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/extract", () => {
  it("US-1 AC3: returns extracted attributes and queries for a product name", async () => {
    const res = await handleExtract(
      form({ product: "Over-ear headphones", budget: "200" }),
      deps(),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe("model");
    expect(body.queries[0]).toBe(
      "over-ear wireless ANC headphones black bluetooth",
    );
    expect(body.attributes).toMatchObject({
      category: "Over-ear headphones",
      budget: 200,
    });
  });

  it("US-1 AC2 / #15 AC1: accepts a JPG photo and sends it to the model", async () => {
    const { client, fetch } = clientReplaying(valid);
    const res = await handleExtract(
      form({ image: file(JPEG) }),
      deps({ client }),
    );
    expect(res.status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("#15 AC1: a file that is not JPG, PNG or WEBP is a 400, whatever its name says", async () => {
    const fake = new TextEncoder().encode("GIF89a not allowed");
    const { client, fetch } = clientReplaying(valid);
    const res = await handleExtract(
      form({ product: "lamp", image: file(fake, "photo.jpg", "image/jpeg") }),
      deps({ client }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: expect.stringMatching(/JPG, PNG or WEBP/),
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("#15 AC1: an image over 10 MB is a 400", async () => {
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big.set(JPEG);
    const res = await handleExtract(form({ image: file(big) }), deps());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.stringMatching(/10 MB/) });
  });

  it("#15 AC1: an empty file input (no file chosen) is treated as no image", async () => {
    const res = await handleExtract(
      form({
        product: "lamp",
        image: new File([], "", { type: "application/octet-stream" }),
      }),
      deps(),
    );
    expect(res.status).toBe(200);
  });

  it("US-1 AC1: neither a product name nor an image is a 400", async () => {
    const res = await handleExtract(form({ color: "Black" }), deps());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.any(String) });
  });

  it("#15 AC1: a body that is not multipart form data is a 400", async () => {
    const req = new Request("http://localhost/api/extract", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ product: "lamp" }),
    });
    const res = await handleExtract(req, deps());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.any(String) });
  });

  it("#15 AC2: falls back to the typed fields when the model output is unusable", async () => {
    const { client } = clientReplaying(notJson, notJson);
    const res = await handleExtract(
      form({ product: "desk lamp", brand: "IKEA" }),
      deps({ client }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      attributes: { brand: "IKEA", features: [] },
      queries: ["desk lamp"],
      source: "fallback",
    });
  });

  it("#15 AC2: an image-only search with no usable model output asks for a product name (422)", async () => {
    const { client } = clientReplaying(notJson, notJson);
    const res = await handleExtract(
      form({ image: file(JPEG) }),
      deps({ client }),
    );
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: expect.stringMatching(/product name/i),
    });
  });

  it("#15 AC3: the response never contains the uploaded image", async () => {
    const marker = new Uint8Array([
      ...JPEG,
      ...new TextEncoder().encode("SECRET-PIXELS"),
    ]);
    const res = await handleExtract(form({ image: file(marker) }), deps());
    const text = await res.text();
    expect(text).not.toContain("SECRET-PIXELS");
    expect(text).not.toContain(Buffer.from(marker).toString("base64"));
  });

  it("architecture: limits extraction to 20 calls per 10 minutes per guest IP, separately from search", async () => {
    const hit = vi.fn<RateLimiter["hit"]>(async () => ({ allowed: true }));
    await handleExtract(
      form({ product: "lamp" }, { "x-real-ip": "203.0.113.7" }),
      deps({ limiter: { hit } }),
    );
    expect(hit).toHaveBeenCalledWith(
      "extract:ip:203.0.113.7",
      expect.any(Date),
    );

    const d = deps({ client: null });
    for (let i = 0; i < RATE_LIMIT_MAX; i++) {
      await handleExtract(
        form({ product: "lamp" }, { "x-real-ip": "1.1.1.1" }),
        d,
      );
    }
    const res = await handleExtract(
      form({ product: "lamp" }, { "x-real-ip": "1.1.1.1" }),
      d,
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("600");
  });
});
