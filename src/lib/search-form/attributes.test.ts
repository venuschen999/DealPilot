import { describe, expect, it } from "vitest";
import { chips, fromDraft, resultsHrefFor, toDraft } from "./attributes";
import type { Extraction } from "./extract-client";

const EXTRACTION: Extraction = {
  attributes: {
    category: "Over-ear headphones",
    color: "Matte black",
    connectivity: "Bluetooth",
    useCase: "Travel",
    budget: 200,
    features: ["Active noise cancelling", "Long battery life"],
  },
  queries: ["over-ear wireless ANC headphones black bluetooth"],
  source: "model",
};

describe("chips", () => {
  it("US-1 AC3: labels the extracted attributes as DESIGN.md's chips", () => {
    expect(chips(EXTRACTION.attributes)).toEqual([
      { label: "Category", value: "Over-ear headphones" },
      { label: "Color", value: "Matte black" },
      { label: "Feature", value: "Active noise cancelling" },
      { label: "Feature", value: "Long battery life" },
      { label: "Connectivity", value: "Bluetooth" },
      { label: "Use case", value: "Travel" },
      { label: "Budget", value: "≤ $200" },
    ]);
  });

  it("US-1 AC3: shows brand and size when known, and cents in the budget", () => {
    expect(
      chips({ brand: "Sony", size: "Large", budget: 49.5, features: [] }),
    ).toEqual([
      { label: "Brand", value: "Sony" },
      { label: "Size", value: "Large" },
      { label: "Budget", value: "≤ $49.50" },
    ]);
  });
});

describe("toDraft / fromDraft", () => {
  it("US-1 AC3: round-trips an extraction through the editable fields", () => {
    const draft = toDraft(EXTRACTION);
    expect(draft).toEqual({
      category: "Over-ear headphones",
      brand: "",
      color: "Matte black",
      size: "",
      connectivity: "Bluetooth",
      useCase: "Travel",
      features: "Active noise cancelling\nLong battery life",
      queries: ["over-ear wireless ANC headphones black bluetooth", "", ""],
    });
    const { budget, ...withoutBudget } = EXTRACTION.attributes;
    expect(budget).toBe(200); // travels as budget=, not inside the attributes
    expect(fromDraft(draft)).toEqual({
      ok: true,
      attributes: withoutBudget,
      queries: EXTRACTION.queries,
    });
  });

  it("US-1 AC3: applies the shopper's edits, trimming and dropping blanks", () => {
    const draft = {
      ...toDraft(EXTRACTION),
      color: "  White ",
      useCase: "   ",
      features: " ANC \n\n Foldable ",
      queries: [" white ANC headphones ", "", " sony headphones "],
    };
    expect(fromDraft(draft)).toEqual({
      ok: true,
      attributes: {
        category: "Over-ear headphones",
        color: "White",
        connectivity: "Bluetooth",
        features: ["ANC", "Foldable"],
      },
      queries: ["white ANC headphones", "sony headphones"],
    });
  });

  it("#16 AC3: needs at least one search query", () => {
    const draft = { ...toDraft(EXTRACTION), queries: ["  ", "", ""] };
    expect(fromDraft(draft)).toEqual({
      ok: false,
      error: "Enter at least one search query.",
    });
  });

  it("#16 AC3: caps each query and attribute at 200 characters", () => {
    const long = "x".repeat(201);
    expect(
      fromDraft({ ...toDraft(EXTRACTION), queries: [long, "", ""] }),
    ).toEqual({
      ok: false,
      error: "Keep each search query under 200 characters.",
    });
    expect(fromDraft({ ...toDraft(EXTRACTION), color: long })).toEqual({
      ok: false,
      error: "Keep each attribute under 200 characters.",
    });
  });
});

describe("resultsHrefFor", () => {
  const read = (href: string) => new URL(href, "http://localhost");

  it("US-1 AC3: puts the first query in q and the rest in qs, so old links still work", () => {
    const url = read(
      resultsHrefFor({
        queries: ["white ANC headphones", "sony headphones"],
        attributes: { color: "White", features: [] },
      }),
    );
    expect(url.pathname).toBe("/results");
    expect(url.searchParams.get("q")).toBe("white ANC headphones");
    expect(url.searchParams.getAll("qs")).toEqual(["sony headphones"]);
    expect(url.searchParams.has("budget")).toBe(false);
  });

  it("US-1 AC3: carries the budget and the edited attributes for Results and wrong-match reports", () => {
    const url = read(
      resultsHrefFor({
        queries: ["lamp"],
        attributes: { color: "White", features: ["Dimmable"] },
        budget: 49.5,
      }),
    );
    expect(url.searchParams.get("budget")).toBe("49.5");
    expect(JSON.parse(url.searchParams.get("a") ?? "")).toEqual({
      color: "White",
      features: ["Dimmable"],
    });
  });
});

describe("resultsHrefFor platforms (#43)", () => {
  const read = (href: string) => new URL(href, "http://localhost");

  it("#43: carries the chosen platforms, and nothing when all five are on", () => {
    const some = read(
      resultsHrefFor({
        queries: ["lamp"],
        attributes: { features: [] },
        platforms: ["TARGET", "AMAZON"],
      }),
    );
    expect(some.searchParams.get("platforms")).toBe("AMAZON,TARGET");
    const all = read(
      resultsHrefFor({
        queries: ["lamp"],
        attributes: { features: [] },
        platforms: null,
      }),
    );
    expect(all.searchParams.has("platforms")).toBe(false);
  });
});

describe("resultsHrefFor typed text (#22 original query)", () => {
  const read = (href: string) => new URL(href, "http://localhost");

  it("US-2 AC4: carries the shopper's own text as t= beside the generated queries", () => {
    const url = read(
      resultsHrefFor({
        queries: ["anc over-ear headphones"],
        attributes: { features: [] },
        typedText: "  comfy headphones for long-haul flights ",
      }),
    );
    expect(url.searchParams.get("q")).toBe("anc over-ear headphones");
    expect(url.searchParams.get("t")).toBe(
      "comfy headphones for long-haul flights",
    );
  });

  it("adds no t= for a photo-only search (no typed text)", () => {
    for (const typedText of [undefined, "", "   "]) {
      const url = read(
        resultsHrefFor({
          queries: ["lamp"],
          attributes: { features: [] },
          typedText,
        }),
      );
      expect(url.searchParams.has("t")).toBe(false);
    }
  });
});
