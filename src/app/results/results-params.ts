// /results?q=<text>&budget=<dollars>&w=<p-q-pop>: the navigation contract with
// the Search page (#16) and Compare's Back to results (#19, #21). Values come
// from the URL, so they are untrusted.
import { weightsFromParam } from "@/lib/compare/compare-params";
import { DEFAULT_WEIGHTS, type Weights } from "@/lib/ranking/score";
import {
  type SearchContext,
  parseSearchContext,
} from "@/lib/search/search-context";

type RawParams = Record<string, string | string[] | undefined>;

const MAX_QUERY_LENGTH = 200;

const first = (v: string | string[] | undefined) =>
  Array.isArray(v) ? v[0] : v;

// Plain decimal dollars only: Number() alone would also accept "0x10", "0b11"
// and "1e3".
const DECIMAL = /^\d*\.?\d+$|^\d+\.$/;

export function parseBudget(value: string | undefined): number | undefined {
  const text = value?.trim() ?? "";
  if (!DECIMAL.test(text)) return undefined;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(n * 100) / 100;
}

// report=<listing id> / save=<listing id>: set by the guest sign-in dialog
// (#22, #20) so the report reopens, or the save completes, once the shopper
// is back signed in.
const MAX_LISTING_ID_LENGTH = 200;

function parseListingId(value: string | undefined): string | null {
  const id = value?.trim() ?? "";
  return id === "" || id.length > MAX_LISTING_ID_LENGTH ? null : id;
}

export function parseResultsParams(params: RawParams): {
  query: string | null;
  budget: number | undefined;
  weights: Weights | null;
  report: string | null;
  save: string | null;
  context: SearchContext;
} {
  const q = (first(params.q) ?? "").replace(/\s+/g, " ").trim();
  return {
    query: q === "" ? null : q.slice(0, MAX_QUERY_LENGTH),
    budget: parseBudget(first(params.budget)),
    weights: weightsFromParam(params.w),
    report: parseListingId(first(params.report)),
    save: parseListingId(first(params.save)),
    context: parseSearchContext(params),
  };
}

// docs/plans/21-weights-history.md: weights the shopper was just comparing
// with (w=) beat their saved defaults, which beat the PRD defaults.
export function resolveInitialWeights(o: {
  url: Weights | null;
  saved: Weights | null;
}): Weights {
  return o.url ?? o.saved ?? DEFAULT_WEIGHTS;
}
