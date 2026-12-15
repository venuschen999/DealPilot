// Admin decisions on flagged matches (#24, US-9 AC3), applied whenever
// results are served, cached or fresh. Pure.
import type { Listing } from "@/lib/sources/types";

export type OverrideAction =
  "RELABEL_SIMILAR" | "REMOVE_FROM_SEARCH" | "BLOCK_EVERYWHERE";

export type Override = {
  listingUrl: string;
  queryHash: string | null; // null = every search
  action: OverrideAction;
};

export function applyOverrides(
  listings: readonly Listing[],
  overrides: readonly Override[],
  searchHash: string,
): Listing[] {
  const applies = overrides.filter(
    (o) => o.queryHash === null || o.queryHash === searchHash,
  );
  const actions = (url: string) =>
    new Set(applies.filter((o) => o.listingUrl === url).map((o) => o.action));
  return listings.flatMap((listing) => {
    const set = actions(listing.url);
    if (set.has("BLOCK_EVERYWHERE") || set.has("REMOVE_FROM_SEARCH")) return [];
    return set.has("RELABEL_SIMILAR")
      ? [{ ...listing, matchType: "SIMILAR" as const }]
      : [listing];
  });
}
