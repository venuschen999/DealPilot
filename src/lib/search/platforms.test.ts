import { describe, expect, it } from "vitest";
import { makeListing } from "./listing-fixture";
import {
  SELECTABLE_PLATFORMS,
  filterByPlatforms,
  parsePlatformsParam,
  platformsParam,
} from "./platforms";

describe("parsePlatformsParam (#43)", () => {
  it("#43: no parameter means every platform (no filter)", () => {
    expect(parsePlatformsParam(undefined)).toBeNull();
  });

  it("#43: reads a comma list of platforms in the canonical order", () => {
    expect(parsePlatformsParam("TARGET,AMAZON")).toEqual(["AMAZON", "TARGET"]);
  });

  it("#43: drops unknown names, OTHER and repeats (untrusted URL)", () => {
    expect(parsePlatformsParam("EBAY,ebay,OTHER,nope,EBAY")).toEqual(["EBAY"]);
  });

  it("#43: nothing valid, or all five, means every platform", () => {
    expect(parsePlatformsParam("")).toBeNull();
    expect(parsePlatformsParam("nope")).toBeNull();
    expect(parsePlatformsParam(SELECTABLE_PLATFORMS.join(","))).toBeNull();
  });

  it("#43: uses the first value when the parameter repeats", () => {
    expect(parsePlatformsParam(["WALMART", "EBAY"])).toEqual(["WALMART"]);
  });
});

describe("platformsParam (#43)", () => {
  it("#43: writes nothing for every platform, so the default URL stays short", () => {
    expect(platformsParam(null)).toBeNull();
    expect(platformsParam([...SELECTABLE_PLATFORMS])).toBeNull();
  });

  it("#43: writes a subset in the canonical order", () => {
    expect(platformsParam(["TARGET", "EBAY"])).toBe("EBAY,TARGET");
  });
});

describe("filterByPlatforms (#43)", () => {
  const listings = [
    makeListing({ id: "a", platform: "AMAZON" }),
    makeListing({ id: "t", platform: "TARGET" }),
    makeListing({ id: "o", platform: "OTHER", storeName: "Nova Audio" }),
  ];
  const ids = (selected: Parameters<typeof filterByPlatforms>[1]) =>
    filterByPlatforms(listings, selected).map((l) => l.id);

  it("#43: every platform keeps everything, brand-run stores included", () => {
    expect(ids(null)).toEqual(["a", "t", "o"]);
  });

  it("#43: a subset keeps only those platforms (brand-run stores drop out)", () => {
    expect(ids(["TARGET"])).toEqual(["t"]);
  });
});
