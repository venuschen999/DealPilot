import { createHash } from "node:crypto";

const normalize = (q: string) => q.trim().replace(/\s+/g, " ").toLowerCase();

// Searches that differ only in query order, case, spacing or repeats are the
// same search (US-2 AC3). Source ids are part of the key so that enabling or
// disabling a source never serves a payload built from a different set.
export function queryHash(
  queries: readonly string[],
  sourceIds: readonly string[],
): string {
  const key = {
    queries: [...new Set(queries.map(normalize))].sort(),
    sources: [...new Set(sourceIds)].sort(),
  };
  // JSON encoding keeps item boundaries, so ["a b","c"] can't equal ["a","b c"].
  return createHash("sha256").update(JSON.stringify(key)).digest("hex");
}

// The search a wrong-match flag (#22) belongs to. Merge placeholder: replaced
// by the contract-tested version in the next commits.
export function searchHash(query: string): string {
  return createHash("sha256").update(normalize(query)).digest("hex");
}
