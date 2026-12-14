import {
  type Listing,
  type ProductSource,
  listingSchema,
} from "@/lib/sources/types";
import { queryHash } from "./query-hash";
import { type FailedSource, runSources } from "./run-sources";

// PRD, Data sources: responses are cached 30 minutes.
export const CACHE_TTL_MS = 30 * 60 * 1000;

export type CachedEntry = { payload: unknown; expiresAt: Date };

export interface SearchCacheStore {
  get(hash: string): Promise<CachedEntry | null>;
  set(hash: string, payload: Listing[], expiresAt: Date): Promise<void>;
}

export type SearchResult = {
  listings: Listing[];
  failedSources: FailedSource[];
  cached: boolean;
};

type Options = {
  queries: readonly string[];
  sources: readonly ProductSource[];
  cache: SearchCacheStore;
  now?: () => Date;
};

export async function searchListings({
  queries,
  sources,
  cache,
  now = () => new Date(),
}: Options): Promise<SearchResult> {
  const hash = queryHash(
    queries,
    sources.map((s) => s.id),
  );
  const hit = await readCache(cache, hash, now());
  if (hit) return { listings: hit, failedSources: [], cached: true };

  const { listings, failedSources } = await runSources(sources, queries);
  // Caching a partial result would hide a source that was only briefly down
  // for the whole 30 minutes.
  if (failedSources.length === 0) {
    const expiresAt = new Date(now().getTime() + CACHE_TTL_MS);
    await cache.set(hash, listings, expiresAt).catch(warn("write"));
  }
  return { listings, failedSources, cached: false };
}

// The cache only saves cost and time: if it is unreachable or holds a payload
// from an older Listing shape, the search goes to the sources instead.
async function readCache(
  cache: SearchCacheStore,
  hash: string,
  now: Date,
): Promise<Listing[] | null> {
  const entry = await cache.get(hash).catch(warn("read"));
  if (!entry || entry.expiresAt <= now) return null;
  const parsed = listingSchema.array().safeParse(entry.payload);
  return parsed.success ? parsed.data : null;
}

function warn(op: "read" | "write") {
  return (error: unknown) => {
    console.warn(
      `search cache ${op} failed`,
      error instanceof Error ? error.message : error,
    );
    return null;
  };
}
