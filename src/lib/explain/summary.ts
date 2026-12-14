// Template compare summary (DESIGN §4.3: exactly three bullets). Pure. Picks
// winners from data already on the Compare table, never re-scoring anything.

import type { CompareColumn } from "../compare/select";
import { formatPrice, platformLabel } from "../format/listing-text";

export type SummaryBullet = {
  listingId: string | null; // null only when no listing qualifies
  name: string | null; // "{title} ({platform})"
  reason: string;
};

export type CompareSummary = {
  bestOverall: SummaryBullet;
  bestPrice: SummaryBullet;
  bestQuality: SummaryBullet;
};

export const SUMMARY_LABELS: Record<keyof CompareSummary, string> = {
  bestOverall: "Best overall",
  bestPrice: "Best price",
  bestQuality: "Best quality",
};

// Columns come top pick first, so "first wins" settles every tie by rank.
export function compareSummary(
  columns: readonly CompareColumn[],
): CompareSummary {
  return {
    bestOverall: bestOverall(columns),
    bestPrice: bestPrice(columns),
    bestQuality: bestQuality(columns),
  };
}

function bullet(column: CompareColumn, reason: string): SummaryBullet {
  const l = column.listing;
  return {
    listingId: l.id,
    name: `${l.title} (${platformLabel(l.platform, l.storeName)})`,
    reason,
  };
}

// The first column with the strictly largest key, so ties keep the earlier one.
function best(
  columns: readonly CompareColumn[],
  key: (c: CompareColumn) => number,
): CompareColumn | undefined {
  return columns.reduce<CompareColumn | undefined>(
    (winner, c) => (winner === undefined || key(c) > key(winner) ? c : winner),
    undefined,
  );
}

function bestOverall(columns: readonly CompareColumn[]): SummaryBullet {
  const ranked = columns.find((c) => c.rank !== null);
  if (ranked) {
    return bullet(
      ranked,
      `Highest deal score, ${ranked.listing.dealScore}, under your weights.`,
    );
  }
  const top = best(columns, (c) => c.listing.dealScore);
  if (!top) return { listingId: null, name: null, reason: "Nothing selected." };
  return bullet(
    top,
    `Highest deal score, ${top.listing.dealScore}, but over your budget.`,
  );
}

function bestPrice(columns: readonly CompareColumn[]): SummaryBullet {
  const cheapest = best(columns, (c) => -c.listing.price);
  if (!cheapest)
    return { listingId: null, name: null, reason: "Nothing selected." };
  return bullet(
    cheapest,
    `Lowest price at ${formatPrice(cheapest.listing.price)}.`,
  );
}

function bestQuality(columns: readonly CompareColumn[]): SummaryBullet {
  const rated = columns.filter((c) => c.listing.rating !== null);
  const top = best(rated, (c) => c.listing.rating ?? 0);
  if (!top || top.listing.rating === null) {
    return {
      listingId: null,
      name: null,
      reason: "No listing here has a rating yet.",
    };
  }
  const { rating, reviewCount } = top.listing;
  const reviews =
    reviewCount === null
      ? ""
      : ` from ${reviewCount.toLocaleString("en-US")} ${reviewCount === 1 ? "review" : "reviews"}`;
  return bullet(top, `Highest rating at ${rating.toFixed(1)}${reviews}.`);
}
