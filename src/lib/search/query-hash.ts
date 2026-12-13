import { createHash } from "node:crypto";

// Server-only. One key per search, so wrong-match flags (#22), the search
// cache (#14) and admin overrides (#24) agree on "the same search". #14 must
// hash with this helper rather than its own.
export function normalizeQuery(query: string): string {
  return query.replace(/\s+/g, " ").trim().toLowerCase();
}

export function queryHash(query: string): string {
  return createHash("sha256").update(normalizeQuery(query)).digest("hex");
}
