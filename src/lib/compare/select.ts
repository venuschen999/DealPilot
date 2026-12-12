// Picks the selected listings out of a ranked result set for /compare. Every
// score, rank and badge comes from rankListings; nothing is recomputed here.
import { rankListings, type ScoredListing } from "../ranking/rank";
import type { Badge } from "../ranking/badges";
import type { Weights } from "../ranking/score";
import type { Listing } from "../sources/types";

export type CompareColumn = {
  listing: ScoredListing;
  rank: number | null; // null = over budget (not ranked)
  badge: Badge | null;
};

export function selectForCompare(
  listings: readonly Listing[],
  ids: readonly string[],
  options: { weights: Weights; budget?: number },
): { columns: CompareColumn[]; missing: number } {
  const { ranked, overBudget } = rankListings(listings, options);
  const wanted = new Set(ids);
  // In-budget listings in rank order (top pick first), then over-budget ones
  // in the order the shopper picked them.
  const columns: CompareColumn[] = [
    ...ranked
      .filter((l) => wanted.has(l.id))
      .map(({ rank, badge, ...listing }) => ({ listing, rank, badge })),
    ...ids.flatMap((id) => {
      const listing = overBudget.find((l) => l.id === id);
      return listing ? [{ listing, rank: null, badge: null }] : [];
    }),
  ];
  return { columns, missing: ids.length - columns.length };
}
