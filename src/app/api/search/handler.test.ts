import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
import { searchHash } from "@/lib/search/query-hash";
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

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/search", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

// Guests get per-IP limits only on Vercel, which sets the IP headers (#64).
beforeEach(() => vi.stubEnv("VERCEL", "1"));
afterEach(() => vi.unstubAllEnvs());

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

describe("POST /api/search history (#21)", () => {
  const recorder = () => vi.fn<SearchDeps["recordSearch"]>(async () => {});
  const signedIn = { getUserId: async () => "user-1" };

  it("#21 AC2: a signed-in Results search (recordHistory) records the query once", async () => {
    const recordSearch = recorder();
    const res = await handleSearch(
      post({ queries: ["  wireless   headphones "], recordHistory: true }),
      deps({ ...signedIn, recordSearch }),
    );
    expect(res.status).toBe(200);
    expect(recordSearch).toHaveBeenCalledExactlyOnceWith(
      "user-1",
      "wireless headphones",
    );
  });

  it("#21 AC2: a cached search is still a search and records it", async () => {
    const recordSearch = recorder();
    const d = deps({ ...signedIn, recordSearch });
    await handleSearch(
      post({ queries: ["headphones"], recordHistory: true }),
      d,
    );
    const res = await handleSearch(
      post({ queries: ["headphones"], recordHistory: true }),
      d,
    );
    expect((await res.json()).cached).toBe(true);
    expect(recordSearch).toHaveBeenCalledTimes(2);
  });

  it("#21 AC2: Compare's re-run (no recordHistory) and guests record nothing", async () => {
    const recordSearch = recorder();
    await handleSearch(
      post({ queries: ["headphones"] }),
      deps({ ...signedIn, recordSearch }),
    );
    await handleSearch(
      post({ queries: ["headphones"], recordHistory: true }),
      deps({ recordSearch }),
    );
    expect(recordSearch).not.toHaveBeenCalled();
  });

  it("#21 AC2: rejected searches (400, 429) record nothing", async () => {
    const recordSearch = recorder();
    const full: RateLimiter = {
      hit: async () => ({ allowed: false, retryAfterSeconds: 60 }),
    };
    const r1 = await handleSearch(
      post({ queries: [], recordHistory: true }),
      deps({ ...signedIn, recordSearch }),
    );
    const r2 = await handleSearch(
      post({ queries: ["headphones"], recordHistory: true }),
      deps({ ...signedIn, recordSearch, limiter: full }),
    );
    expect([r1.status, r2.status]).toEqual([400, 429]);
    expect(recordSearch).not.toHaveBeenCalled();
  });

  it("#21 AC2: a failed history write never fails the search or logs the query", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await handleSearch(
      post({ queries: ["secret gift idea"], recordHistory: true }),
      deps({
        ...signedIn,
        recordSearch: async () => {
          throw new Error("db down");
        },
      }),
    );
    expect(res.status).toBe(200);
    expect(warn).toHaveBeenCalledWith("search history write failed", "db down");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("secret gift idea");
    warn.mockRestore();
  });
});

describe("POST /api/search session lookup (#21 review)", () => {
  it("#21 AC2: a failed session lookup is logged, the search still runs and nothing is recorded", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const recordSearch = vi.fn<SearchDeps["recordSearch"]>(async () => {});
    const res = await handleSearch(
      post({ queries: ["headphones"], recordHistory: true }),
      deps({
        getUserId: async () => {
          throw new Error("session store down");
        },
        recordSearch,
      }),
    );
    expect(res.status).toBe(200);
    expect(warn).toHaveBeenCalledWith(
      "session lookup failed",
      "session store down",
    );
    expect(recordSearch).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("POST /api/search wishlist prices (#20)", () => {
  const refresher = () =>
    vi.fn<SearchDeps["refreshSavedPrices"]>(async () => {});
  const signedIn = { getUserId: async () => "user-1" };

  it("US-7 AC2: a signed-in search refreshes current prices on that shopper's saved items", async () => {
    const refreshSavedPrices = refresher();
    const res = await handleSearch(
      post({ queries: ["headphones"] }),
      deps({ ...signedIn, refreshSavedPrices }),
    );
    const { listings } = await res.json();
    expect(refreshSavedPrices).toHaveBeenCalledOnce();
    const [userId, seen] = refreshSavedPrices.mock.calls[0];
    expect(userId).toBe("user-1");
    expect(seen.map((l) => l.url)).toEqual(
      listings.map((l: { url: string }) => l.url),
    );
  });

  it("US-7 AC3: a guest search touches no wishlist", async () => {
    const refreshSavedPrices = refresher();
    await handleSearch(
      post({ queries: ["headphones"] }),
      deps({ refreshSavedPrices }),
    );
    expect(refreshSavedPrices).not.toHaveBeenCalled();
  });

  it("#20: a failed price refresh never breaks search", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await handleSearch(
      post({ queries: ["headphones"] }),
      deps({
        ...signedIn,
        refreshSavedPrices: async () => {
          throw new Error("db down");
        },
      }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).listings).toHaveLength(6);
    expect(warn).toHaveBeenCalledWith(
      "wishlist price refresh failed",
      "db down",
    );
    warn.mockRestore();
  });
});

describe("POST /api/search admin source switches (#23)", () => {
  const withoutTarget = {
    enabledPlatforms: async () =>
      new Set(["AMAZON", "EBAY", "WALMART", "BEST_BUY"] as const),
  };
  const platforms = (body: { listings: { platform: string }[] }) =>
    body.listings.map((l) => l.platform);

  it("US-9 AC2: leaves out listings from a platform an admin turned off", async () => {
    const res = await handleSearch(
      post({ queries: ["headphones"] }),
      deps(withoutTarget),
    );
    const body = await res.json();
    expect(platforms(body)).not.toContain("TARGET");
    expect(platforms(body)).toContain("AMAZON");
  });

  it("US-9 AC2: applies the switch to cached results too", async () => {
    const shared = deps();
    await handleSearch(post({ queries: ["headphones"] }), shared);
    const res = await handleSearch(post({ queries: ["headphones"] }), {
      ...shared,
      ...withoutTarget,
    });
    const body = await res.json();
    expect(body.cached).toBe(true);
    expect(platforms(body)).not.toContain("TARGET");
  });

  it("US-9 AC2: a failed switch lookup serves every platform and logs it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await handleSearch(
      post({ queries: ["headphones"] }),
      deps({
        enabledPlatforms: async () => {
          throw new Error("db down");
        },
      }),
    );
    expect(res.status).toBe(200);
    expect(platforms(await res.json())).toContain("TARGET");
    expect(warn).toHaveBeenCalledWith("source config read failed", "db down");
    warn.mockRestore();
  });

  it("US-9 AC2: refreshes saved prices only from listings it served", async () => {
    const refreshSavedPrices = vi.fn<SearchDeps["refreshSavedPrices"]>(
      async () => {},
    );
    const res = await handleSearch(
      post({ queries: ["headphones"] }),
      deps({
        ...withoutTarget,
        refreshSavedPrices,
        getUserId: async () => "user-1",
      }),
    );
    const served = (await res.json()).listings.map(
      (l: { url: string }) => l.url,
    );
    const seen = refreshSavedPrices.mock.calls[0][1].map((l) => l.url);
    expect(seen).toEqual(served);
  });
});

describe("POST /api/search usage (#23)", () => {
  const recorder = () => vi.fn<SearchDeps["recordUsage"]>(async () => {});

  it("US-9 AC3: records one provider call per query for each source", async () => {
    const recordUsage = recorder();
    await handleSearch(
      post({ queries: ["headphones", "anc headphones"] }),
      deps({ recordUsage }),
    );
    expect(recordUsage).toHaveBeenCalledExactlyOnceWith(
      "google-shopping",
      2,
      new Date("2026-12-13T00:00:00Z"),
      0,
    );
  });

  it("US-9 AC3: a failed source still counts, since the provider bills the call", async () => {
    const recordUsage = recorder();
    const broken: ProductSource = {
      id: "broken",
      search: async () => {
        throw new Error("down");
      },
    };
    await handleSearch(
      post({ queries: ["headphones"] }),
      deps({ sources: [broken, fixtureSource()], recordUsage }),
    );
    const day = new Date("2026-12-13T00:00:00Z");
    expect(recordUsage).toHaveBeenCalledWith("broken", 1, day, 0);
    expect(recordUsage).toHaveBeenCalledWith("google-shopping", 1, day, 0);
  });

  it("US-9 AC3: a cached search makes no provider call and records none", async () => {
    const recordUsage = recorder();
    const shared = deps({ recordUsage });
    await handleSearch(post({ queries: ["headphones"] }), shared);
    await handleSearch(post({ queries: ["headphones"] }), shared);
    expect(recordUsage).toHaveBeenCalledOnce();
  });

  it("US-9 AC3: rejected searches record nothing", async () => {
    const recordUsage = recorder();
    await handleSearch(post({ queries: [] }), deps({ recordUsage }));
    expect(recordUsage).not.toHaveBeenCalled();
  });

  it("US-9 AC3: a failed usage write never breaks search", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await handleSearch(
      post({ queries: ["headphones"] }),
      deps({
        recordUsage: async () => {
          throw new Error("db down");
        },
      }),
    );
    expect(res.status).toBe(200);
    expect(warn).toHaveBeenCalledWith("usage write failed", "db down");
    warn.mockRestore();
  });
});

describe("POST /api/search counters (#53)", () => {
  const DAY = new Date("2026-12-13T00:00:00Z");

  it("US-9: a source that timed out adds one timeout to its usage", async () => {
    vi.useFakeTimers();
    try {
      const recordUsage = vi.fn<SearchDeps["recordUsage"]>(async () => {});
      const hung: ProductSource = {
        id: "hung",
        search: () => new Promise(() => {}),
      };
      const pending = handleSearch(
        post({ queries: ["headphones"] }),
        deps({ sources: [hung, fixtureSource()], recordUsage }),
      );
      await vi.advanceTimersByTimeAsync(8_000);
      expect((await pending).status).toBe(200);
      expect(recordUsage).toHaveBeenCalledWith("hung", 1, DAY, 1);
      expect(recordUsage).toHaveBeenCalledWith("google-shopping", 1, DAY, 0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("US-9: records each search, and whether the cache served it", async () => {
    const recordSearchStat = vi.fn<SearchDeps["recordSearchStat"]>(
      async () => {},
    );
    const shared = deps({ recordSearchStat });
    await handleSearch(post({ queries: ["headphones"] }), shared);
    await handleSearch(post({ queries: ["headphones"] }), shared);
    expect(recordSearchStat.mock.calls).toEqual([
      [false, DAY],
      [true, DAY],
    ]);
  });

  it("US-9: rejected searches are not counted", async () => {
    const recordSearchStat = vi.fn<SearchDeps["recordSearchStat"]>(
      async () => {},
    );
    await handleSearch(post({ queries: [] }), deps({ recordSearchStat }));
    expect(recordSearchStat).not.toHaveBeenCalled();
  });

  it("US-9: a failed counter write never breaks search", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await handleSearch(
      post({ queries: ["headphones"] }),
      deps({
        recordSearchStat: async () => {
          throw new Error("db down");
        },
      }),
    );
    expect(res.status).toBe(200);
    expect(warn).toHaveBeenCalledWith("search stat write failed", "db down");
    warn.mockRestore();
  });
});

describe("POST /api/search admin decisions (#24)", () => {
  const hash = searchHash(["headphones"]);
  async function urls() {
    const res = await handleSearch(post({ queries: ["headphones"] }), deps());
    return (await res.json()).listings as { url: string; matchType: string }[];
  }

  it("US-9 AC3: drops a blocked listing and relabels one for this search", async () => {
    const [first, second] = await urls();
    const readOverrides = vi.fn<SearchDeps["readOverrides"]>(async () => [
      { listingUrl: first.url, queryHash: null, action: "BLOCK_EVERYWHERE" },
      { listingUrl: second.url, queryHash: hash, action: "RELABEL_SIMILAR" },
    ]);
    const res = await handleSearch(
      post({ queries: ["headphones"] }),
      deps({ readOverrides }),
    );
    const listings = (await res.json()).listings as (typeof first)[];
    expect(listings.map((l) => l.url)).not.toContain(first.url);
    expect(listings.find((l) => l.url === second.url)?.matchType).toBe(
      "SIMILAR",
    );
    expect(readOverrides.mock.calls[0][0]).toContain(first.url);
  });

  it("US-9 AC3: applies decisions to cached results too", async () => {
    const [first] = await urls();
    const shared = deps();
    await handleSearch(post({ queries: ["headphones"] }), shared);
    const res = await handleSearch(post({ queries: ["headphones"] }), {
      ...shared,
      readOverrides: async () => [
        {
          listingUrl: first.url,
          queryHash: hash,
          action: "REMOVE_FROM_SEARCH",
        },
      ],
    });
    const body = await res.json();
    expect(body.cached).toBe(true);
    expect(body.listings.map((l: { url: string }) => l.url)).not.toContain(
      first.url,
    );
  });

  it("US-9 AC3: a decision for another search changes nothing", async () => {
    const [first] = await urls();
    const res = await handleSearch(
      post({ queries: ["headphones"] }),
      deps({
        readOverrides: async () => [
          {
            listingUrl: first.url,
            queryHash: "other",
            action: "REMOVE_FROM_SEARCH",
          },
        ],
      }),
    );
    expect(
      (await res.json()).listings.map((l: { url: string }) => l.url),
    ).toContain(first.url);
  });

  it("US-9 AC3: a failed decision lookup serves the results and logs it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await handleSearch(
      post({ queries: ["headphones"] }),
      deps({
        readOverrides: async () => {
          throw new Error("db down");
        },
      }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).listings).toHaveLength(6);
    expect(warn).toHaveBeenCalledWith(
      "listing override read failed",
      "db down",
    );
    warn.mockRestore();
  });
});
