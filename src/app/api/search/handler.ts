import {
  type RateLimiter,
  rateLimitKey,
  retryAfter,
} from "@/lib/search/rate-limit";
import {
  type SearchCacheStore,
  searchListings,
} from "@/lib/search/search-listings";
import { dropDisabled } from "@/lib/admin/sources";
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
  recordUsage: (source: string, calls: number, day: Date) => Promise<void>;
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
  // Applied when serving, not before caching, so a switch takes effect on
  // cached results at once and turning a platform back on restores it.
  const [enabled] = await Promise.all([
    enabledPlatforms(deps),
    found.cached ? undefined : recordUsage(deps, queries.length),
  ]);
  const result = enabled
    ? { ...found, listings: dropDisabled(found.listings, enabled) }
    : found;
  if (userId && parsed.data.recordHistory) {
    await recordHistory(deps, userId, parsed.data.queries[0]);
  }
  if (userId) await refreshPrices(deps, userId, result.listings);
  return Response.json(result);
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
async function recordUsage(deps: SearchDeps, queryCount: number) {
  const day = usageDay(deps.now());
  await Promise.all(
    deps.sources.map((source) =>
      deps
        .recordUsage(source.id, queryCount, day)
        .catch((e: unknown) => warn("usage write failed", e)),
    ),
  );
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
