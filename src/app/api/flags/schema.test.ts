import { describe, expect, it } from "vitest";
import fixture from "../../../../tests/fixtures/search/headphones-results.json";
import { searchRequestSchema } from "../search/schema";
import {
  FEATURE_MAX_LENGTH,
  FEATURES_MAX_ITEMS,
  FLAG_REASONS,
  flagRequestSchema,
  NOTE_MAX_LENGTH,
} from "./schema";

const listing = fixture.listings[0];
const valid = {
  listing,
  query: "wireless headphones",
  attributes: { budget: 200 },
  reason: "WRONG_COLOR_OR_SIZE",
};

const parse = (body: unknown) => flagRequestSchema.safeParse(body);

describe("flagRequestSchema", () => {
  it("US-2 AC4: accepts the four reasons Different product, Wrong color or size, Wrong price and Other", () => {
    expect(FLAG_REASONS).toEqual([
      "DIFFERENT_PRODUCT",
      "WRONG_COLOR_OR_SIZE",
      "WRONG_PRICE",
      "OTHER",
    ]);
    for (const reason of FLAG_REASONS) {
      expect(parse({ ...valid, reason }).success).toBe(true);
    }
  });

  it("US-2 AC4: rejects any other reason", () => {
    expect(parse({ ...valid, reason: "SPAM" }).success).toBe(false);
    expect(parse({ ...valid, reason: undefined }).success).toBe(false);
  });

  it("US-2 AC4: the note is optional, trimmed, and an empty note becomes null", () => {
    expect(parse(valid).data?.note).toBeNull();
    expect(parse({ ...valid, note: "   " }).data?.note).toBeNull();
    expect(
      parse({ ...valid, note: "  on-ear, not over-ear " }).data?.note,
    ).toBe("on-ear, not over-ear");
  });

  it(`US-2 AC4: rejects a note longer than ${NOTE_MAX_LENGTH} characters`, () => {
    expect(NOTE_MAX_LENGTH).toBe(500);
    expect(parse({ ...valid, note: "x".repeat(500) }).success).toBe(true);
    expect(parse({ ...valid, note: "x".repeat(501) }).success).toBe(false);
  });

  it("US-2 AC4: requires a valid listing snapshot with an https url", () => {
    expect(parse({ ...valid, listing: undefined }).success).toBe(false);
    expect(
      parse({ ...valid, listing: { ...listing, url: "javascript:alert(1)" } })
        .success,
    ).toBe(false);
  });

  it("US-2 AC4: requires the search text, collapsed and capped at 200 characters", () => {
    expect(parse({ ...valid, query: "   " }).success).toBe(false);
    expect(parse({ ...valid, query: "x".repeat(201) }).success).toBe(false);
    expect(
      parse({ ...valid, query: " wireless   headphones " }).data?.query,
    ).toBe("wireless headphones");
  });

  it("US-2 AC4: attributes default to {} and hold at most 20 short scalar values", () => {
    expect(parse({ ...valid, attributes: undefined }).data?.attributes).toEqual(
      {},
    );
    expect(
      parse({ ...valid, attributes: { color: { nested: 1 } } }).success,
    ).toBe(false);
    const many = Object.fromEntries(
      Array.from({ length: 21 }, (_, i) => [`k${i}`, i]),
    );
    expect(parse({ ...valid, attributes: many }).success).toBe(false);
  });

  it("A01: drops client-sent userId and queryHash instead of trusting them", () => {
    const data = parse({
      ...valid,
      userId: "someone-else",
      queryHash: "abc",
    }).data;
    expect(data).toBeDefined();
    expect(data).not.toHaveProperty("userId");
    expect(data).not.toHaveProperty("queryHash");
  });
});

// Agreed #16 contract: `query` stays the shopper's own text; `queries` is the
// exact array sent to POST /api/search, validated by that route's own rules.
describe("flagRequestSchema — queries (#16 contract)", () => {
  it("US-2 AC4: queries is optional so today's single-query reports stay valid", () => {
    const data = parse(valid).data;
    expect(data).toBeDefined();
    expect(data?.queries).toBeUndefined();
  });

  it("US-2 AC4: accepts the same queries POST /api/search accepts, normalized the same way", () => {
    const queries = ["  Sony WH-1000XM5 ", "wireless headphones"];
    expect(parse({ ...valid, queries }).data?.queries).toEqual(
      searchRequestSchema.parse({ queries }).queries,
    );
  });

  it("US-2 AC4: rejects queries /api/search would reject", () => {
    for (const queries of [
      [],
      ["a", "b", "c", "d"],
      [""],
      ["   "],
      ["x".repeat(201)],
      ["ok", 3],
      "wireless headphones",
    ]) {
      expect(parse({ ...valid, queries }).success).toBe(false);
    }
  });
});

describe("flagRequestSchema — attributes.features (#16 contract)", () => {
  it("US-2 AC4: { budget }-only attributes stay valid", () => {
    expect(parse(valid).data?.attributes).toEqual({ budget: 200 });
  });

  it("US-2 AC4: features is a list of trimmed strings with blanks dropped", () => {
    expect(
      parse({
        ...valid,
        attributes: { budget: 200, features: [" ANC ", "", "  ", "USB-C"] },
      }).data?.attributes,
    ).toEqual({ budget: 200, features: ["ANC", "USB-C"] });
  });

  it(`US-2 AC4: caps features at ${FEATURES_MAX_ITEMS} items of ${FEATURE_MAX_LENGTH} characters`, () => {
    expect(FEATURES_MAX_ITEMS).toBe(20);
    expect(FEATURE_MAX_LENGTH).toBe(200);
    const ok = Array.from({ length: 20 }, (_, i) => `f${i}`);
    expect(parse({ ...valid, attributes: { features: ok } }).success).toBe(
      true,
    );
    expect(
      parse({ ...valid, attributes: { features: [...ok, "f20"] } }).success,
    ).toBe(false);
    expect(
      parse({ ...valid, attributes: { features: ["x".repeat(200)] } }).success,
    ).toBe(true);
    expect(
      parse({ ...valid, attributes: { features: ["x".repeat(201)] } }).success,
    ).toBe(false);
  });

  it("US-2 AC4: rejects non-string features, a features string, and lists under other keys", () => {
    for (const attributes of [
      { features: [1, "ANC"] },
      { features: [true] },
      { features: "ANC, USB-C" },
      { color: ["black", "silver"] },
    ]) {
      expect(parse({ ...valid, attributes }).success).toBe(false);
    }
  });
});
