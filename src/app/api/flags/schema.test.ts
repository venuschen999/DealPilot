import { describe, expect, it } from "vitest";
import fixture from "../../../../tests/fixtures/search/headphones-results.json";
import { FLAG_REASONS, flagRequestSchema, NOTE_MAX_LENGTH } from "./schema";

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
