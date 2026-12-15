import { describe, expect, it } from "vitest";
import fixture from "../../../tests/fixtures/google-shopping/headphones.json";
import { type SearchDeps, handleSearch } from "@/app/api/search/handler";
import { searchListings } from "@/lib/search/client";
import {
  createMemoryRateLimiter,
  RATE_LIMIT_MAX,
} from "@/lib/search/rate-limit";
import type {
  CachedEntry,
  SearchCacheStore,
} from "@/lib/search/search-listings";
import { createGoogleShoppingSource } from "@/lib/sources/google-shopping/google-shopping-source";
import type { ProductSource } from "@/lib/sources/types";

// #17 ↔ #14 contract: the Results client talks to the real route handler
// (recorded provider fixture, in-memory stores; no network, no database).

function fixtureSource(): ProductSource {
  return createGoogleShoppingSource({
    apiKey: "test-key-not-real",
    fetchFn: async () => new Response(JSON.stringify(fixture)),
  });
}

function memoryCache(): SearchCacheStore {
  const rows = new Map<string, CachedEntry>();
  return {
    get: async (h) => rows.get(h) ?? null,
    set: async (h, payload, expiresAt) => {
      rows.set(h, { payload, expiresAt });
    },
  };
}

function deps(overrides: Partial<SearchDeps> = {}): SearchDeps {
  return {
    sources: [fixtureSource()],
    cache: memoryCache(),
    limiter: createMemoryRateLimiter(),
    getUserId: async () => null,
    recordSearch: async () => {},
    refreshSavedPrices: async () => {},
    enabledPlatforms: async () =>
      new Set(["AMAZON", "EBAY", "WALMART", "BEST_BUY", "TARGET"]),
    recordUsage: async () => {},
    recordSearchStat: async () => {},
    readOverrides: async () => [],
    now: () => new Date("2026-12-13T12:00:00Z"),
    ...overrides,
  };
}

// Routes the client's fetch to the handler in-process.
const viaHandler =
  (d: SearchDeps): typeof fetch =>
  async (input, init) =>
    handleSearch(
      new Request(new URL(String(input), "http://localhost"), init),
      d,
    );

describe("Results client against POST /api/search (#14)", () => {
  it("US-2 AC1: parses the handler's 200 body (listings, failedSources, cached)", async () => {
    const result = await searchListings("wireless headphones", {
      fetchImpl: viaHandler(deps()),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.listings).toHaveLength(6);
    expect(result.data.failedSources).toEqual([]);
  });

  it("US-2 AC2: a failed source reaches the client by id and reason, listings kept", async () => {
    const broken: ProductSource = {
      id: "google-shopping-b",
      search: async () => {
        throw new Error("down");
      },
    };
    const result = await searchListings("wireless headphones", {
      fetchImpl: viaHandler(deps({ sources: [broken, fixtureSource()] })),
    });
    expect(result.ok && result.data.failedSources).toEqual([
      { source: "google-shopping-b", reason: "error" },
    ]);
    expect(result.ok && result.data.listings).toHaveLength(6);
  });

  it("#17 AC4: every source failed is a 200 with no listings, not an error", async () => {
    const broken: ProductSource = {
      id: "google-shopping",
      search: async () => {
        throw new Error("down");
      },
    };
    const result = await searchListings("x", {
      fetchImpl: viaHandler(deps({ sources: [broken] })),
    });
    expect(result).toEqual({
      ok: true,
      data: {
        listings: [],
        failedSources: [{ source: "google-shopping", reason: "error" }],
      },
    });
  });

  it("#14: a 200-character query (the Results cap) is accepted", async () => {
    const result = await searchListings("a".repeat(200), {
      fetchImpl: viaHandler(deps()),
    });
    expect(result.ok).toBe(true);
  });

  it("US-2 AC4: the handler's 429 maps to rate-limited", async () => {
    const d = deps();
    for (let i = 0; i < RATE_LIMIT_MAX; i++) {
      await searchListings("x", { fetchImpl: viaHandler(d) });
    }
    expect(await searchListings("x", { fetchImpl: viaHandler(d) })).toEqual({
      ok: false,
      error: "rate-limited",
    });
  });

  it("#14: no configured source (503) maps to unavailable", async () => {
    expect(
      await searchListings("x", {
        fetchImpl: viaHandler(deps({ sources: [] })),
      }),
    ).toEqual({ ok: false, error: "unavailable" });
  });
});
