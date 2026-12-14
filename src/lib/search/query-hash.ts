import { createHash } from "node:crypto";

const normalize = (q: string) => q.trim().replace(/\s+/g, " ").toLowerCase();

// Searches that differ only in query order, case, spacing or repeats are the
// same search (US-2 AC3).
const canonicalQueries = (queries: readonly string[]) =>
  [...new Set(queries.map(normalize))].sort();

const sha256 = (value: unknown) =>
  // JSON encoding keeps item boundaries, so ["a b","c"] can't equal ["a","b c"].
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

// Search cache key. Source ids are part of the key so that enabling or
// disabling a source never serves a payload built from a different set.
export function queryHash(
  queries: readonly string[],
  sourceIds: readonly string[],
): string {
  return sha256({
    queries: canonicalQueries(queries),
    sources: [...new Set(sourceIds)].sort(),
  });
}

// Id of "the search a listing appeared in": MatchFlag.queryHash (#22) and
// ListingOverride.queryHash (#24). Built from the same `queries` POST
// /api/search receives, without sources, so an admin decision keeps applying
// when a source is toggled.
export function searchHash(queries: readonly string[]): string {
  return sha256({ queries: canonicalQueries(queries) });
}
