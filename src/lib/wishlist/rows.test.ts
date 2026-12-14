import { describe, expect, it } from "vitest";
import {
  currentPrice,
  parseSort,
  priceChange,
  savedLine,
  sortItems,
  type WishlistRow,
} from "./rows";

const row = (over: Partial<WishlistRow>): WishlistRow => ({
  id: "w1",
  platform: "AMAZON",
  storeName: "Amazon.com",
  url: "https://www.amazon.com/dp/1",
  title: "AuraSound Q45",
  imageUrl: null,
  matchType: "SIMILAR",
  priceAtSave: 100,
  priceNow: null,
  dealScoreAtSave: null,
  savedAt: new Date("2026-11-21T15:00:00Z"),
  ...over,
});

describe("priceChange", () => {
  it("US-7 AC2: says how much the price fell since it was saved", () => {
    expect(priceChange(row({ priceAtSave: 189.99, priceNow: 179.99 }))).toEqual(
      {
        kind: "down",
        text: "↓ $10.00 since saved",
      },
    );
  });

  it("US-7 AC2: says how much the price rose", () => {
    expect(priceChange(row({ priceAtSave: 219, priceNow: 229 }))).toEqual({
      kind: "up",
      text: "↑ $10.00 since saved",
    });
  });

  it("US-7 AC2: no change when equal, or when no later price has been seen", () => {
    expect(priceChange(row({ priceAtSave: 139.5, priceNow: 139.5 }))).toEqual({
      kind: "none",
      text: "No change",
    });
    expect(priceChange(row({ priceNow: null })).kind).toBe("none");
  });

  it("#20 AC2: ignores float noise below a cent", () => {
    expect(
      priceChange(row({ priceAtSave: 0.3, priceNow: 0.1 + 0.2 })).kind,
    ).toBe("none");
  });
});

describe("currentPrice", () => {
  it("US-7 AC2: is the latest seen price, else the price when saved", () => {
    expect(currentPrice(row({ priceAtSave: 100, priceNow: 90 }))).toBe(90);
    expect(currentPrice(row({ priceAtSave: 100, priceNow: null }))).toBe(100);
  });
});

describe("savedLine", () => {
  it("#20 AC2: shows the save date and the deal score seen at save time", () => {
    expect(savedLine(row({ dealScoreAtSave: 61 }))).toBe(
      "Saved Nov 21 · Deal score 61",
    );
    expect(savedLine(row({ dealScoreAtSave: null }))).toBe("Saved Nov 21");
  });
});

describe("sortItems", () => {
  const a = row({
    id: "a",
    savedAt: new Date("2026-11-20"),
    priceAtSave: 50,
    dealScoreAtSave: 40,
  });
  const b = row({
    id: "b",
    savedAt: new Date("2026-11-22"),
    priceAtSave: 80,
    priceNow: 30,
    dealScoreAtSave: 70,
  });
  const c = row({
    id: "c",
    savedAt: new Date("2026-11-21"),
    priceAtSave: 50,
    dealScoreAtSave: null,
  });
  const ids = (rows: WishlistRow[]) => rows.map((r) => r.id);

  it("DESIGN §4.5: Recently saved is newest first", () => {
    expect(ids(sortItems([a, b, c], "recent"))).toEqual(["b", "c", "a"]);
  });

  it("DESIGN §4.5: Price low to high uses the current price, newest first on ties", () => {
    expect(ids(sortItems([a, b, c], "price"))).toEqual(["b", "c", "a"]);
  });

  it("DESIGN §4.5: Deal score is highest first, with no score last", () => {
    expect(ids(sortItems([a, b, c], "score"))).toEqual(["b", "a", "c"]);
  });

  it("does not modify the input", () => {
    const input = [a, b, c];
    sortItems(input, "price");
    expect(ids(input)).toEqual(["a", "b", "c"]);
  });
});

describe("parseSort", () => {
  it("#20: reads the three sorts and treats anything else as Recently saved", () => {
    expect(parseSort("price")).toBe("price");
    expect(parseSort("score")).toBe("score");
    expect(parseSort("recent")).toBe("recent");
    expect(parseSort(["price", "score"])).toBe("price");
    expect(parseSort("drop table")).toBe("recent");
    expect(parseSort(undefined)).toBe("recent");
  });
});
