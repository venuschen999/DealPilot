import { describe, expect, it } from "vitest";
import type { Listing } from "../sources/types";
import { WEIGHT_PRESETS } from "./presets";
import { rankListings } from "./rank";

// PRD NFR: re-ranking <= 100 ms after a slider change. This is a regression
// guard with a loose bound (CI machines vary); the measured numbers live in
// docs/evidence/17-results-page.md. PERF_REPORT=1 prints them.

function syntheticListings(n: number): Listing[] {
  let seed = 17;
  const rand = () =>
    (seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31;
  return Array.from({ length: n }, (_, i) => ({
    id: `l${i}`,
    source: "google-shopping",
    platform: "AMAZON",
    storeName: "Amazon.com",
    title: `Listing ${i}`,
    price: Math.round((20 + rand() * 480) * 100) / 100,
    url: `https://www.amazon.com/dp/l${i}`,
    // ~10% missing data, like real provider results.
    rating: rand() < 0.1 ? null : Math.round((3 + rand() * 2) * 10) / 10,
    reviewCount: rand() < 0.1 ? null : Math.floor(rand() * 50_000),
    shipping: null,
    returnDays: null,
    imageUrl: null,
    gtin: null,
    brand: null,
    model: null,
    matchType: "SIMILAR",
  }));
}

function medianMs(listings: Listing[], runs: number): number {
  const times: number[] = [];
  for (let r = 0; r < runs; r++) {
    const weights = WEIGHT_PRESETS[r % WEIGHT_PRESETS.length].weights;
    const start = performance.now();
    rankListings(listings, { weights, budget: 250 });
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  return times[Math.floor(times.length / 2)];
}

describe("rankListings performance", () => {
  it("US-4 AC1 / PRD NFR: re-ranks 1,000 listings well within 100 ms", () => {
    const report: Record<number, number> = {};
    for (const n of [50, 200, 1_000]) {
      const listings = syntheticListings(n);
      medianMs(listings, 5); // warm-up
      report[n] = medianMs(listings, 50);
    }
    if (process.env.PERF_REPORT) console.log("median ms by size", report);
    expect(report[1_000]).toBeLessThan(100);
  });
});
