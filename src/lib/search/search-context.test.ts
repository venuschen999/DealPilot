import { describe, expect, it } from "vitest";
import {
  EMPTY_CONTEXT,
  appendContextParams,
  parseSearchContext,
  refineSearchHref,
} from "./search-context";

describe("parseSearchContext", () => {
  it("US-1 AC3: reads the generated queries after q (qs) and the edited attributes (a)", () => {
    expect(
      parseSearchContext({
        qs: ["sony headphones", "anc headphones"],
        a: JSON.stringify({ color: "White", features: ["ANC"] }),
      }),
    ).toEqual({
      extraQueries: ["sony headphones", "anc headphones"],
      attributes: { color: "White", features: ["ANC"] },
      platforms: null,
    });
  });

  it("is empty when the URL has neither, so links built before #16 behave as before", () => {
    expect(parseSearchContext({})).toEqual(EMPTY_CONTEXT);
    expect(EMPTY_CONTEXT).toEqual({
      extraQueries: [],
      attributes: null,
      platforms: null,
    });
  });

  it("#16: keeps at most 2 extra queries (3 in all), trimmed, skipping blank or over-long ones", () => {
    expect(
      parseSearchContext({ qs: [" a ", "", "x".repeat(201), "b", "c"] })
        .extraQueries,
    ).toEqual(["a", "b"]);
    expect(parseSearchContext({ qs: "single" }).extraQueries).toEqual([
      "single",
    ]);
  });

  it("#16: ignores attributes that are not valid JSON or break the /api/flags rules (untrusted URL)", () => {
    for (const a of [
      "{not json",
      "[1,2]",
      JSON.stringify({ features: "ANC" }),
      "x".repeat(5000),
    ]) {
      expect(parseSearchContext({ a }).attributes).toBeNull();
    }
  });
});

describe("appendContextParams", () => {
  it("#16: writes qs and a so Results ↔ Compare round trips keep the same search", () => {
    const params = new URLSearchParams({ q: "white headphones" });
    const context = {
      extraQueries: ["sony headphones"],
      attributes: { color: "White", features: [] },
      platforms: null,
    };
    appendContextParams(params, context);
    expect(params.getAll("qs")).toEqual(["sony headphones"]);
    expect(
      parseSearchContext(
        Object.fromEntries([
          ["qs", params.getAll("qs")],
          ["a", params.get("a") ?? undefined],
        ]),
      ),
    ).toEqual(context);
  });

  it("adds nothing for an empty context", () => {
    const params = new URLSearchParams({ q: "lamp" });
    appendContextParams(params, EMPTY_CONTEXT);
    expect(params.toString()).toBe("q=lamp");
  });
});

describe("platforms in the search context (#43)", () => {
  it("#43: reads platforms= and writes it back for Results ↔ Compare", () => {
    const context = parseSearchContext({ platforms: "EBAY,AMAZON" });
    expect(context.platforms).toEqual(["AMAZON", "EBAY"]);
    const params = new URLSearchParams();
    appendContextParams(params, context);
    expect(params.get("platforms")).toBe("AMAZON,EBAY");
  });

  it("#43: every platform adds no parameter", () => {
    const params = new URLSearchParams();
    appendContextParams(params, parseSearchContext({}));
    expect(params.has("platforms")).toBe(false);
  });
});

describe("refineSearchHref (#50)", () => {
  it("US-1 / #43: carries the whole search back to the Search page", () => {
    const href = refineSearchHref({
      query: "wireless headphones",
      budget: 200,
      context: {
        extraQueries: ["anc headphones"],
        attributes: { brand: "Sony", features: ["ANC"] },
        platforms: ["AMAZON"],
      },
    });
    const url = new URL(href, "http://x.test");
    expect(url.pathname).toBe("/");
    expect(url.searchParams.get("q")).toBe("wireless headphones");
    expect(url.searchParams.get("budget")).toBe("200");
    expect(url.searchParams.getAll("qs")).toEqual(["anc headphones"]);
    expect(JSON.parse(url.searchParams.get("a") ?? "null")).toEqual({
      brand: "Sony",
      features: ["ANC"],
    });
    expect(url.searchParams.get("platforms")).toBe("AMAZON");
  });

  it("omits what the search didn't have", () => {
    expect(
      refineSearchHref({
        query: "tv",
        budget: undefined,
        context: EMPTY_CONTEXT,
      }),
    ).toBe("/?q=tv");
  });
});

describe("typed text in the search context (#22 original query)", () => {
  it("US-2 AC4: reads the shopper's typed text from t=, normalized like q", () => {
    expect(
      parseSearchContext({ t: "  comfy   headphones for long-haul flights " })
        .typedText,
    ).toBe("comfy headphones for long-haul flights");
    expect(parseSearchContext({ t: ["first", "second"] }).typedText).toBe(
      "first",
    );
  });

  it("leaves typedText unset when t= is absent, blank or over 200 characters (untrusted URL)", () => {
    for (const t of [undefined, "", "   ", "x".repeat(201)]) {
      const context = parseSearchContext({ t });
      expect(context.typedText).toBeUndefined();
      expect("typedText" in context).toBe(false);
    }
    expect(parseSearchContext({ t: "x".repeat(200) }).typedText).toHaveLength(
      200,
    );
  });

  it("US-2 AC4: appendContextParams writes t= back so Results ↔ Compare keeps it", () => {
    const params = new URLSearchParams({ q: "anc headphones" });
    appendContextParams(params, {
      ...EMPTY_CONTEXT,
      typedText: "comfy headphones for flights",
    });
    expect(params.get("t")).toBe("comfy headphones for flights");
    expect(
      parseSearchContext({ t: params.get("t") ?? undefined }).typedText,
    ).toBe("comfy headphones for flights");
  });

  it("refineSearchHref carries t= back to the Search page", () => {
    const url = new URL(
      refineSearchHref({
        query: "anc headphones",
        budget: undefined,
        context: { ...EMPTY_CONTEXT, typedText: "comfy headphones" },
      }),
      "http://x.test",
    );
    expect(url.searchParams.get("q")).toBe("anc headphones");
    expect(url.searchParams.get("t")).toBe("comfy headphones");
  });
});
