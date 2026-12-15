import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_WEIGHTS } from "../ranking/score";
import {
  MAX_COMPARE,
  compareHref,
  formatWeightsParam,
  parseCompareIds,
  parseWeightsParam,
  resultsHref,
  serializeCompareIds,
  weightsFromParam,
} from "./compare-params";

describe("parseCompareIds (US-5 AC1/AC2: selection lives in the URL)", () => {
  it("#19 AC3: no ids param, or an empty one, gives no ids", () => {
    for (const raw of [undefined, "", " , ,"]) {
      expect(parseCompareIds(raw)).toEqual({
        ids: [],
        missing: 0,
        duplicates: 0,
        invalid: 0,
        overLimit: 0,
      });
    }
  });

  it("US-5 AC2: splits on commas and keeps URL order", () => {
    expect(parseCompareIds("b, a ,c").ids).toEqual(["b", "a", "c"]);
  });

  it("#19 AC1: keeps the first occurrence of a duplicate and counts it", () => {
    expect(parseCompareIds("a,b,a,a")).toMatchObject({
      ids: ["a", "b"],
      duplicates: 2,
    });
  });

  it("#19 AC1: keeps only the first 4 unique ids and counts the rest", () => {
    expect(MAX_COMPARE).toBe(4);
    expect(parseCompareIds("a,b,a,c,d,e,f")).toEqual({
      ids: ["a", "b", "c", "d"],
      missing: 0,
      duplicates: 1,
      invalid: 0,
      overLimit: 2,
    });
  });

  it("#19 AC1 (review finding 4): unknown ids are counted as missing and do not use one of the 4 slots", () => {
    const known = (id: string) => !id.startsWith("gone");
    expect(parseCompareIds("gone1,a,gone2,b,a,c,d,e", known)).toEqual({
      ids: ["a", "b", "c", "d"],
      missing: 2,
      duplicates: 1,
      invalid: 0,
      overLimit: 1,
    });
  });

  it("#19: drops over-long and control-character ids as invalid", () => {
    const long = "x".repeat(513);
    expect(parseCompareIds(`a,${long},b\u0000c,d`)).toMatchObject({
      ids: ["a", "d"],
      invalid: 2,
    });
  });

  it("#19: uses the first value when the param is repeated", () => {
    expect(parseCompareIds(["a,b", "c"]).ids).toEqual(["a", "b"]);
  });

  it("#19: ids containing commas or percent signs round-trip", () => {
    const ids = ["google-shopping:https://x.test/a,b?c=1%", "plain"];
    expect(parseCompareIds(serializeCompareIds(ids)).ids).toEqual(ids);
  });

  it("#19 property: serialize then parse returns the unique valid ids (≤ 4)", () => {
    const id = fc
      .string({ minLength: 1, maxLength: 40 })
      .filter(
        (s) => s.trim() === s && s !== "" && !/[\u0000-\u001f\u007f]/.test(s),
      );
    fc.assert(
      fc.property(fc.array(id, { maxLength: 8 }), (ids) => {
        const unique = [...new Set(ids)].slice(0, MAX_COMPARE);
        expect(parseCompareIds(serializeCompareIds(ids)).ids).toEqual(unique);
      }),
    );
  });
});

describe("weights param", () => {
  it("#19: formats and parses price-quality-popularity", () => {
    const w = { price: 70, quality: 20, popularity: 10 };
    expect(formatWeightsParam(w)).toBe("70-20-10");
    expect(parseWeightsParam("70-20-10")).toEqual(w);
  });

  it("#19: falls back to the default weights for anything else", () => {
    for (const raw of [undefined, "", "30-45", "101-0-0", "a-b-c", "1.5-2-3"]) {
      expect(parseWeightsParam(raw)).toEqual(DEFAULT_WEIGHTS);
    }
    expect(parseWeightsParam(["0-0-100", "1-1-1"])).toEqual({
      price: 0,
      quality: 0,
      popularity: 100,
    });
  });
});

describe("weightsFromParam (#21)", () => {
  it("US-4 AC3: returns URL weights only when w= is present and valid", () => {
    expect(weightsFromParam("70-20-10")).toEqual({
      price: 70,
      quality: 20,
      popularity: 10,
    });
    for (const raw of [undefined, "", "30-45", "101-0-0", "a-b-c"]) {
      expect(weightsFromParam(raw)).toBeNull();
    }
  });
});

describe("hrefs", () => {
  it("US-5 AC2: compareHref carries q, ids (comma-separated), budget and weights", () => {
    expect(
      compareHref({
        query: "wireless headphones",
        ids: ["aura-q45-amazon", "vellum-h7-target"],
        budget: 200,
        weights: DEFAULT_WEIGHTS,
      }),
    ).toBe(
      "/compare?q=wireless+headphones&ids=aura-q45-amazon,vellum-h7-target&budget=200&w=30-45-25",
    );
  });

  it("#19: compareHref omits an unset budget and encodes ids", () => {
    expect(
      compareHref({
        query: "q",
        ids: ["google-shopping:1", "a,b"],
        weights: DEFAULT_WEIGHTS,
      }),
    ).toBe("/compare?q=q&ids=google-shopping%3A1,a%252Cb&w=30-45-25");
  });

  it("#16: compareHref and resultsHref carry the generated queries and attributes", () => {
    const context = {
      extraQueries: ["sony headphones"],
      attributes: { color: "White", features: ["ANC"] },
      platforms: null,
    };
    for (const href of [
      compareHref({
        query: "q",
        ids: ["a", "b"],
        weights: DEFAULT_WEIGHTS,
        context,
      }),
      resultsHref({ query: "q", ids: ["a"], context }),
    ]) {
      const params = new URL(href, "http://localhost").searchParams;
      expect(params.getAll("qs")).toEqual(["sony headphones"]);
      expect(JSON.parse(params.get("a") ?? "")).toEqual(context.attributes);
    }
  });

  it("#22: compareHref and resultsHref keep the shopper's typed text (t=)", () => {
    const context = {
      extraQueries: [],
      attributes: null,
      platforms: null,
      typedText: "comfy headphones for flights",
    };
    for (const href of [
      compareHref({
        query: "q",
        ids: ["a", "b"],
        weights: DEFAULT_WEIGHTS,
        context,
      }),
      resultsHref({ query: "q", ids: ["a"], context }),
    ]) {
      const params = new URL(href, "http://localhost").searchParams;
      expect(params.get("q")).toBe("q");
      expect(params.get("t")).toBe("comfy headphones for flights");
    }
  });

  it("#19: resultsHref keeps q, budget and the selection", () => {
    expect(resultsHref({ query: "q x", budget: 150, ids: ["a", "b"] })).toBe(
      "/results?q=q+x&budget=150&ids=a,b",
    );
    expect(resultsHref({ query: "q", ids: [] })).toBe("/results?q=q");
  });

  it("#21 US-4 AC3: resultsHref carries the compare weights as w= before the selection", () => {
    expect(
      resultsHref({
        query: "q",
        budget: 150,
        ids: ["a", "b"],
        weights: { price: 70, quality: 20, popularity: 10 },
      }),
    ).toBe("/results?q=q&budget=150&w=70-20-10&ids=a,b");
  });
});
