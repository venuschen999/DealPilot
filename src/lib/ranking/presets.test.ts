import { describe, expect, it } from "vitest";
import { clampWeight, PRESETS, presetFor, weightShares } from "./presets";
import { DEFAULT_WEIGHTS } from "./score";

describe("PRESETS", () => {
  it("US-4 AC1: lists the PRD presets in order with their weights", () => {
    expect(PRESETS.map((p) => [p.label, p.weights])).toEqual([
      ["Default", { price: 30, quality: 45, popularity: 25 }],
      ["Balanced", { price: 35, quality: 35, popularity: 30 }],
      ["Lowest price", { price: 70, quality: 20, popularity: 10 }],
      ["Best quality", { price: 15, quality: 65, popularity: 20 }],
      ["Most popular", { price: 15, quality: 25, popularity: 60 }],
    ]);
  });

  it("US-4 AC1: the Default preset equals DEFAULT_WEIGHTS", () => {
    expect(PRESETS[0].weights).toEqual(DEFAULT_WEIGHTS);
  });

  it("gives every preset a unique id", () => {
    const ids = PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("presetFor", () => {
  it("DESIGN §6: returns the preset whose weights match exactly", () => {
    expect(presetFor({ price: 70, quality: 20, popularity: 10 })).toBe(
      "lowest-price",
    );
    expect(presetFor(DEFAULT_WEIGHTS)).toBe("default");
  });

  it("returns null when no preset matches exactly", () => {
    expect(presetFor({ price: 70, quality: 20, popularity: 15 })).toBeNull();
    // Same proportions as Balanced but scaled: still not "pressed".
    expect(presetFor({ price: 70, quality: 70, popularity: 60 })).toBeNull();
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
