// Searches, cache hits and timeouts for the admin page (#53). Pure.
import type { RangeWindow } from "./range";

export type SearchStatDay = {
  date: string; // YYYY-MM-DD (UTC)
  searches: number;
  cacheHits: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const percent = (part: number, whole: number) =>
  whole === 0 ? null : Math.round((part / whole) * 100);

// Stats may cover the previous period too: split them by date.
export function searchMetrics(
  stats: readonly SearchStatDay[],
  window: RangeWindow,
) {
  const since = isoDay(window.since);
  const previousSince = isoDay(window.previousSince);
  const current = stats.filter((s) => s.date >= since);
  const before = stats.filter((s) => s.date >= previousSince && s.date < since);
  const searches = sum(current, "searches");
  const previous = sum(before, "searches");
  const cacheHits = sum(current, "cacheHits");
  return {
    searches,
    previous,
    changePct:
      previous === 0
        ? null
        : Math.round(((searches - previous) / previous) * 100),
    cacheHits,
    cacheHitRate: percent(cacheHits, searches),
  };
}

function sum(rows: readonly SearchStatDay[], key: "searches" | "cacheHits") {
  return rows.reduce((total, r) => total + r[key], 0);
}

// One bar per day, oldest first; a day nobody searched is a 0 bar.
export function searchesPerDay(
  stats: readonly SearchStatDay[],
  window: RangeWindow,
): { date: string; searches: number }[] {
  const byDate = new Map(stats.map((s) => [s.date, s.searches]));
  return Array.from({ length: window.days }, (_, i) => {
    const date = isoDay(new Date(window.since.getTime() + i * DAY_MS));
    return { date, searches: byDate.get(date) ?? 0 };
  });
}

// Every configured source is called on each uncached search, so that is the
// denominator. Percent with one decimal; null when nothing reached it.
export function timeoutRate(
  timeouts: number,
  uncachedSearches: number,
): number | null {
  if (uncachedSearches === 0) return null;
  return Math.round((timeouts / uncachedSearches) * 1000) / 10;
}
