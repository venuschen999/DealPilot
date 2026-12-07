"use client";

import { useEffect, useState } from "react";
import { searchListings, type SearchError } from "@/lib/search/client";
import type { SearchResponse } from "@/lib/search/response";

export type SearchState =
  | { status: "loading" }
  | { status: "error"; error: SearchError }
  | { status: "ready"; data: SearchResponse };

// One request per query and per explicit retry. Weights and budget live
// elsewhere, so re-ranking can never trigger a fetch (PRD US-4 AC1).
export function useSearch(query: string) {
  const [state, setState] = useState<SearchState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    searchListings(query, { signal: controller.signal }).then(
      (result) =>
        setState(
          result.ok
            ? { status: "ready", data: result.data }
            : { status: "error", error: result.error },
        ),
      () => {}, // aborted: a newer search owns the state
    );
    return () => controller.abort();
  }, [query, attempt]);

  const retry = () => {
    setState({ status: "loading" });
    setAttempt((a) => a + 1);
  };

  return { state, retry };
}
