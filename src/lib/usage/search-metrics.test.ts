import { describe, expect, it } from "vitest";
import { searchMetrics, searchesPerDay, timeoutRate } from "./search-metrics";

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const window = {
  since: day("2026-12-12"),
  days: 3,
  previousSince: day("2026-12-09"),
  label: "Last 3 days",
  range: "7d" as const,
};
const stats = [
  { date: "2026-12-10", searches: 10, cacheHits: 2 },
  { date: "2026-12-12", searches: 4, cacheHits: 1 },
  { date: "2026-12-14", searches: 8, cacheHits: 5 },
];

describe("searchMetrics (#53)", () => {
  it("US-9: counts searches in the window and compares with the previous period", () => {
    expect(searchMetrics(stats, window)).toEqual({
      searches: 12,
      previous: 10,
      changePct: 20,
      cacheHits: 6,
      cacheHitRate: 50,
    });
  });

  it("US-9: no previous searches means no percentage; no searches means no rate", () => {
    expect(searchMetrics([], window)).toEqual({
      searches: 0,
      previous: 0,
      changePct: null,
      cacheHits: 0,
      cacheHitRate: null,
    });
  });

  it("rounds the change and the rate to whole percents", () => {
    const m = searchMetrics(
      [
        { date: "2026-12-10", searches: 3, cacheHits: 0 },
        { date: "2026-12-13", searches: 4, cacheHits: 1 },
      ],
      window,
    );
    expect(m.changePct).toBe(33);
    expect(m.cacheHitRate).toBe(25);
  });
});

describe("searchesPerDay (#53)", () => {
  it("US-9: one entry per day in the window, oldest first, missing days as 0", () => {
    expect(searchesPerDay(stats, window)).toEqual([
      { date: "2026-12-12", searches: 4 },
      { date: "2026-12-13", searches: 0 },
      { date: "2026-12-14", searches: 8 },
    ]);
  });
});

describe("timeoutRate (#53)", () => {
  it("US-9: timeouts per uncached search, as a percent with one decimal", () => {
    expect(timeoutRate(1, 120)).toBe(0.8);
    expect(timeoutRate(0, 50)).toBe(0);
  });

  it("is null when no search reached the provider", () => {
    expect(timeoutRate(0, 0)).toBeNull();
  });
});
