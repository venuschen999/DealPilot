import { describe, expect, it } from "vitest";
import { parseBudget, parseResultsParams } from "./results-params";

describe("parseResultsParams", () => {
  it("reads q and budget from the search page URL", () => {
    expect(
      parseResultsParams({ q: "wireless headphones", budget: "200" }),
    ).toEqual({
      query: "wireless headphones",
      budget: 200,
    });
  });

  it("trims and collapses whitespace; blank q means no search", () => {
    expect(parseResultsParams({ q: "  over-ear   headphones " }).query).toBe(
      "over-ear headphones",
    );
    expect(parseResultsParams({ q: "   " }).query).toBeNull();
    expect(parseResultsParams({}).query).toBeNull();
  });

  it("uses the first value when a param repeats", () => {
    expect(parseResultsParams({ q: ["first", "second"] }).query).toBe("first");
  });

  it("caps q at 200 characters", () => {
    expect(parseResultsParams({ q: "x".repeat(500) }).query).toHaveLength(200);
  });
});

describe("parseBudget", () => {
  it.each([
    ["200", 200],
    ["179.99", 179.99],
    ["0", 0],
    ["49.999", 50],
  ])("US-4 AC2: %j is a budget of %s", (input, expected) => {
    expect(parseBudget(input)).toBe(expected);
  });

  it.each([
    undefined,
    "",
    " ",
    "-5",
    "abc",
    "NaN",
    "Infinity",
    "1e400",
    "0x10",
    "1e3",
    "0b11",
  ])("US-4 AC2: %j means no budget", (input) => {
    expect(parseBudget(input)).toBeUndefined();
  });
});
