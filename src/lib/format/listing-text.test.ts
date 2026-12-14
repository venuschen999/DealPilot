import { describe, expect, it } from "vitest";
import {
  formatPrice,
  formatReviews,
  platformLabel,
  ratingText,
  returnsText,
  shippingText,
} from "./listing-text";

describe("formatPrice", () => {
  it("US-2 AC1: shows dollars with 2 decimals and thousands separators", () => {
    expect(formatPrice(179.99)).toBe("$179.99");
    expect(formatPrice(128)).toBe("$128.00");
    expect(formatPrice(1139.5)).toBe("$1,139.50");
  });
});

describe("formatReviews", () => {
  it("US-2 AC1: shows the review count, singular for one", () => {
    expect(formatReviews(12840)).toBe("12,840 reviews");
    expect(formatReviews(1)).toBe("1 review");
    expect(formatReviews(0)).toBe("0 reviews");
  });

  it("does not invent a count when it is missing", () => {
    expect(formatReviews(null)).toBe("Review count not listed");
  });
});

describe("ratingText", () => {
  it("shows one decimal, or says the rating is missing", () => {
    expect(ratingText(4.6)).toBe("4.6");
    expect(ratingText(4)).toBe("4.0");
    expect(ratingText(null)).toBe("No rating");
  });
});

describe("platformLabel", () => {
  it.each([
    ["AMAZON", "Amazon.com", "Amazon"],
    ["EBAY", "eBay - techdeals", "eBay"],
    ["WALMART", "Walmart", "Walmart"],
    ["BEST_BUY", "Best Buy", "Best Buy"],
    ["TARGET", "Target", "Target"],
    ["OTHER", "Kestrel Audio", "Kestrel Audio"],
    ["OTHER", "  ", "Store"],
  ] as const)("%s / %j -> %j", (platform, store, expected) => {
    expect(platformLabel(platform, store)).toBe(expected);
  });
});

describe("shippingText and returnsText", () => {
  it("US-2 AC1: shows the provider's shipping text as given", () => {
    expect(shippingText("Free delivery")).toBe("Free delivery");
  });

  it("US-2 AC1: shows the return window in days", () => {
    expect(returnsText(30)).toBe("30-day returns");
    expect(returnsText(0)).toBe("No returns");
  });

  it("says when shipping or returns are not listed instead of guessing", () => {
    expect(shippingText(null)).toBe("Shipping not listed");
    expect(returnsText(null)).toBe("Returns not listed");
  });
});
