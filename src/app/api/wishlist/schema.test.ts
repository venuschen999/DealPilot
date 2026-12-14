import { describe, expect, it } from "vitest";
import fixture from "../../../../tests/fixtures/search/headphones-results.json";
import { itemIdSchema, saveRequestSchema } from "./schema";

const listing = fixture.listings[0];

describe("saveRequestSchema", () => {
  it("US-7 AC1: accepts a listing with the deal score the shopper saw", () => {
    const parsed = saveRequestSchema.parse({ listing, dealScore: 61 });
    expect(parsed.listing.url).toBe(listing.url);
    expect(parsed.dealScore).toBe(61);
  });

  it("#20: the deal score is optional", () => {
    expect(saveRequestSchema.parse({ listing }).dealScore).toBeUndefined();
  });

  it.each([
    ["no listing", {}],
    ["an http url", { listing: { ...listing, url: "http://example.com/x" } }],
    ["a negative price", { listing: { ...listing, price: -1 } }],
    ["a score over 100", { listing, dealScore: 101 }],
    ["a fractional score", { listing, dealScore: 61.5 }],
  ])("CLAUDE.md A03: rejects %s", (_name, body) => {
    expect(saveRequestSchema.safeParse(body).success).toBe(false);
  });

  it("CLAUDE.md: never takes a user id from the body", () => {
    const parsed = saveRequestSchema.parse({ listing, userId: "someone-else" });
    expect(parsed).not.toHaveProperty("userId");
  });
});

describe("itemIdSchema (DELETE /api/wishlist/:id)", () => {
  it("#20: accepts an id and rejects empty or oversized ones", () => {
    expect(itemIdSchema.safeParse("cmabc123").success).toBe(true);
    expect(itemIdSchema.safeParse("").success).toBe(false);
    expect(itemIdSchema.safeParse("x".repeat(65)).success).toBe(false);
  });
});
