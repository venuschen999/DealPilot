// What the Search page (#16) adds to a /results or /compare URL beyond q:
// the other generated queries (qs, repeated), the shopper's edited
// attributes (a, JSON), the chosen platforms (platforms, #43) and the
// Product text as typed (t, #22: q is the first generated query, so
// wrong-match reports would otherwise lose the shopper's own words). Values come from the address bar, so they are
// untrusted and checked with the same rules as /api/search and /api/flags.
import { flagRequestSchema, type FlagAttributes } from "@/app/api/flags/schema";
import { MAX_QUERIES, MAX_QUERY_LENGTH } from "@/app/api/search/schema";
import {
  parsePlatformsParam,
  platformsParam,
  type SelectablePlatform,
} from "./platforms";

export type SearchContext = {
  extraQueries: string[];
  attributes: FlagAttributes | null;
  platforms: SelectablePlatform[] | null; // #43; null = every platform
  // Optional so links without t= (photo-only searches, links built before
  // #22) parse to exactly the context they always did.
  typedText?: string;
};

export const EMPTY_CONTEXT: SearchContext = {
  extraQueries: [],
  attributes: null,
  platforms: null,
};

type RawParam = string | string[] | undefined;
const MAX_ATTRIBUTES_JSON = 4000;
const attributesSchema = flagRequestSchema.shape.attributes;

export function parseSearchContext(params: {
  qs?: RawParam;
  a?: RawParam;
  platforms?: RawParam;
  t?: RawParam;
}): SearchContext {
  const typedText = normalizeTypedText(params.t);
  return {
    extraQueries: parseExtraQueries(params.qs),
    attributes: parseAttributes(params.a),
    platforms: parsePlatformsParam(params.platforms),
    ...(typedText === null ? {} : { typedText }),
  };
}

// Same rule as q and the /api/flags query: collapsed, trimmed, 1–200 chars.
export function normalizeTypedText(raw: RawParam): string | null {
  const text = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  const normalized = text.replace(/\s+/g, " ").trim();
  return normalized === "" || normalized.length > MAX_QUERY_LENGTH
    ? null
    : normalized;
}

function parseExtraQueries(raw: RawParam): string[] {
  const values = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
  return values
    .map((q) => q.replace(/\s+/g, " ").trim())
    .filter((q) => q !== "" && q.length <= MAX_QUERY_LENGTH)
    .slice(0, MAX_QUERIES - 1); // q itself is the first query
}

function parseAttributes(raw: RawParam): FlagAttributes | null {
  const text = Array.isArray(raw) ? raw[0] : raw;
  if (!text || text.length > MAX_ATTRIBUTES_JSON) return null;
  try {
    const parsed = attributesSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function appendContextParams(
  params: URLSearchParams,
  context: SearchContext,
): void {
  for (const q of context.extraQueries) params.append("qs", q);
  if (context.attributes) params.set("a", JSON.stringify(context.attributes));
  const platforms = platformsParam(context.platforms);
  if (platforms) params.set("platforms", platforms);
  if (context.typedText) params.set("t", context.typedText);
}

// Refine search (#50): back to the Search page with the search it came from.
// The budget is the search's own (URL) budget, not a slider position.
export function refineSearchHref(o: {
  query: string;
  budget: number | undefined;
  context: SearchContext;
}): string {
  const params = new URLSearchParams({ q: o.query });
  if (o.budget !== undefined) params.set("budget", String(o.budget));
  appendContextParams(params, o.context);
  return `/?${params.toString()}`;
}
