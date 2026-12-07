// /results?q=<text>&budget=<dollars>: the navigation contract with the Search
// page (#16). Values come from the URL, so they are untrusted.

type RawParams = Record<string, string | string[] | undefined>;

const MAX_QUERY_LENGTH = 200;

const first = (v: string | string[] | undefined) =>
  Array.isArray(v) ? v[0] : v;

export function parseBudget(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(n * 100) / 100;
}

export function parseResultsParams(params: RawParams): {
  query: string | null;
  budget: number | undefined;
} {
  const q = (first(params.q) ?? "").replace(/\s+/g, " ").trim();
  return {
    query: q === "" ? null : q.slice(0, MAX_QUERY_LENGTH),
    budget: parseBudget(first(params.budget)),
  };
}
