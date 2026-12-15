import { describe, expect, it } from "vitest";
import { parseRange, rangeWindow } from "./range";

const NOW = new Date("2026-12-14T15:30:00Z");
const day = (s: string) => new Date(`${s}T00:00:00Z`);

describe("parseRange (#53)", () => {
  it.each([
    ["7d", "7d"],
    ["30d", "30d"],
    ["month", "month"],
    [undefined, "7d"],
    ["365d", "7d"],
    [["30d", "7d"], "30d"],
  ] as const)("US-9: %s reads as %s", (raw, expected) => {
    expect(parseRange(raw)).toBe(expected);
  });
});

describe("rangeWindow (#53)", () => {
  it("US-9: last 7 days includes today, previous period is the 7 days before", () => {
    expect(rangeWindow(NOW, "7d")).toEqual({
      since: day("2026-12-08"),
      days: 7,
      previousSince: day("2026-12-01"),
      label: "Last 7 days",
      range: "7d",
    });
  });

  it("US-9: last 30 days", () => {
    expect(rangeWindow(NOW, "30d")).toEqual({
      since: day("2026-11-15"),
      days: 30,
      previousSince: day("2026-10-16"),
      label: "Last 30 days",
      range: "30d",
    });
  });

  it("US-9: this month runs from the 1st (UTC) to today", () => {
    expect(rangeWindow(NOW, "month")).toEqual({
      since: day("2026-12-01"),
      days: 14,
      previousSince: day("2026-11-17"),
      label: "This month",
      range: "month",
    });
  });
});
