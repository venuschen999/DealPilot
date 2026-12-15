// The Search page's starting state from its URL (#50: Refine search). The URL
// is untrusted, so it goes through the same parser as Results.
import { parseResultsParams } from "@/app/results/results-params";
import type { SelectablePlatform } from "@/lib/search/platforms";
import type { TypedFields } from "./extract-client";
import { MAX_BUDGET } from "./validate";

export type InitialSearch = {
  fields: TypedFields;
  platforms: SelectablePlatform[] | null; // null = every platform
};

type RawParams = Record<string, string | string[] | undefined>;

const text = (value: unknown) => (typeof value === "string" ? value : "");
const list = (value: unknown) =>
  Array.isArray(value) ? value.filter((v) => typeof v === "string") : [];

// Only a budget the form itself would accept, so nothing pre-filled is
// rejected on the first press.
const budgetText = (budget: number | undefined) =>
  budget === undefined || budget <= 0 || budget > MAX_BUDGET
    ? ""
    : String(budget);

export function initialSearch(params: RawParams): InitialSearch {
  const { query, budget, context } = parseResultsParams(params);
  const a = context.attributes ?? {};
  return {
    fields: {
      // #22: the shopper's own words, not the generated query, when known.
      product: context.typedText ?? query ?? "",
      features: list(a.features).join(", "),
      budget: budgetText(budget),
      brand: text(a.brand),
      size: text(a.size),
      color: text(a.color),
    },
    platforms: context.platforms,
  };
}
