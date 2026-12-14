import { describe, expect, it } from "vitest";
import type { CompareColumn } from "../compare/select";
import { makeListing } from "../search/listing-fixture";
import type { Listing } from "../sources/types";
import { compareSummary } from "./summary";

// Columns arrive the way selectForCompare returns them: ranked first, in rank
// order, then over-budget ones (rank null).
function col(
  overrides: Partial<Listing>,
  rank: number | null,
  dealScore: number,
): CompareColumn {
  return {
    listing: {
      ...makeListing(overrides),
      factors: { price: 0.5, quality: 0.5, popularity: 0.5 },
      dealScore,
      limitedData: false,
    },
    rank,
    badge: null,
  };
}

const sony = col(
  {
    id: "sony",
    title: "Sony WH-1000XM5",
    platform: "BEST_BUY",
    price: 279,
    rating: 4.7,
    reviewCount: 12400,
  },
  1,
  82,
);
const anker = col(
  {
    id: "anker",
    title: "Anker Q45",
    platform: "AMAZON",
    price: 99.5,
    rating: 4.4,
    reviewCount: 8000,
  },
  2,
  74,
);
const bose = col(
  {
    id: "bose",
    title: "Bose QC Ultra",
    platform: "TARGET",
    price: 349,
    rating: 4.8,
    reviewCount: 900,
  },
  null,
  70,
);

describe("compareSummary", () => {
  it("US-6 AC2: has Best overall, Best price and Best quality bullets", () => {
    expect(compareSummary([sony, anker, bose])).toEqual({
      bestOverall: {
        listingId: "sony",
        name: "Sony WH-1000XM5 (Best Buy)",
        reason: "Highest deal score, 82, under your weights.",
      },
      bestPrice: {
        listingId: "anker",
        name: "Anker Q45 (Amazon)",
        reason: "Lowest price at $99.50.",
      },
      bestQuality: {
        listingId: "bose",
        name: "Bose QC Ultra (Target)",
        reason: "Highest rating at 4.8 from 900 reviews.",
      },
    });
  });

  it("US-6 AC2: the same listing can win more than one bullet", () => {
    const summary = compareSummary([sony, bose]);
    expect(summary.bestOverall.listingId).toBe("sony");
    expect(summary.bestPrice.listingId).toBe("sony");
    expect(summary.bestQuality.listingId).toBe("bose");
  });

  it("#18 AC2: ties go to the better-ranked listing", () => {
    const twin = col({ id: "twin", price: 279, rating: 4.7 }, 2, 80);
    const summary = compareSummary([sony, twin]);
    expect(summary.bestPrice.listingId).toBe("sony");
    expect(summary.bestQuality.listingId).toBe("sony");
  });

  it("#18 AC2: when every listing is over budget, best overall is the highest deal score, marked over budget", () => {
    const a = col({ id: "a", title: "A" }, null, 60);
    const b = col({ id: "b", title: "B" }, null, 75);
    expect(compareSummary([a, b]).bestOverall).toEqual({
      listingId: "b",
      name: "B (Amazon)",
      reason: "Highest deal score, 75, but over your budget.",
    });
  });

  it("#18 AC2: says so when no listing has a rating", () => {
    const a = col({ id: "a", rating: null }, 1, 60);
    const b = col({ id: "b", rating: null }, 2, 50);
    expect(compareSummary([a, b]).bestQuality).toEqual({
      listingId: null,
      name: null,
      reason: "No listing here has a rating yet.",
    });
  });

  it("#18 AC2: leaves out the review count when it is missing", () => {
    const a = col({ id: "a", rating: 4.9, reviewCount: null }, 1, 60);
    expect(compareSummary([a, anker]).bestQuality.reason).toBe(
      "Highest rating at 4.9.",
    );
  });

  it("#18 AC2: names other stores by their store name", () => {
    const shop = col(
      {
        id: "s",
        title: "Shop item",
        platform: "OTHER",
        storeName: "Crutchfield",
      },
      1,
      90,
    );
    expect(compareSummary([shop, anker]).bestOverall.name).toBe(
      "Shop item (Crutchfield)",
    );
  });
});
