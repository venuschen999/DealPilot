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
export function useCompareSelection(available: readonly string[]) {
  const raw = useSearchParams().get("ids") ?? undefined;
  const selected = useMemo(() => {
    const known = new Set(available);
    return parseCompareIds(raw).ids.filter((id) => known.has(id));
  }, [raw, available]);

  const write = (ids: readonly string[]) => {
    const params = new URLSearchParams(window.location.search);
    params.delete("ids");
    const query = [params.toString(), ids.length ? `ids=${idsValue(ids)}` : ""]
      .filter(Boolean)
      .join("&");
    const url = `${window.location.pathname}${query ? `?${query}` : ""}`;
    window.history.replaceState(null, "", url);
  };

  return {
    selected,
    full: selected.length >= MAX_COMPARE,
    toggle: (id: string) => {
      if (selected.includes(id)) write(selected.filter((s) => s !== id));
      else if (selected.length < MAX_COMPARE) write([...selected, id]);
    },
    remove: (id: string) => write(selected.filter((s) => s !== id)),
    clear: () => write([]),
  };
}
