import { describe, expect, it } from "vitest";
import { initialSearch } from "./initial";

describe("initialSearch (#50)", () => {
  it("US-1 / #43: fills Product, Max budget, Brand, Size, Color and platforms from the URL", () => {
    expect(
      initialSearch({
        q: "  wireless   headphones ",
        budget: "199.5",
        a: JSON.stringify({
          brand: "Sony",
          size: "Large",
          color: "Black",
          features: ["ANC"],
        }),
        platforms: "AMAZON,TARGET",
      }),
    ).toEqual({
      fields: {
        product: "wireless headphones",
        features: "",
        budget: "199.5",
        brand: "Sony",
        size: "Large",
        color: "Black",
      },
      platforms: ["AMAZON", "TARGET"],
    });
  });

  it("starts empty with every platform when the URL has nothing", () => {
    expect(initialSearch({})).toEqual({
      fields: {
        product: "",
        features: "",
        budget: "",
        brand: "",
        size: "",
        color: "",
      },
      platforms: null,
    });
  });

  it("ignores values the Results page would reject", () => {
    const { fields, platforms } = initialSearch({
      budget: "0x10",
      platforms: "MOON",
      a: "{not json",
    });
    expect(fields.budget).toBe("");
    expect(fields.brand).toBe("");
    expect(platforms).toBeNull();
  });
});
