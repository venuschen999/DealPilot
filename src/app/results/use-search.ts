"use client";

import { useEffect, useState } from "react";
import { searchListings, type SearchError } from "@/lib/search/client";
import type { SearchResponse } from "@/lib/search/response";

export type SearchState =
  | { status: "loading" }
  | { status: "error"; error: SearchError }
  | { status: "ready"; data: SearchResponse };

const NO_EXTRA_QUERIES: readonly string[] = [];

// One request per query and per explicit retry. Weights and budget live
// elsewhere, so re-ranking can never trigger a fetch (PRD US-4 AC1).
// recordHistory: Results passes true; Compare re-runs and never records (#21).
export function useSearch(
  query: string,
  {
    recordHistory = false,
    extraQueries = NO_EXTRA_QUERIES,
  }: { recordHistory?: boolean; extraQueries?: readonly string[] } = {},
) {
  const [state, setState] = useState<SearchState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  // Keyed by content: a server re-render hands over an equal but new array,
  // which must not start another search (#20 review). Queries never contain
  // a newline (search-context.ts collapses whitespace).
  const extraKey = extraQueries.join("\n");

  useEffect(() => {
    const controller = new AbortController();
    searchListings(query, {
      signal: controller.signal,
      recordHistory,
      extraQueries: extraKey === "" ? [] : extraKey.split("\n"),
    }).then(
      (result) =>
        setState(
          result.ok
            ? { status: "ready", data: result.data }
            : { status: "error", error: result.error },
        ),
      () => {}, // aborted: a newer search owns the state
    );
    return () => controller.abort();
  }, [query, attempt, recordHistory, extraKey]);

  const retry = () => {
    setState({ status: "loading" });
    setAttempt((a) => a + 1);
  };

  return { state, retry };
}
