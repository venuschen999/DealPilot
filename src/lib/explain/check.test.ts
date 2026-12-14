import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { makeListing } from "../search/listing-fixture";
import { dealScore } from "../ranking/score";
import { checkBulletText, checkCardText, numbersIn } from "./check";
import { cardFacts } from "./facts";
import { cardTemplate } from "./templates";

const weights = { price: 30, quality: 45, popularity: 25 };
const listing = {
  ...makeListing({ price: 1249, rating: 4.7, reviewCount: 12400 }),
  dealScore: 82,
  rank: 1,
};
const facts = {
  top: ["quality" as const, "price" as const],
  tradeOff: "popularity" as const,
};
const good =
  "Its 4.7 rating and $1,249.00 price lead under your weights, though popularity is weaker.";

describe("numbersIn", () => {
  it("#18 AC3: reads plain, decimal, comma-grouped and currency numbers", () => {
    expect(
      numbersIn("$1,249.00, rated 4.7 from 12,400 reviews, #1, 45%"),
    ).toEqual([1249, 4.7, 12400, 1, 45]);
  });
});

describe("checkCardText", () => {
  it("#18 AC3: accepts text that only cites the listing's own numbers", () => {
    expect(checkCardText(good, listing, facts, weights)).toBe(true);
  });

  it("#18 AC3: accepts the deal score, rank and weight shares", () => {
    const text =
      "Ranked #1 with a deal score of 82: quality (45% of the score) and price lead; popularity is weaker.";
    expect(checkCardText(text, listing, facts, weights)).toBe(true);
  });

  it("#18 AC3: rejects a number that isn't in the listing data", () => {
    const wrong = good.replace("4.7", "4.9");
    expect(checkCardText(wrong, listing, facts, weights)).toBe(false);
    const price = good.replace("$1,249.00", "$1,199.00");
    expect(checkCardText(price, listing, facts, weights)).toBe(false);
  });

  it("US-6 AC1: rejects text that leaves out a top factor or the trade-off", () => {
    expect(
      checkCardText(
        "A 4.7 rating leads; popularity is weaker.",
        listing,
        facts,
        weights,
      ),
    ).toBe(false);
    expect(
      checkCardText(
        "Its 4.7 rating and $1,249.00 price lead.",
        listing,
        facts,
        weights,
      ),
    ).toBe(false);
  });

  it("US-6 AC3: rejects text that calls a top factor a weakness", () => {
    const text =
      "Quality leads under your weights. Trade-off: the price is weaker, and popularity too.";
    expect(checkCardText(text, listing, facts, weights)).toBe(false);
  });

  it("US-6 AC3: rejects an exact-match claim for a similar listing", () => {
    const text = `${good} Exact match for your search.`;
    expect(checkCardText(text, listing, facts, weights)).toBe(false);
    const exact = { ...listing, matchType: "EXACT" as const };
    expect(checkCardText(text, exact, facts, weights)).toBe(true);
  });

  it("#18 AC3: rejects empty or overlong text", () => {
    expect(checkCardText("", listing, facts, weights)).toBe(false);
    expect(
      checkCardText(`${good} ${"x".repeat(300)}`, listing, facts, weights),
    ).toBe(false);
  });

  it("#18 AC3: needs no trade-off mention when there is none", () => {
    const noTradeOff = { top: facts.top, tradeOff: null };
    expect(
      checkCardText(
        "Its 4.7 rating and $1,249.00 price lead.",
        listing,
        noTradeOff,
        weights,
      ),
    ).toBe(true);
  });
});

describe("checkBulletText", () => {
  it("US-6 AC2: accepts a reason that cites the named listing's numbers", () => {
    expect(
      checkBulletText("Lowest price here at $1,249.", listing, "bestPrice"),
    ).toBe(true);
    expect(
      checkBulletText(
        "Rated 4.7 across 12,400 reviews.",
        listing,
        "bestQuality",
      ),
    ).toBe(true);
    expect(checkBulletText("Top deal score, 82.", listing, "bestOverall")).toBe(
      true,
    );
  });

  it("#18 AC3: rejects a wrong number or the wrong topic", () => {
    expect(checkBulletText("Lowest price at $999.", listing, "bestPrice")).toBe(
      false,
    );
    expect(
      checkBulletText("Rated 4.7 by shoppers.", listing, "bestPrice"),
    ).toBe(false);
  });
});

describe("templates pass their own check", () => {
  it("US-6 AC3 (property): the template text always passes checkCardText", () => {
    const rating = fc.option(fc.double({ min: 0, max: 5, noNaN: true }));
    const reviews = fc.option(fc.integer({ min: 0, max: 2_000_000 }));
    const price = fc.integer({ min: 0, max: 1_000_000 }).map((c) => c / 100);
    const unit = fc.double({ min: 0, max: 1, noNaN: true });
    const weight = fc.integer({ min: 0, max: 100 });
    fc.assert(
      fc.property(
        fc.record({ price, rating, reviewCount: reviews }),
        fc.boolean(),
        fc.tuple(unit, unit, unit),
        fc.tuple(weight, weight, weight),
        (data, exact, [p, q, pop], [wp, wq, wpop]) => {
          const w = { price: wp, quality: wq, popularity: wpop };
          const facts = cardFacts({ price: p, quality: q, popularity: pop }, w);
          const l = {
            ...makeListing(data),
            matchType: exact ? ("EXACT" as const) : ("SIMILAR" as const),
            dealScore: dealScore({ price: p, quality: q, popularity: pop }, w),
            rank: 3,
          };
          expect(checkCardText(cardTemplate(l, facts), l, facts, w)).toBe(true);
        },
      ),
    );
  });
});

describe("check holes found in review (#18)", () => {
  const l = {
    ...makeListing({ price: 149, rating: 4.2, reviewCount: 850 }),
    dealScore: 62,
    rank: 3,
  };
  const f = {
    top: ["quality" as const, "price" as const],
    tradeOff: "popularity" as const,
  };

  it.each([
    "A perfect 5-star quality rating and a fair price of $149, though weaker on popularity.",
    "Top quality and a great price of $149, with 100 reviews it is weaker on popularity.",
    "Strong quality and price ($45), though weaker on popularity with 25 reviews.",
    "Strong quality and price, though weaker on popularity with a thousand reviews.",
  ])(
    "#18 AC3: rejects a scale number, weight share or number word used as a listing value: %s",
    (text) => {
      expect(checkCardText(text, l, f, weights)).toBe(false);
    },
  );

  it("#18 AC3: still allows scale phrases and weight shares written as percentages", () => {
    const text =
      "Rated 4.2 out of 5, quality (45%) and price lead, though popularity is weaker.";
    expect(checkCardText(text, l, f, weights)).toBe(true);
    expect(
      checkCardText(
        "Deal score 62/100: quality and price lead, though popularity is weaker.",
        l,
        f,
        weights,
      ),
    ).toBe(true);
  });

  it("US-6 AC3: rejects text that praises the trade-off factor", () => {
    const text =
      "Excellent quality, a great price and very popular with shoppers.";
    expect(checkCardText(text, l, f, weights)).toBe(false);
  });

  it("US-6 AC3: a Best quality reason can't claim a rating the listing doesn't have", () => {
    expect(
      checkBulletText(
        "Highest rating at 5.0 from 850 reviews.",
        l,
        "bestQuality",
      ),
    ).toBe(false);
  });

  it("US-6 AC3: Best overall for an over-budget listing must still say it's over budget", () => {
    const over = { ...l, rank: null };
    expect(
      checkBulletText(
        "Highest deal score, 62, and well within your budget.",
        over,
        "bestOverall",
      ),
    ).toBe(false);
    expect(
      checkBulletText(
        "Highest deal score, 62, though it's over your budget.",
        over,
        "bestOverall",
      ),
    ).toBe(true);
  });
});
