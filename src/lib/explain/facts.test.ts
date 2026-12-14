import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { cardFacts } from "./facts";

const w = (price: number, quality: number, popularity: number) => ({
  price,
  quality,
  popularity,
});
const f = w; // factor scores share the shape

describe("cardFacts", () => {
  it("US-6 AC1: names the two factors with the largest weighted contribution", () => {
    // contributions: price 30·0.9=27, quality 45·0.8=36, popularity 25·0.2=5
    expect(cardFacts(f(0.9, 0.8, 0.2), w(30, 45, 25)).top).toEqual([
      "quality",
      "price",
    ]);
  });

  it("US-6 AC1: ranks by contribution, not by the raw score", () => {
    // popularity scores highest, but weight 5 makes it contribute least
    expect(cardFacts(f(0.5, 0.5, 1), w(60, 35, 5)).top).toEqual([
      "price",
      "quality",
    ]);
  });

  it("#18 AC1: breaks equal contributions in the order price, quality, popularity", () => {
    expect(cardFacts(f(1, 1, 1), w(1, 1, 1)).top).toEqual(["price", "quality"]);
    expect(cardFacts(f(0, 1, 1), w(1, 1, 1)).top).toEqual([
      "quality",
      "popularity",
    ]);
  });

  it("#18 AC1: never names a factor that contributes nothing", () => {
    expect(cardFacts(f(1, 0, 0), w(30, 45, 25)).top).toEqual(["price"]);
    expect(cardFacts(f(1, 1, 1), w(0, 100, 0)).top).toEqual(["quality"]);
    expect(cardFacts(f(0, 0, 0), w(30, 45, 25)).top).toEqual([]);
    expect(cardFacts(f(1, 1, 1), w(0, 0, 0)).top).toEqual([]);
  });

  it("US-6 AC1: flags the remaining factor as a trade-off when it scores below 0.5", () => {
    expect(cardFacts(f(0.9, 0.8, 0.2), w(30, 45, 25)).tradeOff).toBe(
      "popularity",
    );
    expect(cardFacts(f(0.9, 0.8, 0.49), w(30, 45, 25)).tradeOff).toBe(
      "popularity",
    );
  });

  it("US-6 AC1: has no trade-off when every remaining factor scores 0.5 or more", () => {
    expect(cardFacts(f(0.9, 0.8, 0.5), w(30, 45, 25)).tradeOff).toBeNull();
  });

  it("US-6 AC3: never calls a named strength a weakness", () => {
    // price contributes most (70·0.4=28) yet scores lowest; it stays a strength
    const facts = cardFacts(f(0.4, 1, 1), w(70, 20, 10));
    expect(facts.top).toEqual(["price", "quality"]);
    expect(facts.tradeOff).toBeNull();
  });

  it("#18 AC1: picks the lowest-scoring of several remaining factors", () => {
    // only price contributes; quality 0.3 and popularity 0.1 remain
    expect(cardFacts(f(1, 0.3, 0.1), w(100, 0, 0)).tradeOff).toBe("popularity");
  });

  it("US-6 AC3 (property): the trade-off is never one of the top factors", () => {
    const unit = fc.double({ min: 0, max: 1, noNaN: true });
    const weight = fc.integer({ min: 0, max: 100 });
    fc.assert(
      fc.property(
        unit,
        unit,
        unit,
        weight,
        weight,
        weight,
        (a, b, c, x, y, z) => {
          const facts = cardFacts(f(a, b, c), w(x, y, z));
          expect(facts.top.length).toBeLessThanOrEqual(2);
          if (facts.tradeOff) expect(facts.top).not.toContain(facts.tradeOff);
        },
      ),
    );
  });
});
