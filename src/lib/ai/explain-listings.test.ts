import { describe, expect, it, vi } from "vitest";
import overloaded from "../../../tests/fixtures/anthropic/error-overloaded.json";
import valid from "../../../tests/fixtures/anthropic/explain-valid.json";
import wrongNumber from "../../../tests/fixtures/anthropic/explain-wrong-number.json";
import notJson from "../../../tests/fixtures/anthropic/extract-not-json.json";
import refusal from "../../../tests/fixtures/anthropic/extract-refusal.json";
import { makeListing } from "../search/listing-fixture";
import { DEFAULT_WEIGHTS } from "../ranking/score";
import { EXPLAIN_SYSTEM } from "./explain-prompt";
import { explainListings } from "./explain-listings";
import { ok, replay, sentBody } from "./replay-fixture";

// Default weights 30/45/25. b ranks #1 (score 64: price + popularity, trade-off
// quality); a ranks #2 (score 32: quality, trade-off price).
const a = makeListing({
  id: "a",
  title: "Studio Cans A",
  platform: "AMAZON",
  price: 149,
  rating: 4.7,
  reviewCount: 850,
});
const b = makeListing({
  id: "b",
  title: "Budget Buds B",
  platform: "WALMART",
  price: 99,
  rating: 4.2,
  reviewCount: 12400,
});

const REQUEST = {
  listings: [a, b],
  weights: DEFAULT_WEIGHTS,
  explainIds: ["a", "b"],
  compareIds: ["a", "b"],
};

const TEMPLATE_B =
  "Scores highest on price ($99.00) and popularity (12,400 reviews) under your current weights. Trade-off: weaker on quality (rated 4.2).";
const TEMPLATE_A =
  "Scores highest on quality (rated 4.7) under your current weights. Trade-off: weaker on price ($149.00).";

const templates = {
  cards: [
    { id: "b", text: TEMPLATE_B, source: "template" },
    { id: "a", text: TEMPLATE_A, source: "template" },
  ],
  summary: {
    bestOverall: {
      listingId: "b",
      name: "Budget Buds B (Walmart)",
      reason: "Highest deal score, 64, under your weights.",
      source: "template",
    },
    bestPrice: {
      listingId: "b",
      name: "Budget Buds B (Walmart)",
      reason: "Lowest price at $99.00.",
      source: "template",
    },
    bestQuality: {
      listingId: "a",
      name: "Studio Cans A (Amazon)",
      reason: "Highest rating at 4.7 from 850 reviews.",
      source: "template",
    },
  },
  source: "fallback",
};

describe("explainListings", () => {
  it("US-6 AC1/AC2: uses the model's sentences when they pass the check, in rank order", async () => {
    const { client, fetch } = replay(ok(valid));
    const result = await explainListings(REQUEST, client);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(result.source).toBe("model");
    expect(result.cards).toEqual([
      {
        id: "b",
        text: "At $99.00 with 12,400 reviews, it leads on price and popularity under your weights; the 4.2 rating is its weaker side.",
        source: "model",
      },
      {
        id: "a",
        text: "A 4.7 rating makes quality its strength under your weights, though price is a trade-off.",
        source: "model",
      },
    ]);
    expect(result.summary?.bestOverall).toEqual({
      listingId: "b",
      name: "Budget Buds B (Walmart)",
      reason: "Top deal score here, 64.",
      source: "model",
    });
    expect(result.summary?.bestQuality.reason).toBe(
      "Highest rating, 4.7 from 850 reviews.",
    );
  });

  it("#18 AC3: a wrong number falls back to the template for that card or bullet only", async () => {
    const { client } = replay(ok(wrongNumber));
    const result = await explainListings(REQUEST, client);
    expect(result.cards[0]).toEqual({
      id: "b",
      text: TEMPLATE_B,
      source: "template",
    });
    expect(result.cards[1].source).toBe("model");
    expect(result.summary?.bestQuality).toEqual(templates.summary.bestQuality);
    expect(result.summary?.bestPrice.source).toBe("model");
  });

  it("#18 AC4: sends the fenced prompt to Claude Opus 5.5 with structured output", async () => {
    const { client, fetch } = replay(ok(valid));
    await explainListings(REQUEST, client);
    const body = sentBody(fetch);
    expect(body.model).toBe("claude-opus-5-5");
    expect(body.system).toBe(EXPLAIN_SYSTEM);
    const content = JSON.stringify(body.messages);
    expect(content).toContain("<listing_data>");
    expect(content).toContain("Studio Cans A");
    expect(body.output_config).toMatchObject({
      effort: "low",
      format: { type: "json_schema" },
    });
  });

  it("#18 AC3: output that isn't JSON gets one retry, then the templates", async () => {
    const { client, fetch } = replay(ok(notJson), ok(notJson));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await explainListings(REQUEST, client)).toEqual(templates);
    expect(fetch).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it("#18 AC3: a retry that succeeds uses the model's text", async () => {
    const { client, fetch } = replay(ok(notJson), ok(valid));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await explainListings(REQUEST, client)).source).toBe("model");
    expect(fetch).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it("#18 AC3: a refusal falls back to the templates", async () => {
    const { client } = replay(ok(refusal), ok(refusal));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await explainListings(REQUEST, client)).toEqual(templates);
    warn.mockRestore();
  });

  it("#18 AC3: an API error falls back at once, without a second call", async () => {
    const { client, fetch } = replay({ body: overloaded, status: 529 });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await explainListings(REQUEST, client)).toEqual(templates);
    expect(fetch).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("#18 AC3: without a client it answers from templates", async () => {
    expect(await explainListings(REQUEST, null)).toEqual(templates);
  });

  it("US-6 AC3: ranks on the server, so over-budget and unknown ids get no card", async () => {
    const result = await explainListings(
      {
        ...REQUEST,
        budget: 120,
        explainIds: ["a", "b", "zzz"],
        compareIds: undefined,
      },
      null,
    );
    // a is over budget, so it has no rank and no card
    expect(result.cards.map((c) => c.id)).toEqual(["b"]);
    expect(result.summary).toBeNull();
  });

  it("US-6 AC2: no summary for fewer than 2 compare columns", async () => {
    const result = await explainListings(
      { ...REQUEST, compareIds: ["a", "zzz"] },
      null,
    );
    expect(result.summary).toBeNull();
  });
});
