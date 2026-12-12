"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import {
  MAX_COMPARE,
  idsValue,
  parseCompareIds,
} from "@/lib/compare/compare-params";

// The URL is the only store for the compare selection (CLAUDE.md). Writes use
// history.replaceState, which Next 16 syncs into useSearchParams without a
// server round-trip, so refresh, Back to results and shared links all keep it.
function knownIds(raw: string | null, available: readonly string[]) {
  const known = new Set(available);
  return parseCompareIds(raw ?? undefined).ids.filter((id) => known.has(id));
}

export function useCompareSelection(available: readonly string[]) {
  const raw = useSearchParams().get("ids");
  const selected = useMemo(() => knownIds(raw, available), [raw, available]);

  const write = (ids: readonly string[]) => {
    const params = new URLSearchParams(window.location.search);
    params.delete("ids");
    const query = [params.toString(), ids.length ? `ids=${idsValue(ids)}` : ""]
      .filter(Boolean)
      .join("&");
    const url = `${window.location.pathname}${query ? `?${query}` : ""}`;
    window.history.replaceState(null, "", url);
  };

  // Handlers start from the URL as it is now, not from the last render: Next
  // applies replaceState to useSearchParams asynchronously, so fast clicks
  // would otherwise overwrite each other (Next docs: read window.location in
  // event handlers).
  const current = () =>
    knownIds(new URLSearchParams(window.location.search).get("ids"), available);

  return {
    selected,
    full: selected.length >= MAX_COMPARE,
    toggle: (id: string) => {
      const now = current();
      if (now.includes(id)) write(now.filter((s) => s !== id));
      else if (now.length < MAX_COMPARE) write([...now, id]);
    },
    remove: (id: string) => write(current().filter((s) => s !== id)),
    clear: () => write([]),
  };
}
