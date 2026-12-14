import { describe, expect, it } from "vitest";
import { makeListing } from "../search/listing-fixture";
import { cardTemplate } from "./templates";

const listing = makeListing({ price: 149, rating: 4.7, reviewCount: 850 });

describe("cardTemplate", () => {
  it("US-6 AC1: names the top two factors with the listing's own numbers", () => {
    expect(
      cardTemplate(listing, { top: ["price", "quality"], tradeOff: null }),
    ).toBe(
      "Scores highest on price ($149.00) and quality (rated 4.7) under your current weights.",
    );
  });

  it("US-6 AC1: adds the trade-off", () => {
    expect(
      cardTemplate(listing, {
        top: ["price", "quality"],
        tradeOff: "popularity",
      }),
    ).toBe(
      "Scores highest on price ($149.00) and quality (rated 4.7) under your current weights. Trade-off: weaker on popularity (850 reviews).",
    );
  });

  it("#18 AC1: formats review counts with separators and the singular", () => {
    const many = makeListing({ reviewCount: 12400 });
    const one = makeListing({ reviewCount: 1 });
    const facts = { top: ["popularity" as const], tradeOff: null };
    expect(cardTemplate(many, facts)).toBe(
      "Scores highest on popularity (12,400 reviews) under your current weights.",
    );
    expect(cardTemplate(one, facts)).toContain("popularity (1 review)");
  });

  it("#18 AC1: says plainly when a rating or review count is missing", () => {
    const limited = makeListing({ rating: null, reviewCount: null });
    expect(cardTemplate(limited, { top: ["price"], tradeOff: "quality" })).toBe(
      "Scores highest on price ($100.00) under your current weights. Trade-off: weaker on quality (no rating).",
    );
    expect(
      cardTemplate(limited, { top: ["price"], tradeOff: "popularity" }),
    ).toContain("weaker on popularity (no review count)");
  });

  it("#18 AC1: still explains a listing no factor adds to", () => {
    expect(cardTemplate(listing, { top: [], tradeOff: null })).toBe(
      "No factor adds to its score under your current weights.",
    );
  });

  it("US-6 AC1: mentions an exact match", () => {
    const exact = makeListing({ price: 149, matchType: "EXACT" });
    expect(cardTemplate(exact, { top: ["price"], tradeOff: null })).toBe(
      "Scores highest on price ($149.00) under your current weights. Exact match for your search.",
    );
  });
});
