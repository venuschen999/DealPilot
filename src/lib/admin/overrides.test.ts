import { describe, expect, it } from "vitest";
import { makeListing } from "@/lib/search/listing-fixture";
import { applyOverrides } from "./overrides";

const a = makeListing({
  id: "a",
  url: "https://example.com/a",
  matchType: "EXACT",
});
const b = makeListing({
  id: "b",
  url: "https://example.com/b",
  matchType: "EXACT",
});
const HASH = "search-1";

describe("applyOverrides", () => {
  it("US-9 AC3: block everywhere drops the listing from any search", () => {
    const out = applyOverrides(
      [a, b],
      [{ listingUrl: a.url, queryHash: null, action: "BLOCK_EVERYWHERE" }],
      HASH,
    );
    expect(out.map((l) => l.id)).toEqual(["b"]);
  });

  it("US-9 AC3: remove from search drops the listing from that search only", () => {
    const override = {
      listingUrl: a.url,
      queryHash: HASH,
      action: "REMOVE_FROM_SEARCH",
    } as const;
    expect(applyOverrides([a, b], [override], HASH).map((l) => l.id)).toEqual([
      "b",
    ]);
    expect(
      applyOverrides([a, b], [override], "other").map((l) => l.id),
    ).toEqual(["a", "b"]);
  });

  it("US-9 AC3: relabel marks the listing Similar for that search only", () => {
    const override = {
      listingUrl: a.url,
      queryHash: HASH,
      action: "RELABEL_SIMILAR",
    } as const;
    const [relabeled, untouched] = applyOverrides([a, b], [override], HASH);
    expect(relabeled.matchType).toBe("SIMILAR");
    expect(untouched.matchType).toBe("EXACT");
    expect(applyOverrides([a], [override], "other")[0].matchType).toBe("EXACT");
  });

  it("does not change the listings it was given", () => {
    applyOverrides(
      [a],
      [{ listingUrl: a.url, queryHash: HASH, action: "RELABEL_SIMILAR" }],
      HASH,
    );
    expect(a.matchType).toBe("EXACT");
  });

  it("a block wins over a relabel for the same listing", () => {
    const out = applyOverrides(
      [a],
      [
        { listingUrl: a.url, queryHash: HASH, action: "RELABEL_SIMILAR" },
        { listingUrl: a.url, queryHash: null, action: "BLOCK_EVERYWHERE" },
      ],
      HASH,
    );
    expect(out).toEqual([]);
  });
});
