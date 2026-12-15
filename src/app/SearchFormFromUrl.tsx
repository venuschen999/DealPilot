"use client";

import { useSearchParams } from "next/navigation";
import { initialSearch } from "@/lib/search-form/initial";
import { SearchForm } from "./SearchForm";

type RawParams = Record<string, string | string[]>;

// Repeated keys (qs) stay lists, as in a page's searchParams prop.
function toRaw(params: URLSearchParams): RawParams {
  const raw: RawParams = {};
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    raw[key] = values.length > 1 ? values : (values[0] ?? "");
  }
  return raw;
}

// #50: the Search form seeded from the address bar. Read in the browser, so a
// client navigation (Refine search, the logo) renders this form directly
// instead of swapping a live fallback form out from under the shopper. The key
// starts a fresh form whenever the URL's search changes.
export function SearchFormFromUrl() {
  const params = useSearchParams();
  return (
    <SearchForm
      key={params.toString()}
      initial={initialSearch(toRaw(params))}
    />
  );
}
