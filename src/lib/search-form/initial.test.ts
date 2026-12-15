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
        features: "ANC",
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
  it("#50 review: carries several accepted features back as one line", () => {
    const { fields } = initialSearch({
      a: JSON.stringify({ features: ["ANC", "Long battery"] }),
    });
    expect(fields.features).toBe("ANC, Long battery");
  });

  it("#50 review: leaves out a budget the Search form would reject", () => {
    expect(initialSearch({ budget: "0" }).fields.budget).toBe("");
    expect(initialSearch({ budget: "99999999999" }).fields.budget).toBe("");
  });

  it("#50 review: an oversized attributes value is ignored", () => {
    const a = JSON.stringify({ brand: "x".repeat(5000) });
    expect(initialSearch({ a }).fields.brand).toBe("");
  });

  it("#22: pre-fills Product with the shopper's typed text (t=) over the generated query (q)", () => {
    expect(
      initialSearch({ q: "anc over-ear headphones", t: "comfy headphones" })
        .fields.product,
    ).toBe("comfy headphones");
    expect(initialSearch({ q: "anc over-ear headphones" }).fields.product).toBe(
      "anc over-ear headphones",
    );
  });
});
