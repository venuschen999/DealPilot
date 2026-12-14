import type { Listing } from "@/lib/sources/types";

// Test helper: a valid Listing with overridable fields.
export function makeListing(overrides: Partial<Listing> = {}): Listing {
  const id = overrides.id ?? "listing-1";
  return {
    id,
    source: "fake",
    platform: "AMAZON",
    storeName: "Amazon.com",
    title: `Product ${id}`,
    price: 100,
    url: `https://example.com/${id}`,
    rating: 4.5,
    reviewCount: 2000,
    shipping: null,
    returnDays: null,
    imageUrl: null,
    gtin: null,
    brand: null,
    model: null,
    matchType: "SIMILAR",
    ...overrides,
  };
}
