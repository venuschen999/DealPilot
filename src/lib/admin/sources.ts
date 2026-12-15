// Admin platform switches (#23, US-9). One provider returns every platform,
// so a disabled platform is skipped by dropping its listings. Pure.
import {
  SELECTABLE_PLATFORMS,
  type SelectablePlatform,
} from "@/lib/search/platforms";
import type { Listing, Platform } from "@/lib/sources/types";

export type SourceConfigRow = { platform: Platform; enabled: boolean };
export type SourceRow = { platform: SelectablePlatform; enabled: boolean };

// A platform without a row is on, so a fresh database needs no seed.
export function sourceRows(rows: readonly SourceConfigRow[]): SourceRow[] {
  return SELECTABLE_PLATFORMS.map((platform) => ({
    platform,
    enabled: rows.find((r) => r.platform === platform)?.enabled ?? true,
  }));
}

export function enabledPlatforms(
  rows: readonly SourceConfigRow[],
): Set<SelectablePlatform> {
  return new Set(
    sourceRows(rows)
      .filter((r) => r.enabled)
      .map((r) => r.platform),
  );
}

// Brand-run (OTHER) stores have no switch, so they always stay.
export function dropDisabled(
  listings: readonly Listing[],
  enabled: ReadonlySet<Platform>,
): Listing[] {
  return listings.filter(
    (l) => l.platform === "OTHER" || enabled.has(l.platform),
  );
}
