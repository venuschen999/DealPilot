// /results?q=<text>&budget=<dollars>: the navigation contract with the Search
// page (#16). Values come from the URL, so they are untrusted.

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

// report=<listing id>: set by the guest sign-in dialog (#22) so the report
// dialog reopens for that card once the shopper is back, signed in.
const MAX_LISTING_ID_LENGTH = 200;

function parseReport(value: string | undefined): string | null {
  const id = value?.trim() ?? "";
  return id === "" || id.length > MAX_LISTING_ID_LENGTH ? null : id;
}

export function parseResultsParams(params: RawParams): {
  query: string | null;
  budget: number | undefined;
  report: string | null;
} {
  const q = (first(params.q) ?? "").replace(/\s+/g, " ").trim();
  return {
    query: q === "" ? null : q.slice(0, MAX_QUERY_LENGTH),
    budget: parseBudget(first(params.budget)),
    report: parseReport(first(params.report)),
  };
}
