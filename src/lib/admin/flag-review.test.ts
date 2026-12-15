import { describe, expect, it } from "vitest";
import { makeListing } from "@/lib/search/listing-fixture";
import { compareAttributes, maskEmail, mismatchSummary } from "./flag-review";

const listing = makeListing({
  title: "AuraSound Q45 Wireless ANC Over-Ear Headphones, Silver",
  brand: "AuraSound",
});

describe("compareAttributes", () => {
  it("US-9 AC3: compares each searched attribute with the listing", () => {
    const rows = compareAttributes(
      {
        category: "over-ear  headphones",
        brand: "aurasound",
        color: "Black",
        features: ["ANC", "USB-C charging"],
      },
      listing,
    );
    expect(rows).toEqual([
      {
        label: "Category",
        searched: "over-ear  headphones",
        fromListing: "In listing title",
        result: "MATCH",
      },
      {
        label: "Brand",
        searched: "aurasound",
        fromListing: "AuraSound",
        result: "MATCH",
      },
      {
        label: "Color",
        searched: "Black",
        fromListing: "Not in listing title",
        result: "MISMATCH",
      },
      {
        label: "Feature",
        searched: "ANC",
        fromListing: "In listing title",
        result: "MATCH",
      },
      {
        label: "Feature",
        searched: "USB-C charging",
        fromListing: "Not in listing title",
        result: "MISMATCH",
      },
    ]);
  });

  it("US-9 AC3: a different brand field is a mismatch even if the title names it", () => {
    const rows = compareAttributes(
      { brand: "Brio" },
      makeListing({ title: "Brio-compatible case", brand: "Kestrel" }),
    );
    expect(rows).toEqual([
      {
        label: "Brand",
        searched: "Brio",
        fromListing: "Kestrel",
        result: "MISMATCH",
      },
    ]);
  });

  it("US-9 AC3: without a brand field, the brand is looked for in the title", () => {
    const rows = compareAttributes(
      { brand: "AuraSound" },
      makeListing({ title: "AuraSound Q45", brand: null }),
    );
    expect(rows[0]).toMatchObject({
      fromListing: "In listing title",
      result: "MATCH",
    });
  });

  it("US-9 AC3: leaves out attributes the shopper did not give", () => {
    expect(compareAttributes({ color: "", features: [] }, listing)).toEqual([]);
  });

  it("ignores attribute keys it does not know and non-text values", () => {
    expect(compareAttributes({ budget: 200, extra: "x" }, listing)).toEqual([]);
  });
});

describe("mismatchSummary", () => {
  it("US-9 AC3: names the attributes missing from the listing", () => {
    expect(
      mismatchSummary([
        {
          label: "Color",
          searched: "Black",
          fromListing: "",
          result: "MISMATCH",
        },
        { label: "Size", searched: "L", fromListing: "", result: "MISMATCH" },
        { label: "Brand", searched: "A", fromListing: "A", result: "MATCH" },
      ]),
    ).toBe("Color and Size from the search don't appear in the listing.");
  });

  it("US-9 AC3: says when everything matched", () => {
    expect(
      mismatchSummary([
        { label: "Brand", searched: "A", fromListing: "A", result: "MATCH" },
      ]),
    ).toBe("Every searched attribute appears in the listing.");
  });

  it("US-9 AC3: says when there was nothing to compare", () => {
    expect(mismatchSummary([])).toBe(
      "The search had no attributes to compare; judge from the title.",
    );
  });

  it("lists three or more with commas and names each label once", () => {
    const miss = (label: string) => ({
      label,
      searched: "x",
      fromListing: "",
      result: "MISMATCH" as const,
    });
    expect(
      mismatchSummary([
        miss("Color"),
        miss("Feature"),
        miss("Feature"),
        miss("Size"),
      ]),
    ).toBe(
      "Color, Feature and Size from the search don't appear in the listing.",
    );
  });
});

describe("maskEmail", () => {
  it("US-9 AC3: shows the first letter and the domain only", () => {
    expect(maskEmail("jane@gmail.com")).toBe("j•••@gmail.com");
  });

  it("hides a malformed address entirely", () => {
    expect(maskEmail("not-an-email")).toBe("•••");
  });
});

describe("mismatchSummary grammar", () => {
  it("US-9 AC3: uses the singular for one missing attribute", () => {
    expect(
      mismatchSummary([
        {
          label: "Color",
          searched: "Black",
          fromListing: "",
          result: "MISMATCH",
        },
      ]),
    ).toBe("Color from the search doesn't appear in the listing.");
  });
});
