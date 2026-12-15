// URL contract for compare selection (CLAUDE.md: compare selection lives in
// the URL). Values come from the address bar, so they are untrusted. Pure.
import { DEFAULT_WEIGHTS, type Weights } from "../ranking/score";
import { parseWeights } from "../ranking/weights";
import {
  EMPTY_CONTEXT,
  type SearchContext,
  appendContextParams,
} from "../search/search-context";

export const MAX_COMPARE = 4;
const MAX_ID_LENGTH = 512;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

type RawParam = string | string[] | undefined;

const first = (v: RawParam) => (Array.isArray(v) ? v[0] : v);

export type ParsedIds = {
  ids: string[];
  missing: number;
  duplicates: number;
  invalid: number;
  overLimit: number;
};

// "%" and "," inside an id are escaped so "," can separate ids.
const escapeId = (id: string) => id.replace(/%/g, "%25").replace(/,/g, "%2C");
const unescapeId = (id: string) =>
  id.replace(/%2C/gi, ",").replace(/%25/g, "%");

// The decoded value of the `ids` param (what searchParams.get returns).
export function serializeCompareIds(ids: readonly string[]): string {
  return ids.map(escapeId).join(",");
}

// Deterministic: URL order, first occurrence of a duplicate wins, ids that
// isKnown rejects are counted as missing without using a slot, then the first
// MAX_COMPARE are kept. Empty segments (trailing commas) are ignored.
export function parseCompareIds(
  raw: RawParam,
  isKnown: (id: string) => boolean = () => true,
): ParsedIds {
  const result: ParsedIds = {
    ids: [],
    missing: 0,
    duplicates: 0,
    invalid: 0,
    overLimit: 0,
  };
  const seen = new Set<string>();
  const segments = (first(raw) ?? "").split(",").map((s) => s.trim());
  for (const segment of segments) {
    if (segment === "") continue;
    const id = unescapeId(segment);
    if (id.length > MAX_ID_LENGTH || CONTROL_CHARS.test(id)) {
      result.invalid++;
    } else if (seen.has(id)) {
      result.duplicates++;
    } else {
      seen.add(id);
      if (!isKnown(id)) result.missing++;
      else if (result.ids.length >= MAX_COMPARE) result.overLimit++;
      else result.ids.push(id);
    }
  }
  return result;
}

const WEIGHTS_PATTERN = /^(\d{1,3})-(\d{1,3})-(\d{1,3})$/;

export function formatWeightsParam(w: Weights): string {
  return `${w.price}-${w.quality}-${w.popularity}`;
}

// null when w= is absent or invalid, so callers can fall back to another
// source (Results: saved defaults, #21).
export function weightsFromParam(raw: RawParam): Weights | null {
  const match = WEIGHTS_PATTERN.exec(first(raw) ?? "");
  if (!match) return null;
  const [price, quality, popularity] = match.slice(1).map(Number);
  return parseWeights({ price, quality, popularity });
}

export function parseWeightsParam(raw: RawParam): Weights {
  return weightsFromParam(raw) ?? DEFAULT_WEIGHTS;
}

// Separators stay literal commas so the URL reads like /compare?ids=a,b,c.
// The `ids` value as it appears in a URL query string.
export const idsValue = (ids: readonly string[]) =>
  ids.map((id) => encodeURIComponent(escapeId(id))).join(",");

function query(q: string, ids: readonly string[], rest: URLSearchParams) {
  const parts = [new URLSearchParams({ q }).toString()];
  if (ids.length > 0) {
    parts.push(`ids=${idsValue(ids)}`);
  }
  if (rest.size > 0) parts.push(rest.toString());
  return parts.join("&");
}

const budgetParams = (budget: number | undefined) =>
  new URLSearchParams(budget === undefined ? {} : { budget: String(budget) });

export function compareHref(o: {
  query: string;
  ids: readonly string[];
  budget?: number;
  weights: Weights;
  context?: SearchContext;
}): string {
  const rest = budgetParams(o.budget);
  rest.set("w", formatWeightsParam(o.weights));
  appendContextParams(rest, o.context ?? EMPTY_CONTEXT);
  return `/compare?${query(o.query, o.ids, rest)}`;
}

export function resultsHref(o: {
  query: string;
  ids: readonly string[];
  budget?: number;
  weights?: Weights;
  context?: SearchContext;
}): string {
  const params = new URLSearchParams({ q: o.query });
  if (o.budget !== undefined) params.set("budget", String(o.budget));
  if (o.weights) params.set("w", formatWeightsParam(o.weights));
  appendContextParams(params, o.context ?? EMPTY_CONTEXT);
  const ids = o.ids.length > 0 ? `&ids=${idsValue(o.ids)}` : "";
  return `/results?${params.toString()}${ids}`;
}
