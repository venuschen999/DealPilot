import { describe, expect, it, vi } from "vitest";
import type { Listing, ProductSource } from "@/lib/sources/types";
import { makeListing } from "./listing-fixture";
import { queryHash } from "./query-hash";
import {
  CACHE_TTL_MS,
  type CachedEntry,
  type SearchCacheStore,
  searchListings,
} from "./search-listings";

function memoryCache(): SearchCacheStore & { rows: Map<string, CachedEntry> } {
  const rows = new Map<string, CachedEntry>();
  return {
    rows,
    get: vi.fn(async (hash: string) => rows.get(hash) ?? null),
    set: vi.fn(async (hash: string, payload: Listing[], expiresAt: Date) => {
      rows.set(hash, { payload, expiresAt });
    }),
  };
}

function okSource(id = "ok", listings = [makeListing({ id: "x" })]) {
  return { id, search: vi.fn(async () => listings) } satisfies ProductSource;
}

function failingSource(id = "bad") {
  return {
    id,
    search: vi.fn(async (): Promise<Listing[]> => {
      throw new Error("down");
    }),
  } satisfies ProductSource;
}

const T0 = new Date("2026-12-13T12:00:00Z");
const at = (ms: number) => () => new Date(T0.getTime() + ms);

describe("searchListings", () => {
  it("US-2 AC3: caches for 30 minutes", () => {
    expect(CACHE_TTL_MS).toBe(30 * 60 * 1000);
  });

  it("US-2 AC3: a fresh search calls the sources and stores the result for 30 minutes", async () => {
    const cache = memoryCache();
    const source = okSource();
    const result = await searchListings({
      queries: ["headphones"],
      sources: [source],
      cache,
      now: at(0),
    });
    expect(result).toEqual({
      listings: [makeListing({ id: "x" })],
      failedSources: [],
      cached: false,
    });
    expect(cache.set).toHaveBeenCalledWith(
      queryHash(["headphones"], ["ok"]),
      [makeListing({ id: "x" })],
      new Date(T0.getTime() + CACHE_TTL_MS),
    );
  });

  it("US-2 AC3: an identical search within 30 minutes is served from the cache without calling sources", async () => {
    const cache = memoryCache();
    const source = okSource();
    await searchListings({
      queries: ["Headphones"],
      sources: [source],
      cache,
      now: at(0),
    });
    const second = await searchListings({
      queries: [" headphones "],
      sources: [source],
      cache,
      now: at(CACHE_TTL_MS - 1),
    });
    expect(source.search).toHaveBeenCalledTimes(1);
    expect(second).toEqual({
      listings: [makeListing({ id: "x" })],
      failedSources: [],
      cached: true,
    });
  });

  it("US-2 AC3: after 30 minutes the sources are called again", async () => {
    const cache = memoryCache();
    const source = okSource();
    await searchListings({
      queries: ["headphones"],
      sources: [source],
      cache,
      now: at(0),
    });
    const later = await searchListings({
      queries: ["headphones"],
      sources: [source],
      cache,
      now: at(CACHE_TTL_MS),
    });
    expect(source.search).toHaveBeenCalledTimes(2);
    expect(later.cached).toBe(false);
  });

  it("US-2 AC3: a search where any source failed is not cached", async () => {
    const cache = memoryCache();
    const result = await searchListings({
      queries: ["headphones"],
      sources: [okSource(), failingSource()],
      cache,
      now: at(0),
    });
    expect(result.failedSources).toEqual([{ source: "bad", reason: "error" }]);
    expect(cache.set).not.toHaveBeenCalled();
  });

  it("US-2 AC3: a cached payload that is no longer a valid Listing[] counts as a miss", async () => {
    const cache = memoryCache();
    const hash = queryHash(["headphones"], ["ok"]);
    cache.rows.set(hash, {
      payload: [{ id: "x", price: "not a number" }],
      expiresAt: new Date(T0.getTime() + CACHE_TTL_MS),
    });
    const source = okSource();
    const result = await searchListings({
      queries: ["headphones"],
      sources: [source],
      cache,
      now: at(0),
    });
    expect(source.search).toHaveBeenCalledTimes(1);
    expect(result.cached).toBe(false);
  });

  it("US-2 AC2: a cache that cannot be read or written never blocks the search", async () => {
    const cache: SearchCacheStore = {
      get: async () => {
        throw new Error("db down");
      },
      set: async () => {
        throw new Error("db down");
      },
    };
    const result = await searchListings({
      queries: ["headphones"],
      sources: [okSource()],
      cache,
      now: at(0),
    });
    expect(result.listings.map((l) => l.id)).toEqual(["x"]);
    expect(result.cached).toBe(false);
  });
});
