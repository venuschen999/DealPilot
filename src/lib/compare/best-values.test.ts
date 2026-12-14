import { describe, expect, it } from "vitest";
import { bestIndexes } from "./best-values";

describe("bestIndexes (US-5 AC2 / #19 AC2: best value per row)", () => {
  it("#19 AC2: higher is better marks the largest value", () => {
    expect(bestIndexes([4.6, 4.4, 4.8], "higher")).toEqual([2]);
  });

  it("#19 AC2: lower is better marks the smallest value", () => {
    expect(bestIndexes([179.99, 139.5, 229], "lower")).toEqual([1]);
  });

  it("#19 AC2 ties: every listing sharing the best value is marked", () => {
    expect(bestIndexes([30, 90, 90, 14], "higher")).toEqual([1, 2]);
  });

  it("#19 AC2 ties: no marker when all compared listings tie", () => {
    expect(bestIndexes([30, 30, 30], "higher")).toEqual([]);
  });

  it("#19 AC2 missing data never wins", () => {
    expect(bestIndexes([null, 59, 139.5], "lower")).toEqual([1]);
    expect(bestIndexes([null, 4.1, null], "higher")).toEqual([]);
  });

  it("#19 AC2: a row with fewer than 2 present values gets no marker", () => {
    expect(bestIndexes([null, null], "higher")).toEqual([]);
    expect(bestIndexes([12840], "higher")).toEqual([]);
  });

  it("#19 AC2: ties among present values with a missing one are all marked", () => {
    expect(bestIndexes([30, null, 30], "higher")).toEqual([]);
    expect(bestIndexes([30, null, 30, 14], "higher")).toEqual([0, 2]);
  });

  it("#19 AC2: zero is a real value (0 = no returns), not missing", () => {
    expect(bestIndexes([0, 30], "lower")).toEqual([0]);
  });
});
