import { platformsParam, type SelectablePlatform } from "../search/platforms";
import { normalizeTypedText } from "../search/search-context";
import type { ExtractAttributes, Extraction } from "./extract-client";

const MAX_TEXT = 200; // the /api/search query rule and the flags value cap
const MAX_QUERIES = 3;
const MAX_FEATURES = 20; // FEATURES_MAX_ITEMS in /api/flags

// Attributes as Results and wrong-match reports receive them; the budget
// travels separately as the URL's budget= (a ranking filter, not a search term).
export type EditedAttributes = Omit<ExtractAttributes, "budget">;

export type Draft = {
  category: string;
  brand: string;
  color: string;
  size: string;
  connectivity: string;
  useCase: string;
  features: string; // one per line
  queries: string[]; // up to 3 inputs
};

type TextKey = Exclude<keyof Draft, "features" | "queries">;

const TEXT_FIELDS: { key: TextKey; label: string }[] = [
  { key: "category", label: "Category" },
  { key: "brand", label: "Brand" },
  { key: "color", label: "Color" },
  { key: "size", label: "Size" },
  { key: "connectivity", label: "Connectivity" },
  { key: "useCase", label: "Use case" },
];

export const DRAFT_FIELDS = TEXT_FIELDS;

export type Chip = { label: string; value: string };

// DESIGN.md §4.1 chip order: the item's identity, then its features, then
// how it's used, then the budget.
const BEFORE_FEATURES: TextKey[] = ["category", "brand", "color", "size"];
const AFTER_FEATURES: TextKey[] = ["connectivity", "useCase"];
const LABEL = Object.fromEntries(
  TEXT_FIELDS.map(({ key, label }) => [key, label]),
) as Record<TextKey, string>;

export function chips(attributes: ExtractAttributes): Chip[] {
  const text = (keys: TextKey[]) =>
    keys.flatMap((key) => {
      const value = attributes[key];
      return value ? [{ label: LABEL[key], value }] : [];
    });
  const features = attributes.features.map((value) => ({
    label: "Feature",
    value,
  }));
  const budget =
    attributes.budget === undefined
      ? []
      : [{ label: "Budget", value: `≤ ${formatDollars(attributes.budget)}` }];
  return [
    ...text(BEFORE_FEATURES),
    ...features,
    ...text(AFTER_FEATURES),
    ...budget,
  ];
}

function formatDollars(n: number): string {
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

export function toDraft({ attributes, queries }: Extraction): Draft {
  const text = (key: TextKey) => attributes[key] ?? "";
  return {
    category: text("category"),
    brand: text("brand"),
    color: text("color"),
    size: text("size"),
    connectivity: text("connectivity"),
    useCase: text("useCase"),
    features: attributes.features.join("\n"),
    queries: [queries[0] ?? "", queries[1] ?? "", queries[2] ?? ""],
  };
}

export type DraftResult =
  | { ok: true; attributes: EditedAttributes; queries: string[] }
  | { ok: false; error: string };

export function fromDraft(draft: Draft): DraftResult {
  const queries = draft.queries.map((q) => q.trim()).filter(Boolean);
  if (queries.length === 0) {
    return { ok: false, error: "Enter at least one search query." };
  }
  if (queries.some((q) => q.length > MAX_TEXT)) {
    return { ok: false, error: "Keep each search query under 200 characters." };
  }
  const features = draft.features
    .split("\n")
    .map((f) => f.trim())
    .filter(Boolean)
    .slice(0, MAX_FEATURES);
  const attributes: EditedAttributes = { features };
  for (const { key } of TEXT_FIELDS) {
    const value = draft[key].trim();
    if (value) attributes[key] = value;
  }
  const values = [
    ...features,
    ...TEXT_FIELDS.map(({ key }) => draft[key].trim()),
  ];
  if (values.some((v) => v.length > MAX_TEXT)) {
    return { ok: false, error: "Keep each attribute under 200 characters." };
  }
  return { ok: true, attributes, queries: queries.slice(0, MAX_QUERIES) };
}

// /results?q=<first>&qs=<rest>&budget=<n>&a=<attributes JSON>&platforms=<list>
// &t=<typed text>. q keeps its meaning, so links built before #16 still work
// (results-params.ts); t is the shopper's own words for wrong-match reports.
export function resultsHrefFor(o: {
  queries: readonly string[];
  attributes: EditedAttributes;
  budget?: number;
  platforms?: readonly SelectablePlatform[] | null;
  typedText?: string;
}): string {
  const [first, ...rest] = o.queries;
  const params = new URLSearchParams({ q: first });
  for (const q of rest) params.append("qs", q);
  if (o.budget !== undefined) params.set("budget", String(o.budget));
  params.set("a", JSON.stringify(o.attributes));
  const platforms = platformsParam(o.platforms ?? null);
  if (platforms) params.set("platforms", platforms);
  const typed = normalizeTypedText(o.typedText);
  if (typed) params.set("t", typed);
  return `/results?${params.toString()}`;
}
