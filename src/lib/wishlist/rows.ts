// Wishlist row text and ordering (US-7 AC2, DESIGN §4.5). Pure.
import { formatPrice } from "../format/listing-text";
import type { MatchType, Platform } from "../sources/types";

export type WishlistRow = {
  id: string;
  platform: Platform;
  storeName: string;
  url: string;
  title: string;
  imageUrl: string | null;
  matchType: MatchType;
  priceAtSave: number;
  priceNow: number | null; // null until a later search sees the listing
  dealScoreAtSave: number | null;
  savedAt: Date;
};

export const SORTS = ["recent", "price", "score"] as const;
export type Sort = (typeof SORTS)[number];

export function currentPrice(row: WishlistRow): number {
  return row.priceNow ?? row.priceAtSave;
}

const cents = (dollars: number) => Math.round(dollars * 100);

export function priceChange(row: WishlistRow): {
  kind: "down" | "up" | "none";
  text: string;
} {
  // Whole cents, so float noise like 0.1 + 0.2 never shows as a change.
  const diff = cents(currentPrice(row)) - cents(row.priceAtSave);
  if (diff === 0) return { kind: "none", text: "No change" };
  const amount = formatPrice(Math.abs(diff) / 100);
  return diff < 0
    ? { kind: "down", text: `↓ ${amount} since saved` }
    : { kind: "up", text: `↑ ${amount} since saved` };
}

// UTC so the server and the browser print the same day.
const day = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function savedLine(row: WishlistRow): string {
  const saved = `Saved ${day.format(row.savedAt)}`;
  return row.dealScoreAtSave === null
    ? saved
    : `${saved} · Deal score ${row.dealScoreAtSave}`;
}

const newestFirst = (a: WishlistRow, b: WishlistRow) =>
  b.savedAt.getTime() - a.savedAt.getTime();

const ORDER: Record<Sort, (a: WishlistRow, b: WishlistRow) => number> = {
  recent: newestFirst,
  price: (a, b) => currentPrice(a) - currentPrice(b) || newestFirst(a, b),
  // No score sorts last (-1 is below every real score, 0–100).
  score: (a, b) =>
    (b.dealScoreAtSave ?? -1) - (a.dealScoreAtSave ?? -1) || newestFirst(a, b),
};

export function sortItems(
  rows: readonly WishlistRow[],
  sort: Sort,
): WishlistRow[] {
  return [...rows].sort(ORDER[sort]);
}

export function parseSort(value: unknown): Sort {
  const first = Array.isArray(value) ? value[0] : value;
  return SORTS.find((s) => s === first) ?? "recent";
}
