import { describe, expect, it } from "vitest";
import {
  fallbackExtraction,
  mergeAttributes,
  parseModelOutput,
  type ModelOutput,
} from "./extraction";

const model: ModelOutput = {
  category: "Over-ear headphones",
  brand: "Sony",
  color: "Matte black",
  size: null,
  connectivity: "Bluetooth",
  useCase: "Travel",
  features: ["Active noise cancelling", "30-hour battery"],
  queries: ["over-ear wireless ANC headphones black bluetooth"],
};

describe("parseModelOutput", () => {
  it("US-1 AC3: accepts a well-formed model result, trimming text", () => {
    const r = parseModelOutput({
      ...model,
      category: "  Over-ear headphones ",
    });
    expect(r).toEqual({ ...model, category: "Over-ear headphones" });
  });

  it("#15 AC2: treats blank attributes as unknown and drops blank features", () => {
    const r = parseModelOutput({
      ...model,
      brand: "  ",
      features: ["", " ANC "],
    });
    expect(r).toMatchObject({ brand: null, features: ["ANC"] });
  });

  it.each([
    ["not an object", "headphones"],
    ["no queries", { ...model, queries: [] }],
    ["only blank queries", { ...model, queries: ["  "] }],
    ["more than 3 queries", { ...model, queries: ["a", "b", "c", "d"] }],
    ["a query over 200 characters", { ...model, queries: ["x".repeat(201)] }],
    ["an attribute over 200 characters", { ...model, color: "x".repeat(201) }],
    ["more than 10 features", { ...model, features: Array(11).fill("f") }],
    ["a missing field", { queries: ["a"] }],
    ["a numeric attribute", { ...model, size: 42 }],
  ])("#15 AC2: rejects %s", (_name, value) => {
    expect(parseModelOutput(value)).toBeNull();
  });
});

describe("mergeAttributes", () => {
  it("US-1 AC3: returns the model's attributes and queries", () => {
    expect(mergeAttributes(model, { product: "headphones" })).toEqual({
      attributes: {
        category: "Over-ear headphones",
        brand: "Sony",
        color: "Matte black",
        connectivity: "Bluetooth",
        useCase: "Travel",
        features: ["Active noise cancelling", "30-hour battery"],
      },
      queries: ["over-ear wireless ANC headphones black bluetooth"],
      source: "model",
    });
  });

  it("US-1 AC3: what the shopper typed wins over what the model extracted", () => {
    const r = mergeAttributes(model, {
      product: "headphones",
      brand: "Bose",
      color: "White",
      size: "Large",
    });
    expect(r.attributes).toMatchObject({
      brand: "Bose",
      color: "White",
      size: "Large",
    });
  });

  it("#15 AC2: the budget only ever comes from the shopper", () => {
    expect(
      mergeAttributes(model, { product: "x" }).attributes,
    ).not.toHaveProperty("budget");
    expect(
      mergeAttributes(model, { product: "x", budget: 200 }).attributes.budget,
    ).toBe(200);
  });
});

describe("fallbackExtraction", () => {
  it("#15 AC2: uses the typed fields as entered and the product name as the query", () => {
    expect(
      fallbackExtraction({
        product: "Over-ear headphones",
        features: "noise cancelling,\n long battery life, ",
        brand: "Sony",
        color: "Black",
        budget: 200,
      }),
    ).toEqual({
      attributes: {
        brand: "Sony",
        color: "Black",
        budget: 200,
        features: ["noise cancelling", "long battery life"],
      },
      queries: ["Over-ear headphones"],
      source: "fallback",
    });
  });

  it("#15 AC2: has nothing to search for without a product name", () => {
    expect(fallbackExtraction({ image: new Uint8Array([1]) })).toBeNull();
  });
});
