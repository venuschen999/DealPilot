import { type RateLimiter, rateLimitKey } from "@/lib/search/rate-limit";
import {
  type SearchCacheStore,
  searchListings,
} from "@/lib/search/search-listings";
import type { ProductSource } from "@/lib/sources/types";
import { searchRequestSchema } from "./schema";

export type SearchDeps = {
  sources: readonly ProductSource[];
  cache: SearchCacheStore;
  limiter: RateLimiter;
  // From the server session only; never from the request (CLAUDE.md).
  getUserId: () => Promise<string | null>;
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

  const retryAfter = await checkRateLimit(request, deps);
  if (retryAfter !== null) {
    return error(
      429,
      `Too many searches. Try again in ${retryAfter} seconds.`,
      {
        "Retry-After": String(retryAfter),
      },
    );
  }

  const result = await searchListings({
    queries: parsed.data.queries,
    sources: deps.sources,
    cache: deps.cache,
    now: deps.now,
  });
  return Response.json(result);
}

// Returns seconds to wait, or null when the search may run. If the counter
// store is down the search is allowed (and logged): a broken limiter table
// should not take search down with it.
async function checkRateLimit(
  request: Request,
  deps: SearchDeps,
): Promise<number | null> {
  try {
    const key = rateLimitKey(await deps.getUserId(), request.headers);
    const decision = await deps.limiter.hit(key, deps.now());
    return decision.allowed ? null : decision.retryAfterSeconds;
  } catch (e) {
    console.warn("rate limit check failed", e instanceof Error ? e.message : e);
    return null;
  }
}
