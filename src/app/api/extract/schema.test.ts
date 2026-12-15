import { describe, expect, it } from "vitest";
import { extractFieldsSchema } from "./schema";

const parse = (input: Record<string, unknown>) =>
  extractFieldsSchema.safeParse(input);
const IMAGE = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

describe("extractFieldsSchema", () => {
  it("US-1 AC1: a product name alone is enough, and fields are trimmed", () => {
    const r = parse({ product: "  Over-ear headphones ", color: " Black " });
    expect(r.success && r.data).toMatchObject({
      product: "Over-ear headphones",
      color: "Black",
    });
  });

  it("US-1 AC1: an image alone is enough", () => {
    expect(parse({ image: IMAGE }).success).toBe(true);
  });

  it("US-1 AC1: needs a product name or an image", () => {
    expect(parse({}).success).toBe(false);
    expect(
      parse({ product: "   ", features: "noise cancelling" }).success,
    ).toBe(false);
  });

  it("US-1 AC1: blank optional fields mean 'any' and are dropped", () => {
    const r = parse({ product: "lamp", brand: "", size: "  ", budget: "" });
    expect(r.success && r.data).toEqual({ product: "lamp" });
  });

  it("US-1 AC1: budget is a positive dollar amount", () => {
    const ok = parse({ product: "lamp", budget: "199.99" });
    expect(ok.success && ok.data.budget).toBe(199.99);
    for (const budget of ["0", "-5", "abc", "100001", "Infinity"]) {
      expect(parse({ product: "lamp", budget }).success).toBe(false);
    }
  });

  it.each([
    ["product", 200],
    ["brand", 200],
    ["size", 200],
    ["color", 200],
    ["features", 1000],
  ])("#15 AC1: caps %s at %i characters", (field, max) => {
    const base = field === "product" ? {} : { product: "lamp" };
    expect(parse({ ...base, [field]: "x".repeat(max) }).success).toBe(true);
    expect(parse({ ...base, [field]: "x".repeat(max + 1) }).success).toBe(
      false,
    );
  });
});
