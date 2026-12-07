// Property-based ranking invariants (PRD §Ranking, DESIGN §6) with fast-check.
// A failing run prints its seed and the shrunk counterexample, so it can be
// replayed with fc.assert(..., { seed }).

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Listing } from "../sources/types";
import { rankListings } from "./rank";
import { dealScore, type Weights } from "./score";

const cents = (max: number) => fc.integer({ min: 0, max }).map((c) => c / 100);
// 0 about half the time, so exact ties and zero edge cases come up often.
const zeroOr = (arb: fc.Arbitrary<number>) => fc.oneof(fc.constant(0), arb);

// Mostly realistic values, plus edge values that make score ties and the
// norm() boundaries (4.0/5.0 rating, 1,000/10,000 reviews) likely.
const priceArb = fc.oneof(fc.constantFrom(0, 49.99, 100, 250), cents(50_000));
const ratingArb = fc.option(
  fc.oneof(
    fc.integer({ min: 0, max: 50 }).map((r) => r / 10),
    fc.double({ min: 0, max: 5, noNaN: true }),
  ),
  { nil: null },
);
const reviewCountArb = fc.option(
  fc.oneof(
    fc.constantFrom(0, 1, 1_000, 10_000),
    fc.integer({ min: 0, max: 1_000_000 }),
  ),
  { nil: null },
);

type RankInputs = Pick<Listing, "price" | "rating" | "reviewCount">;
const inputsArb: fc.Arbitrary<RankInputs> = fc.record({
  price: priceArb,
  rating: ratingArb,
  reviewCount: reviewCountArb,
});

const toListing = (inputs: RankInputs, i: number): Listing => ({
  id: `l${i}`,
  source: "google-shopping",
  platform: "AMAZON",
  storeName: "Amazon.com",
  title: `Listing ${i}`,
  url: `https://www.amazon.com/dp/l${i}`,
  shipping: null,
  returnDays: null,
  imageUrl: null,
  gtin: null,
  brand: null,
  model: null,
  matchType: "SIMILAR",
  ...inputs,
});

const inputsListArb = fc.array(inputsArb, { maxLength: 12 });
const listingsArb = inputsListArb.map((all) => all.map(toListing));

// Slider range from DESIGN §4.2 (0–100). zeroOr makes all-zero (DESIGN §6)
// and single-factor weights come up in most runs; a uniform draw would hit
// all-zero about once in a million.
const weight = zeroOr(fc.integer({ min: 0, max: 100 }));
const weightsArb: fc.Arbitrary<Weights> = fc.record({
  price: weight,
  quality: weight,
  popularity: weight,
});

const unitArb = fc.double({ min: 0, max: 1, noNaN: true });

// A is at least as good as B on every raw input: price no higher, rating and
// review count no lower, with null counting as the lowest value.
const dominatingPairArb = fc
  .record({
    b: inputsArb,
    priceCut: zeroOr(cents(50_000)),
    ratingUp: zeroOr(cents(500)),
    reviewsUp: zeroOr(fc.integer({ min: 0, max: 1_000_000 })),
    ratingIfBNull: ratingArb,
    reviewsIfBNull: reviewCountArb,
  })
  .map(
    ({ b, priceCut, ratingUp, reviewsUp, ratingIfBNull, reviewsIfBNull }) => {
      const a: RankInputs = {
        price: Math.max(0, b.price - priceCut),
        rating:
          b.rating === null ? ratingIfBNull : Math.min(5, b.rating + ratingUp),
        reviewCount:
          b.reviewCount === null ? reviewsIfBNull : b.reviewCount + reviewsUp,
      };
      return { a, b };
    },
  );

// Budgets often equal a listing's price, so the "price > budget" boundary is
// exercised; otherwise any amount up to $500.
const listingsWithBudgetArb = listingsArb.chain((listings) =>
  fc.tuple(
    fc.constant(listings),
    listings.length === 0
      ? cents(50_000)
      : fc.oneof(
          fc.constantFrom(...listings.map((l) => l.price)),
          cents(50_000),
        ),
  ),
);

const isScore = (n: number) => Number.isInteger(n) && n >= 0 && n <= 100;

describe("ranking properties", () => {
  it("US-3 AC1: every deal score is an integer from 0 to 100", () => {
    fc.assert(
      fc.property(
        fc.record({ price: unitArb, quality: unitArb, popularity: unitArb }),
        weightsArb,
        (factors, weights) => isScore(dealScore(factors, weights)),
      ),
    );
    fc.assert(
      fc.property(listingsArb, weightsArb, (listings, weights) => {
        const { ranked, overBudget } = rankListings(listings, { weights });
        return [...ranked, ...overBudget].every((e) => isScore(e.dealScore));
      }),
    );
  });

  it("US-3 AC1: scaling all weights by the same factor leaves scores and order unchanged", () => {
    fc.assert(
      fc.property(
        listingsArb,
        weightsArb,
        fc.integer({ min: 1, max: 10 }),
        (listings, weights, k) => {
          const scaled = {
            price: k * weights.price,
            quality: k * weights.quality,
            popularity: k * weights.popularity,
          };
          const summary = (w: Weights) =>
            rankListings(listings, { weights: w }).ranked.map(
              (e) => `${e.id}:${e.dealScore}`,
            );
          expect(summary(scaled)).toEqual(summary(weights));
        },
      ),
    );
  });

  it("US-3 AC1: a listing that dominates another never ranks below it, except in a complete tie", () => {
    fc.assert(
      fc.property(
        inputsListArb,
        dominatingPairArb,
        fc.nat(),
        fc.boolean(),
        weightsArb,
        (others, { a, b }, at, aFirst, weights) => {
          const pair = aFirst ? [a, b] : [b, a];
          const inputs: RankInputs[] = [...others];
          inputs.splice(at % (inputs.length + 1), 0, ...pair);
          const listings = inputs.map(toListing);
          const aId = listings[inputs.indexOf(a)].id;
          const bId = listings[inputs.indexOf(b)].id;

          const { ranked } = rankListings(listings, { weights });
          const entry = (id: string) => ranked.find((e) => e.id === id);
          const ea = entry(aId);
          const eb = entry(bId);
          if (!ea || !eb) throw new Error("A and B must both be ranked");

          expect(ea.dealScore).toBeGreaterThanOrEqual(eb.dealScore);
          // Only a complete tie (score, price, reviews) may keep B ahead of A,
          // because ties keep input order.
          if (ea.rank > eb.rank) {
            const key = (e: typeof ea) => [
              e.dealScore,
              e.price,
              e.reviewCount ?? 0,
            ];
            expect(key(ea)).toEqual(key(eb));
          }
        },
      ),
    );
  });

  it("US-3 AC1: ranking is deterministic and leaves its input unchanged", () => {
    fc.assert(
      fc.property(
        listingsArb,
        weightsArb,
        fc.option(cents(50_000), { nil: undefined }),
        (listings, weights, budget) => {
          const before = structuredClone(listings);
          const first = rankListings(listings, { weights, budget });
          expect(rankListings(listings, { weights, budget })).toEqual(first);
          expect(listings).toEqual(before);
        },
      ),
    );
  });

  it("US-4 AC2: no over-budget listing is ranked, and the two lists split the input exactly", () => {
    fc.assert(
      fc.property(
        listingsWithBudgetArb,
        weightsArb,
        ([listings, budget], weights) => {
          const { ranked, overBudget } = rankListings(listings, {
            weights,
            budget,
          });
          expect(ranked.every((e) => e.price <= budget)).toBe(true);
          expect(overBudget.every((e) => e.price > budget)).toBe(true);
          const ids = (all: readonly { id: string }[]) =>
            all.map((e) => e.id).sort();
          expect(ids([...ranked, ...overBudget])).toEqual(ids(listings));
        },
      ),
    );
  });
});
