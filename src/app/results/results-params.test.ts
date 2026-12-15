import { describe, expect, it } from "vitest";
import { DEFAULT_WEIGHTS } from "@/lib/ranking/score";
import {
  parseBudget,
  parseResultsParams,
  resolveInitialWeights,
} from "./results-params";

describe("parseResultsParams", () => {
  it("reads q and budget from the search page URL", () => {
    expect(
      parseResultsParams({ q: "wireless headphones", budget: "200" }),
    ).toEqual({
      query: "wireless headphones",
      budget: 200,
      weights: null,
      report: null,
      save: null,
      context: { extraQueries: [], attributes: null, platforms: null }, // a pre-#16 link
    });
  });

  it("trims and collapses whitespace; blank q means no search", () => {
    expect(parseResultsParams({ q: "  over-ear   headphones " }).query).toBe(
      "over-ear headphones",
    );
    expect(parseResultsParams({ q: "   " }).query).toBeNull();
    expect(parseResultsParams({}).query).toBeNull();
  });

  it("US-7 AC1: reads save=<listing id>, the pending save to finish after sign-in", () => {
    expect(parseResultsParams({ q: "x", save: "aura-q45-amazon" }).save).toBe(
      "aura-q45-amazon",
    );
    expect(parseResultsParams({ q: "x" }).save).toBeNull();
    expect(parseResultsParams({ q: "x", save: " " }).save).toBeNull();
    expect(
      parseResultsParams({ q: "x", save: "y".repeat(300) }).save,
    ).toBeNull();
  });

  it("US-8: reads report=<listing id>, the pending report to reopen after sign-in", () => {
    expect(
      parseResultsParams({ q: "x", report: "aura-q45-amazon" }).report,
    ).toBe("aura-q45-amazon");
    expect(parseResultsParams({ q: "x" }).report).toBeNull();
    expect(parseResultsParams({ q: "x", report: "  " }).report).toBeNull();
    expect(
      parseResultsParams({ q: "x", report: "y".repeat(300) }).report,
    ).toBeNull();
  });

  it("#16: reads the Search page's extra queries and attributes as the search context", () => {
    const parsed = parseResultsParams({
      q: "white headphones",
      qs: ["sony headphones"],
      a: JSON.stringify({ color: "White", features: [] }),
    });
    expect(parsed.context).toEqual({
      extraQueries: ["sony headphones"],
      attributes: { color: "White", features: [] },
      platforms: null,
    });
    expect(parseResultsParams({ q: "lamp" }).context).toEqual({
      extraQueries: [],
      attributes: null,
      platforms: null,
    });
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

describe("resolveInitialWeights (#21)", () => {
  const SAVED = { price: 15, quality: 65, popularity: 20 };
  const URL_W = { price: 70, quality: 20, popularity: 10 };

  it("US-4 AC3: saved weights load as the defaults on the next visit", () => {
    expect(resolveInitialWeights({ url: null, saved: SAVED })).toEqual(SAVED);
  });

  it("US-4 AC3: falls back to 30/45/25 without saved weights", () => {
    expect(resolveInitialWeights({ url: null, saved: null })).toEqual(
      DEFAULT_WEIGHTS,
    );
  });

  it("US-4 AC3: weights carried in the URL (Back to results from Compare) win over saved ones", () => {
    expect(resolveInitialWeights({ url: URL_W, saved: SAVED })).toEqual(URL_W);
    expect(resolveInitialWeights({ url: URL_W, saved: null })).toEqual(URL_W);
  });

  it("#21: parseResultsParams reads valid w= weights and ignores invalid ones", () => {
    expect(parseResultsParams({ q: "x", w: "70-20-10" }).weights).toEqual(
      URL_W,
    );
    expect(parseResultsParams({ q: "x", w: "999-0-0" }).weights).toBeNull();
    expect(parseResultsParams({ q: "x" }).weights).toBeNull();
  });
});
