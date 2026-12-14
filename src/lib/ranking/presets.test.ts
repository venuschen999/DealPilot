import { describe, expect, it } from "vitest";
import fixture from "../../../tests/fixtures/google-shopping/headphones.json";
import { normalizeShoppingResults } from "../sources/google-shopping/normalize";
import {
  activePresetId,
  clampWeight,
  WEIGHT_PRESETS,
  weightShares,
} from "./presets";
import { rankListings } from "./rank";
import { DEFAULT_WEIGHTS } from "./score";

describe("weight presets", () => {
  it("US-4 AC1: offers Balanced 35/35/30, Lowest price 70/20/10, Best quality 15/65/20, Most popular 15/25/60, in that order", () => {
    expect(WEIGHT_PRESETS).toEqual([
      {
        id: "balanced",
        label: "Balanced",
        weights: { price: 35, quality: 35, popularity: 30 },
      },
      {
        id: "lowest-price",
        label: "Lowest price",
        weights: { price: 70, quality: 20, popularity: 10 },
      },
      {
        id: "best-quality",
        label: "Best quality",
        weights: { price: 15, quality: 65, popularity: 20 },
      },
      {
        id: "most-popular",
        label: "Most popular",
        weights: { price: 15, quality: 25, popularity: 60 },
      },
    ]);
  });

  it("US-4 AC1: default weights are 30/45/25 and match no preset", () => {
    expect(DEFAULT_WEIGHTS).toEqual({ price: 30, quality: 45, popularity: 25 });
    expect(activePresetId(DEFAULT_WEIGHTS)).toBeNull();
  });

  it("US-4 AC1: activePresetId returns the preset whose weights match exactly", () => {
    for (const preset of WEIGHT_PRESETS) {
      expect(activePresetId({ ...preset.weights })).toBe(preset.id);
    }
  });

  it("US-4 AC1: activePresetId returns null when any weight differs", () => {
    expect(
      activePresetId({ price: 70, quality: 20, popularity: 15 }),
    ).toBeNull();
    expect(activePresetId({ price: 0, quality: 0, popularity: 0 })).toBeNull();
  });

  it("US-4 AC1: activePresetId returns null when exactly one weight differs from a preset", () => {
    // DESIGN §6: pressed only when every weight matches, so matching two of
    // three (in any position) is not enough.
    for (const { weights } of WEIGHT_PRESETS) {
      for (const factor of ["price", "quality", "popularity"] as const) {
        const nudged = { ...weights, [factor]: weights[factor] + 1 };
        expect(activePresetId(nudged)).toBeNull();
      }
    }
  });

  it("US-4 AC1: each preset re-ranks the recorded fixture locally", () => {
    const listings = normalizeShoppingResults(fixture);
    const orders = WEIGHT_PRESETS.map(({ weights }) =>
      rankListings(listings, { weights }).ranked.map((e) => e.id),
    );
    for (const order of orders) expect(order).toHaveLength(listings.length);
    // Presets exist to change the order; identical orders would make them inert.
    expect(new Set(orders.map((o) => o.join())).size).toBeGreaterThan(1);
  });
});

describe("clampWeight", () => {
  it.each([
    [0, 0],
    [45, 45],
    [100, 100],
    [-5, 0],
    [130, 100],
    [42, 40],
    [43, 45],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
  ])("DESIGN §4.2: maps %s to %s (0–100, step 5)", (input, expected) => {
    expect(clampWeight(input)).toBe(expected);
  });
});

describe("weightShares", () => {
  it("DESIGN §4.2: shows each weight as a rounded % of the score", () => {
    expect(weightShares(DEFAULT_WEIGHTS)).toEqual({
      price: 30,
      quality: 45,
      popularity: 25,
    });
    expect(weightShares({ price: 50, quality: 50, popularity: 0 })).toEqual({
      price: 50,
      quality: 50,
      popularity: 0,
    });
    expect(weightShares({ price: 10, quality: 10, popularity: 10 })).toEqual({
      price: 33,
      quality: 33,
      popularity: 33,
    });
  });

  it("DESIGN §6: all-zero weights give 0% each instead of dividing by zero", () => {
    expect(weightShares({ price: 0, quality: 0, popularity: 0 })).toEqual({
      price: 0,
      quality: 0,
      popularity: 0,
    });
  });
});
