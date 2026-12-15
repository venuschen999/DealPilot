// The Search page's Platforms checkboxes (#43, DESIGN §4.1), carried in the
// URL as platforms=AMAZON,EBAY. null means every platform: no filter, and
// brand-run (OTHER) stores stay in. Pure.
import type { Listing, Platform } from "../sources/types";

export const SELECTABLE_PLATFORMS = [
  "AMAZON",
  "EBAY",
  "WALMART",
  "BEST_BUY",
  "TARGET",
] as const satisfies readonly Platform[];
export type SelectablePlatform = (typeof SELECTABLE_PLATFORMS)[number];

type RawParam = string | string[] | undefined;

// Canonical order, no repeats; all five collapses to null.
function normalize(names: readonly string[]): SelectablePlatform[] | null {
  const chosen = SELECTABLE_PLATFORMS.filter((p) => names.includes(p));
  return chosen.length === 0 || chosen.length === SELECTABLE_PLATFORMS.length
    ? null
    : chosen;
}

// Untrusted URL input: unknown names are dropped, and a value with nothing
// valid in it means every platform rather than an empty page.
export function parsePlatformsParam(
  raw: RawParam,
): SelectablePlatform[] | null {
  const text = Array.isArray(raw) ? raw[0] : raw;
  if (text === undefined) return null;
  return normalize(text.split(","));
}

export function platformsParam(
  selected: readonly SelectablePlatform[] | null,
): string | null {
  return selected === null ? null : (normalize(selected)?.join(",") ?? null);
}

// Applied before ranking: unchosen platforms count as not searched, so the
// price range, ranks and badges cover only what the shopper chose.
export function filterByPlatforms<T extends Pick<Listing, "platform">>(
  listings: readonly T[],
  selected: readonly SelectablePlatform[] | null,
): T[] {
  if (selected === null) return [...listings];
  const keep = new Set<Platform>(selected);
  return listings.filter((l) => keep.has(l.platform));
}
