// The Search page's starting state from its URL (#50: Refine search). The URL
// is untrusted, so it goes through the same parser as Results.
import { parseResultsParams } from "@/app/results/results-params";
import type { SelectablePlatform } from "@/lib/search/platforms";
import type { TypedFields } from "./extract-client";

export type InitialSearch = {
  fields: TypedFields;
  platforms: SelectablePlatform[] | null; // null = every platform
};

type RawParams = Record<string, string | string[] | undefined>;

const text = (value: unknown) => (typeof value === "string" ? value : "");

export function initialSearch(params: RawParams): InitialSearch {
  const { query, budget, context } = parseResultsParams(params);
  const a = context.attributes ?? {};
  return {
    fields: {
      product: query ?? "",
      features: "",
      budget: budget === undefined ? "" : String(budget),
      brand: text(a.brand),
      size: text(a.size),
      color: text(a.color),
    },
    platforms: context.platforms,
  };
}
