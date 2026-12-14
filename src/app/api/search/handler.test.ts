import { describe, expect, it, vi } from "vitest";
import fixture from "../../../../tests/fixtures/google-shopping/headphones.json";
import type {
  CachedEntry,
  SearchCacheStore,
} from "@/lib/search/search-listings";
import {
  RATE_LIMIT_MAX,
  type RateLimiter,
  createMemoryRateLimiter,
} from "@/lib/search/rate-limit";
import { createGoogleShoppingSource } from "@/lib/sources/google-shopping/google-shopping-source";
import type { ProductSource } from "@/lib/sources/types";
import { type SearchDeps, handleSearch } from "./handler";
import { configuredSources } from "./sources";

// Recorded provider response only: no live API calls in tests (US-2 AC5).
function fixtureSource(): ProductSource {
  return createGoogleShoppingSource({
    apiKey: "test-key-not-real",
    fetchFn: async () => new Response(JSON.stringify(fixture)),
  });
}

function memoryCache(): SearchCacheStore {
  const rows = new Map<string, CachedEntry>();
  return {
    get: async (hash) => rows.get(hash) ?? null,
    set: async (hash, payload, expiresAt) => {
      rows.set(hash, { payload, expiresAt });
    },
  };
}

function deps(overrides: Partial<SearchDeps> = {}): SearchDeps {
  return {
    sources: [fixtureSource()],
    cache: memoryCache(),
    limiter: createMemoryRateLimiter(),
    getUserId: async () => null,
    now: () => new Date("2026-12-13T12:00:00Z"),
    ...overrides,
  };
}

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/search", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/search", () => {
  it("US-2 AC1/AC5: returns normalized listings from the recorded fixture", async () => {
    const res = await handleSearch(post({ queries: ["headphones"] }), deps());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.listings).toHaveLength(6);
    expect(body.listings[0]).toMatchObject({
      platform: "AMAZON",
      price: 179.99,
    });
    expect(body).toMatchObject({ failedSources: [], cached: false });
  });

  it("US-2 AC2: names a failed source and still returns the others", async () => {
    const broken: ProductSource = {
      id: "broken",
      search: async () => {
        throw new Error("down");
      },
    };
    const res = await handleSearch(
      post({ queries: ["headphones"] }),
      deps({ sources: [broken, fixtureSource()] }),
    );
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.listings).toHaveLength(6);
    expect(body.failedSources).toEqual([{ source: "broken", reason: "error" }]);
  });

  it("US-2 AC3: serves a repeated search from the cache", async () => {
    const d = deps();
    await handleSearch(post({ queries: ["headphones"] }), d);
    const res = await handleSearch(post({ queries: ["Headphones"] }), d);
    expect((await res.json()).cached).toBe(true);
  });

  it("#14 AC1: malformed JSON is a 400 with an error message", async () => {
    const res = await handleSearch(post("{not json"), deps());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.any(String) });
  });

  it("#14 AC1: an invalid request is a 400 and calls no source", async () => {
    const source = fixtureSource();
    const search = vi.spyOn(source, "search");
    const res = await handleSearch(
      post({ queries: [] }),
      deps({ sources: [source] }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.any(String) });
    expect(search).not.toHaveBeenCalled();
  });

  it("#14 AC1: no configured source is a 503", async () => {
    const res = await handleSearch(
      post({ queries: ["headphones"] }),
      deps({ sources: [] }),
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: expect.any(String) });
  });

  it("US-2 AC4: the 21st search from one guest IP in 10 minutes is a 429 with Retry-After", async () => {
    const d = deps();
    const guest = { "x-real-ip": "203.0.113.7" };
    for (let i = 0; i < RATE_LIMIT_MAX; i++) {
      expect(
        (await handleSearch(post({ queries: ["headphones"] }, guest), d))
          .status,
      ).toBe(200);
    }
    const res = await handleSearch(post({ queries: ["headphones"] }, guest), d);
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("600");
    expect(await res.json()).toEqual({ error: expect.any(String) });

    const other = await handleSearch(
      post({ queries: ["headphones"] }, { "x-real-ip": "203.0.113.8" }),
      d,
    );
    expect(other.status).toBe(200);
  });

  it("US-2 AC4: a signed-in shopper is limited by account, read from the server session", async () => {
    const hit = vi.fn<RateLimiter["hit"]>(async () => ({ allowed: true }));
    await handleSearch(
      post({ queries: ["headphones"] }, { "x-real-ip": "203.0.113.7" }),
      deps({ limiter: { hit }, getUserId: async () => "user_1" }),
    );
    expect(hit).toHaveBeenCalledWith("user:user_1", expect.any(Date));
  });

  it("US-2 AC4: an unavailable rate-limit store does not take search down", async () => {
    const limiter: RateLimiter = {
      hit: async () => {
        throw new Error("db down");
      },
    };
    const res = await handleSearch(
      post({ queries: ["headphones"] }),
      deps({ limiter }),
    );
    expect(res.status).toBe(200);
  });
});

describe("configuredSources", () => {
  it("#14 AC1: has the Google Shopping source only when its API key is set", () => {
    expect(configuredSources({}).map((s) => s.id)).toEqual([]);
    expect(configuredSources({ SERPAPI_API_KEY: "" })).toEqual([]);
    expect(
      configuredSources({ SERPAPI_API_KEY: "k" }).map((s) => s.id),
    ).toEqual(["google-shopping"]);
  });
});
