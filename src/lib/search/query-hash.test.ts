import { describe, expect, it } from "vitest";
import { normalizeQuery, queryHash } from "./query-hash";

describe("normalizeQuery", () => {
  it("US-2 AC4: trims, collapses whitespace and lowercases the search text", () => {
    expect(normalizeQuery("  Wireless\t  HEADPHONES \n")).toBe(
      "wireless headphones",
    );
  });
});

describe("queryHash", () => {
  it("US-2 AC4: is a stable 64-character sha256 hex digest of the normalized query", () => {
    // printf 'wireless headphones' | shasum -a 256
    expect(queryHash("wireless headphones")).toBe(
      "61e42900082990e6be5afdb7257a28585a6df75dcaeca3cc14d43cfe52daa80d",
    );
  });

  it("US-2 AC4: identical searches that differ only in case or spacing share one hash", () => {
    expect(queryHash(" Wireless  Headphones")).toBe(
      queryHash("wireless headphones"),
    );
  });

  it("US-2 AC4: different searches get different hashes", () => {
    expect(queryHash("wireless headphones")).not.toBe(
      queryHash("wired headphones"),
    );
  });
});
