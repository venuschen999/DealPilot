import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { queryHash, searchHash } from "./query-hash";

const SOURCES = ["google-shopping"];

describe("queryHash", () => {
  it("US-2 AC3: is a 64-character hex sha256", () => {
    expect(queryHash(["headphones"], SOURCES)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("US-2 AC3: identical searches get the same key regardless of order, case, spacing or repeats", () => {
    const base = queryHash(["Sony WH-1000XM5", "headphones"], SOURCES);
    expect(queryHash(["headphones", "sony wh-1000xm5"], SOURCES)).toBe(base);
    expect(queryHash(["  SONY   wh-1000xm5 ", "Headphones"], SOURCES)).toBe(
      base,
    );
    expect(
      queryHash(["headphones", "sony wh-1000xm5", "HEADPHONES"], SOURCES),
    ).toBe(base);
  });

  it("US-2 AC3: different queries get different keys", () => {
    expect(queryHash(["headphones"], SOURCES)).not.toBe(
      queryHash(["earbuds"], SOURCES),
    );
  });

  it("US-2 AC3: queries cannot collide by moving text across the separator", () => {
    expect(queryHash(["a b", "c"], SOURCES)).not.toBe(
      queryHash(["a", "b c"], SOURCES),
    );
  });

  it("US-2 AC3: a different set of sources gets a different key, in any order", () => {
    const one = queryHash(["headphones"], ["a"]);
    expect(queryHash(["headphones"], ["a", "b"])).not.toBe(one);
    expect(queryHash(["headphones"], ["b", "a"])).toBe(
      queryHash(["headphones"], ["a", "b"]),
    );
  });
});

// #24 contract: MatchFlag.queryHash and ListingOverride.queryHash name "the
// search the listing appeared in". /api/search can only rebuild that from its
// `queries`, and an override must keep applying when an admin toggles a
// source, so the id ignores sources while the cache key (above) includes them.
describe("searchHash (shared with #24 overrides)", () => {
  it("US-9 AC3: is a 64-character hex sha256 of the search's queries", () => {
    expect(searchHash(["headphones"])).toMatch(/^[0-9a-f]{64}$/);
    expect(searchHash(["headphones"])).not.toBe(queryHash(["headphones"], []));
  });

  it("US-9 AC3: two searches share an id exactly when the search cache treats them as the same search", () => {
    const query = fc.constantFrom(
      "headphones",
      "Headphones",
      "  HEADPHONES ",
      "sony wh-1000xm5",
      "Sony  WH-1000XM5",
      "a b",
      "a",
      "b c",
    );
    const queries = fc.array(query, { minLength: 1, maxLength: 3 });
    fc.assert(
      fc.property(queries, queries, (a, b) => {
        const sameSearch = searchHash(a) === searchHash(b);
        const sameCacheKey = queryHash(a, SOURCES) === queryHash(b, SOURCES);
        expect(sameSearch).toBe(sameCacheKey);
      }),
    );
  });

  it("US-9 AC3: pins the stored id, which #24 must reproduce from /api/search's queries", () => {
    // node -e 'console.log(require("crypto").createHash("sha256")
    //   .update(JSON.stringify({queries:["wireless headphones"]})).digest("hex"))'
    const id =
      "cb824d4a97e59b3245f646cf7a6992a99d49c1851caaf441794aa96cea3703b9";
    expect(searchHash(["wireless headphones"])).toBe(id);
    expect(searchHash(["  Wireless   HEADPHONES "])).toBe(id);
  });
});
