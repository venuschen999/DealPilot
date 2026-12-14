// Template "Why this rank" text (PRD AI fallback; DESIGN §6). Pure. Every
// number comes straight from the listing, so the template can never contradict
// the data shown on the card.

import { formatPrice } from "../format/listing-text";
import type { Listing } from "../sources/types";
import type { CardFacts, Factor } from "./facts";

export type ExplainListing = Pick<
  Listing,
  "price" | "rating" | "reviewCount" | "matchType"
>;

export function factorPhrase(listing: ExplainListing, factor: Factor): string {
  if (factor === "price") return `price (${formatPrice(listing.price)})`;
  if (factor === "quality") {
    return listing.rating === null
      ? "quality (no rating)"
      : `quality (rated ${listing.rating.toFixed(1)})`;
  }
  const n = listing.reviewCount;
  if (n === null) return "popularity (no review count)";
  return `popularity (${n.toLocaleString("en-US")} ${n === 1 ? "review" : "reviews"})`;
}

export function cardTemplate(
  listing: ExplainListing,
  facts: CardFacts,
): string {
  const strengths = facts.top.map((k) => factorPhrase(listing, k));
  const sentences = [
    strengths.length === 0
      ? "No factor adds to its score under your current weights."
      : `Scores highest on ${strengths.join(" and ")} under your current weights.`,
  ];
  if (facts.tradeOff) {
    sentences.push(
      `Trade-off: weaker on ${factorPhrase(listing, facts.tradeOff)}.`,
    );
  }
  if (listing.matchType === "EXACT") {
    sentences.push("Exact match for your search.");
  }
  return sentences.join(" ");
}
