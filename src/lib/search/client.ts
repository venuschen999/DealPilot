// Browser-side call to POST /api/search. Runs once per query; re-ranking never
// calls it (PRD US-4 AC1). Holds no keys: the route handler talks to providers.
import { type SearchResponse, searchResponseSchema } from "./response";

export type SearchError = "rate-limited" | "unavailable";
export type SearchResult =
  { ok: true; data: SearchResponse } | { ok: false; error: SearchError };

type Options = {
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  // #21: only a shopper's own new search (Results) goes into history.
  recordHistory?: boolean;
};

export async function searchListings(
  query: string,
  { signal, fetchImpl = fetch, recordHistory = false }: Options = {},
): Promise<SearchResult> {
  try {
    const res = await fetchImpl("/api/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        recordHistory
          ? { queries: searchQueriesFor(query), recordHistory: true }
          : { queries: searchQueriesFor(query) },
      ),
      signal,
    });
    if (res.status === 429) return { ok: false, error: "rate-limited" };
    if (!res.ok) return { ok: false, error: "unavailable" };
    const parsed = searchResponseSchema.safeParse(await res.json());
    return parsed.success
      ? { ok: true, data: parsed.data }
      : { ok: false, error: "unavailable" };
  } catch (err) {
    // A superseded search must not overwrite the current one's state.
    if (signal?.aborted) throw err;
    return { ok: false, error: "unavailable" };
  }
}

// The queries Results sends for its `q`. Wrong-match reports send the same
// array so their search id matches (#22); #16 replaces this with its
// generated queries.
export function searchQueriesFor(query: string): string[] {
  return [query];
}
