import {
  type RateLimiter,
  rateLimitKey,
  retryAfter,
} from "@/lib/search/rate-limit";
import {
  type SearchCacheStore,
  type SearchResult,
  searchListings,
} from "@/lib/search/search-listings";
import { type Override, applyOverrides } from "@/lib/admin/overrides";
import { dropDisabled } from "@/lib/admin/sources";
import { searchHash } from "@/lib/search/query-hash";
import { usageDay } from "@/lib/usage/days";
import type { Listing, Platform, ProductSource } from "@/lib/sources/types";
import { searchRequestSchema } from "./schema";

export type SearchDeps = {
  sources: readonly ProductSource[];
  cache: SearchCacheStore;
  limiter: RateLimiter;
  // From the server session only; never from the request (CLAUDE.md).
  getUserId: () => Promise<string | null>;
  // Adds or moves the query to the top of the user's last 10 (#21).
  recordSearch: (userId: string, query: string) => Promise<void>;
  // Updates the current price on this user's saved items with these URLs (#20).
  refreshSavedPrices: (
    userId: string,
    listings: readonly Pick<Listing, "url" | "price">[],
  ) => Promise<void>;
  // Platforms an admin left on (#23); a platform without a row is on.
  enabledPlatforms: () => Promise<ReadonlySet<Platform>>;
  // Adds provider calls to today's usage for this source (#23).
  // timeouts: 1 when this source timed out in this search (#53).
  recordUsage: (
    source: string,
    calls: number,
    day: Date,
    timeouts: number,
  ) => Promise<void>;
  // Counts the search, and whether the cache served it (#53).
  recordSearchStat: (cached: boolean, day: Date) => Promise<void>;
  // Admin decisions on flagged matches for these listing URLs (#24).
  readOverrides: (listingUrls: string[]) => Promise<Override[]>;
  now: () => Date;
};

const error = (status: number, message: string, headers?: HeadersInit) =>
  Response.json({ error: message }, { status, headers });

export async function handleSearch(
  request: Request,
  deps: SearchDeps,
): Promise<Response> {
  const body = await request.json().catch(() => undefined);
  if (body === undefined) return error(400, "Request body must be JSON");
  const parsed = searchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return error(400, "Provide 1 to 3 search queries of up to 200 characters");
  }
  if (deps.sources.length === 0) {
    return error(503, "Search is not available right now");
  }

  const userId = await sessionUser(deps);
  const wait = await retryAfter(
    deps.limiter,
    rateLimitKey(userId, request.headers),
    deps.now(),
  );
  if (wait !== null) {
    return error(429, `Too many searches. Try again in ${wait} seconds.`, {
      "Retry-After": String(wait),
    });
  }

  const { queries } = parsed.data;
  const found = await searchListings({
    queries,
    sources: deps.sources,
    cache: deps.cache,
    now: deps.now,
  });
  const [result] = await Promise.all([
    serve(deps, found, queries),
    found.cached ? undefined : recordUsage(deps, queries.length, found),
    recordSearchStat(deps, found.cached),
  ]);
  if (userId && parsed.data.recordHistory) {
    await recordHistory(deps, userId, parsed.data.queries[0]);
  }
  if (userId) await refreshPrices(deps, userId, result.listings);
  return Response.json(result);
}

// Platform switches (#23) and flag decisions (#24) are applied when serving,
// not before caching, so they take effect on cached results at once and
// undoing one restores the listing.
async function serve(
  deps: SearchDeps,
  found: SearchResult,
  queries: readonly string[],
): Promise<SearchResult> {
  const [enabled, overrides] = await Promise.all([
    enabledPlatforms(deps),
    listingOverrides(deps, found.listings),
  ]);
  const shown = enabled
    ? dropDisabled(found.listings, enabled)
    : found.listings;
  return {
    ...found,
    listings: applyOverrides(shown, overrides, searchHash(queries)),
  };
}

// A broken override table must not take search down: serve unfiltered.
async function listingOverrides(deps: SearchDeps, listings: Listing[]) {
  try {
    return await deps.readOverrides(listings.map((l) => l.url));
  } catch (e) {
    warn("listing override read failed", e);
    return [];
  }
}

// A broken switch table must not take search down: serve every platform.
async function enabledPlatforms(deps: SearchDeps) {
  try {
    return await deps.enabledPlatforms();
  } catch (e) {
    warn("source config read failed", e);
    return null;
  }
}

// Each (source, query) pair is one provider call, billed even when it failed
// or timed out. Usage is for the admin view only: a failed write is logged.
async function recordUsage(
  deps: SearchDeps,
  queryCount: number,
  found: SearchResult,
) {
  const day = usageDay(deps.now());
  const timedOut = new Set(
    found.failedSources
      .filter((f) => f.reason === "timeout")
      .map((f) => f.source),
  );
  await Promise.all(
    deps.sources.map((source) =>
      deps
        .recordUsage(
          source.id,
          queryCount,
          day,
          timedOut.has(source.id) ? 1 : 0,
        )
        .catch((e: unknown) => warn("usage write failed", e)),
    ),
  );
}

// Admin counters only (#53): a failed write is logged, never surfaced.
async function recordSearchStat(deps: SearchDeps, cached: boolean) {
  try {
    await deps.recordSearchStat(cached, usageDay(deps.now()));
  } catch (e) {
    warn("search stat write failed", e);
  }
}

function warn(message: string, e: unknown) {
  console.warn(message, e instanceof Error ? e.message : e);
}

// A broken session lookup must not take search down: fall back to the guest
// path (IP rate limit, no history), but say so in the logs.
async function sessionUser(deps: SearchDeps): Promise<string | null> {
  try {
    return await deps.getUserId();
  } catch (e) {
    console.warn("session lookup failed", e instanceof Error ? e.message : e);
    return null;
  }
}

// Fresh prices for the wishlist are a bonus: a failed write is logged and
// the shopper still gets their results.
async function refreshPrices(
  deps: SearchDeps,
  userId: string,
  listings: readonly Listing[],
) {
  try {
    await deps.refreshSavedPrices(userId, listings);
  } catch (e) {
    console.warn(
      "wishlist price refresh failed",
      e instanceof Error ? e.message : e,
    );
  }
}

// History is a convenience: a failed write is logged (without the query,
// which is personal data) and the shopper still gets their results.
async function recordHistory(deps: SearchDeps, userId: string, query: string) {
  try {
    await deps.recordSearch(userId, query.replace(/\s+/g, " "));
  } catch (e) {
    console.warn(
      "search history write failed",
      e instanceof Error ? e.message : e,
    );
  }
}
