import { describe, expect, it } from "vitest";
import { DEFAULT_WEIGHTS } from "./score";
import { parseWeights, weightsSchema } from "./weights";

describe("weightsSchema (US-4 AC3)", () => {
  it("US-4 AC3: accepts integer weights from 0 to 100, all zero included", () => {
    for (const w of [
      DEFAULT_WEIGHTS,
      { price: 0, quality: 0, popularity: 0 },
      { price: 100, quality: 100, popularity: 100 },
      { price: 33, quality: 1, popularity: 99 },
    ]) {
      expect(weightsSchema.safeParse(w)).toEqual({ success: true, data: w });
    }
  });

  it("US-4 AC3: rejects out-of-range, fractional, non-numeric, missing and extra weights", () => {
    for (const w of [
      { price: -5, quality: 45, popularity: 25 },
      { price: 105, quality: 45, popularity: 25 },
      { price: 30.5, quality: 45, popularity: 25 },
      { price: "30", quality: 45, popularity: 25 },
      { price: Number.NaN, quality: 45, popularity: 25 },
      { price: 30, quality: 45 },
      { price: 30, quality: 45, popularity: 25, value: 10 },
      [30, 45, 25],
      null,
    ]) {
      expect(weightsSchema.safeParse(w).success).toBe(false);
    }
  });
});

describe("parseWeights (US-4 AC3)", () => {
  it("US-4 AC3: returns valid stored weights and null for anything else", () => {
    expect(parseWeights({ price: 70, quality: 20, popularity: 10 })).toEqual({
      price: 70,
      quality: 20,
      popularity: 10,
    });
    expect(parseWeights(null)).toBeNull();
    expect(parseWeights({ price: 70 })).toBeNull();
    expect(parseWeights("70-20-10")).toBeNull();
  });
});
