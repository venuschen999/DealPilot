import { describe, expect, it } from "vitest";
import { formatUsageDate, usageDay, usageSince, usageTotals } from "./days";

const NOW = new Date("2026-12-14T23:30:00-05:00"); // 04:30 UTC on Dec 15

describe("usage days", () => {
  it("US-9 AC2: counts a call on its UTC day", () => {
    expect(usageDay(NOW).toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });

  it("US-9 AC2: the last 7 days include today and the 6 before it", () => {
    expect(usageSince(NOW, 7).toISOString()).toBe("2026-12-09T00:00:00.000Z");
  });

  it("US-9 AC3: totals calls and cost without rounding (display rounds)", () => {
    expect(
      usageTotals([
        {
          date: "2026-12-15",
          source: "a",
          calls: 3,
          estCostUsd: 0.045,
          timeouts: 0,
        },
        {
          date: "2026-12-14",
          source: "a",
          calls: 2,
          estCostUsd: 0.03,
          timeouts: 0,
        },
      ]),
    ).toEqual({ calls: 5, estCostUsd: 0.045 + 0.03 });
  });
});

describe("formatUsageDate", () => {
  it("US-9 AC3: shows a usage day as month and day, in UTC", () => {
    expect(formatUsageDate("2026-12-01")).toBe("Dec 1");
  });
});
