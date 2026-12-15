import { describe, expect, it } from "vitest";
import { estimateCostUsd, sourceLabel } from "./cost";

describe("estimateCostUsd", () => {
  it("US-9 AC2: prices google-shopping calls at the SerpApi plan rate", () => {
    expect(estimateCostUsd("google-shopping", 3)).toBeCloseTo(0.045, 6);
  });

  it("an unknown source costs nothing rather than a guess", () => {
    expect(estimateCostUsd("fake", 10)).toBe(0);
  });

  it("zero calls cost nothing", () => {
    expect(estimateCostUsd("google-shopping", 0)).toBe(0);
  });
});

describe("sourceLabel", () => {
  it("US-9 AC3: names the provider behind a source id", () => {
    expect(sourceLabel("google-shopping")).toBe("Google Shopping (SerpApi)");
  });

  it("falls back to the id for a source without a name", () => {
    expect(sourceLabel("fake")).toBe("fake");
  });
});
