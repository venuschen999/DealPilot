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

describe("searchHash", () => {
  it("US-2 AC4: identical searches that differ only in case or spacing share one hash", () => {
    expect(searchHash(" Wireless  Headphones")).toBe(
      searchHash("wireless headphones"),
    );
  });

  it("US-2 AC4: different searches get different hashes", () => {
    expect(searchHash("wireless headphones")).not.toBe(
      searchHash("wired headphones"),
    );
  });
});
