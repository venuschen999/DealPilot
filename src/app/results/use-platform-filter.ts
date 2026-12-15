"use client";

import { useMemo } from "react";
import {
  filterByPlatforms,
  parsePlatformsParam,
  platformsParam,
  type SelectablePlatform,
} from "@/lib/search/platforms";
import type { Listing } from "@/lib/sources/types";

// #43: the listings Results and Compare work with. Keyed by content, so a
// re-render with an equal platforms array keeps the same listings array
// (ranking and the explain request depend on its identity).
export function usePlatformFilter(
  listings: readonly Listing[] | null,
  platforms: readonly SelectablePlatform[] | null,
): Listing[] | null {
  const key = platformsParam(platforms);
  return useMemo(
    () =>
      listings === null
        ? null
        : filterByPlatforms(listings, parsePlatformsParam(key ?? undefined)),
    [listings, key],
  );
}
