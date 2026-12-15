import { describe, expect, it } from "vitest";
import { makeListing } from "@/lib/search/listing-fixture";
import { dropDisabled, enabledPlatforms, sourceRows } from "./sources";

describe("enabledPlatforms", () => {
  it("US-9 AC2: a platform with no config row counts as enabled", () => {
    expect(enabledPlatforms([])).toEqual(
      new Set(["AMAZON", "EBAY", "WALMART", "BEST_BUY", "TARGET"]),
    );
  });

  it("US-9 AC2: leaves out platforms an admin turned off", () => {
    const enabled = enabledPlatforms([
      { platform: "TARGET", enabled: false },
      { platform: "EBAY", enabled: true },
    ]);
    expect(enabled).toEqual(new Set(["AMAZON", "EBAY", "WALMART", "BEST_BUY"]));
  });

  it("ignores rows for platforms without a switch", () => {
    const enabled = enabledPlatforms([{ platform: "OTHER", enabled: false }]);
    expect(enabled.size).toBe(5);
  });
});

describe("sourceRows", () => {
  it("US-9 AC2: lists the five platforms in order with their state", () => {
    expect(sourceRows([{ platform: "WALMART", enabled: false }])).toEqual([
      { platform: "AMAZON", enabled: true },
      { platform: "EBAY", enabled: true },
      { platform: "WALMART", enabled: false },
      { platform: "BEST_BUY", enabled: true },
      { platform: "TARGET", enabled: true },
    ]);
  });
});

describe("dropDisabled", () => {
  const listings = [
    makeListing({ id: "a", platform: "AMAZON" }),
    makeListing({ id: "t", platform: "TARGET" }),
    makeListing({ id: "o", platform: "OTHER" }),
  ];

  it("US-9 AC2: drops listings from disabled platforms", () => {
    const enabled = new Set(["AMAZON"] as const);
    expect(dropDisabled(listings, enabled).map((l) => l.id)).toEqual([
      "a",
      "o",
    ]);
  });

  it("keeps brand-run stores, which have no switch", () => {
    expect(dropDisabled(listings, new Set()).map((l) => l.id)).toEqual(["o"]);
  });
});
