import { describe, expect, it, vi } from "vitest";
import type { Listing } from "../sources/types";
import { searchListings, searchQueriesFor } from "./client";
import { searchResponseSchema, sourceLabel } from "./response";

const listing: Listing = {
  id: "a",
  source: "google-shopping",
  platform: "AMAZON",
  storeName: "Amazon.com",
  title: "AuraSound Q45",
  price: 179.99,
  url: "https://www.amazon.com/dp/a",
  rating: 4.6,
  reviewCount: 12_840,
  shipping: "Free shipping",
  returnDays: 30,
  imageUrl: null,
  gtin: null,
  brand: null,
  model: null,
  matchType: "EXACT",
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

describe("searchResponseSchema", () => {
  it("US-2 AC2: accepts a partial success that names the failed source", () => {
    const parsed = searchResponseSchema.parse({
      listings: [listing],
      failedSources: [{ source: "ebay-api", reason: "timeout" }],
    });
    expect(parsed.failedSources).toEqual([
      { source: "ebay-api", reason: "timeout" },
    ]);
    expect(parsed.listings).toHaveLength(1);
  });

  it("US-2 AC3: accepts #14's cached flag (fresh or cache hit) without failing", () => {
    for (const cached of [false, true]) {
      const parsed = searchResponseSchema.parse({
        listings: [listing],
        failedSources: [],
        cached,
      });
      expect(parsed.listings).toHaveLength(1);
    }
  });

  it("rejects a listing with a non-https url (untrusted data)", () => {
    const bad = { ...listing, url: "javascript:alert(1)" };
    expect(
      searchResponseSchema.safeParse({ listings: [bad], failedSources: [] })
        .success,
    ).toBe(false);
  });

  it("rejects an unknown failure reason", () => {
    expect(
      searchResponseSchema.safeParse({
        listings: [],
        failedSources: [{ source: "x", reason: "exploded" }],
      }).success,
    ).toBe(false);
  });
});

describe("sourceLabel", () => {
  it("names known sources for shoppers and falls back to the raw id", () => {
    expect(sourceLabel("google-shopping")).toBe("Google Shopping");
    expect(sourceLabel("some-new-source")).toBe("some-new-source");
  });
});

describe("searchListings", () => {
  it("POSTs the query to /api/search and returns the parsed body", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ listings: [listing], failedSources: [] }),
    );
    const result = await searchListings("headphones", { fetchImpl });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith(
      "/api/search",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ queries: ["headphones"] }),
      }),
    );
    expect(result).toEqual({
      ok: true,
      data: { listings: [listing], failedSources: [] },
    });
  });

  it("#16 US-1 AC3: sends the Search page's generated queries after q", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ listings: [listing], failedSources: [] }),
    );
    await searchListings("white headphones", {
      fetchImpl,
      extraQueries: ["sony headphones", "anc headphones"],
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      "/api/search",
      expect.objectContaining({
        body: JSON.stringify({
          queries: ["white headphones", "sony headphones", "anc headphones"],
        }),
      }),
    );
  });

  it("#16 / #22: searchQueriesFor is the exact array /api/search and wrong-match reports use", () => {
    expect(searchQueriesFor("a")).toEqual(["a"]);
    expect(searchQueriesFor("a", ["b", "c"])).toEqual(["a", "b", "c"]);
  });

  it("#21 AC2: asks the server to record history only when the caller opts in", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ listings: [listing], failedSources: [] }),
    );
    await searchListings("headphones", { fetchImpl, recordHistory: true });
    expect(fetchImpl).toHaveBeenCalledWith(
      "/api/search",
      expect.objectContaining({
        body: JSON.stringify({ queries: ["headphones"], recordHistory: true }),
      }),
    );
  });

  it("maps 429 to rate-limited", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ error: "Too many searches" }, 429),
    );
    expect(await searchListings("x", { fetchImpl })).toEqual({
      ok: false,
      error: "rate-limited",
    });
  });

  it.each([404, 400, 500, 503])(
    "maps HTTP %s to unavailable (never fake listings)",
    async (status) => {
      const fetchImpl = vi.fn(async () => jsonResponse({ error: "x" }, status));
      expect(await searchListings("x", { fetchImpl })).toEqual({
        ok: false,
        error: "unavailable",
      });
    },
  );

  it("maps a body that fails the schema to unavailable", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ items: [] }));
    expect(await searchListings("x", { fetchImpl })).toEqual({
      ok: false,
      error: "unavailable",
    });
  });

  it("maps invalid JSON and network errors to unavailable", async () => {
    const notJson = vi.fn(async () => new Response("<html>", { status: 200 }));
    expect(await searchListings("x", { fetchImpl: notJson })).toEqual({
      ok: false,
      error: "unavailable",
    });
    const offline = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await searchListings("x", { fetchImpl: offline })).toEqual({
      ok: false,
      error: "unavailable",
    });
  });

  it("rethrows when the caller aborted, so a stale search is ignored", async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn(async () => {
      controller.abort();
      throw new DOMException("Aborted", "AbortError");
    });
    await expect(
      searchListings("x", { fetchImpl, signal: controller.signal }),
    ).rejects.toThrow("Aborted");
  });
});
