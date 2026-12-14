import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES } from "@/lib/ai/image";
import { checkImageFile, validateSearch } from "./validate";

describe("validateSearch", () => {
  it("US-1 AC1: a product name alone is enough", () => {
    expect(
      validateSearch({ product: "headphones", hasImage: false, budget: "" }),
    ).toEqual({});
  });

  it("US-1 AC1: an image alone is enough", () => {
    expect(
      validateSearch({ product: "  ", hasImage: true, budget: "" }),
    ).toEqual({});
  });

  it("US-1 AC1: needs a product name or an image", () => {
    expect(
      validateSearch({ product: "  ", hasImage: false, budget: "" }),
    ).toEqual({
      product: "Enter a product name or upload a photo.",
    });
  });

  it("US-1 AC1: budget is optional but must be a positive dollar amount when given", () => {
    const base = { product: "lamp", hasImage: false };
    expect(validateSearch({ ...base, budget: "200" })).toEqual({});
    expect(validateSearch({ ...base, budget: " 49.99 " })).toEqual({});
    for (const budget of ["0", "-5", "abc", "1e3", "100001"]) {
      expect(validateSearch({ ...base, budget })).toEqual({
        budget: "Enter a budget in dollars, like 200.",
      });
    }
  });
});

describe("checkImageFile", () => {
  it.each(["image/jpeg", "image/png", "image/webp"])(
    "US-1 AC2: accepts %s",
    (type) => {
      expect(checkImageFile({ type, size: 1000 })).toBeNull();
    },
  );

  it.each(["image/gif", "image/heic", "application/pdf", ""])(
    "#16 AC2: rejects type %j with an inline message",
    (type) => {
      expect(checkImageFile({ type, size: 1000 })).toBe(
        "Use a JPG, PNG or WEBP image.",
      );
    },
  );

  it("#16 AC2: rejects images over 10 MB and accepts exactly 10 MB", () => {
    expect(
      checkImageFile({ type: "image/png", size: MAX_IMAGE_BYTES }),
    ).toBeNull();
    expect(
      checkImageFile({ type: "image/png", size: MAX_IMAGE_BYTES + 1 }),
    ).toBe("Images must be 10 MB or smaller.");
  });

  it("#16 AC2: rejects an empty file", () => {
    expect(checkImageFile({ type: "image/png", size: 0 })).toBe(
      "That image is empty. Choose another file.",
    );
  });
});
