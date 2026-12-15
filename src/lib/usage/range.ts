// The admin Range select (#53, DESIGN §4.7). Days are UTC, like the counters
// they read. Pure.
import { usageDay, usageSince } from "./days";

export const RANGES = ["7d", "30d", "month"] as const;
export type Range = (typeof RANGES)[number];

export const RANGE_LABELS: Record<Range, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  month: "This month",
};

export type RangeWindow = {
  since: Date; // first day in the range (includes today)
  days: number;
  previousSince: Date; // the same number of days just before
  label: string;
  range: Range;
};

const DAY_MS = 24 * 60 * 60 * 1000;

// From the address bar, so anything unexpected means the default.
export function parseRange(raw: string | readonly string[] | undefined): Range {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return RANGES.find((r) => r === value) ?? "7d";
}

export function rangeWindow(now: Date, range: Range): RangeWindow {
  const today = usageDay(now);
  const since =
    range === "month"
      ? new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1))
      : usageSince(now, range === "7d" ? 7 : 30);
  const days = Math.round((today.getTime() - since.getTime()) / DAY_MS) + 1;
  return {
    since,
    days,
    previousSince: new Date(since.getTime() - days * DAY_MS),
    label: RANGE_LABELS[range],
    range,
  };
}
