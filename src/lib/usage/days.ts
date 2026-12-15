// Day arithmetic for the admin usage view (#23). Days are UTC so every
// server instance files a call under the same ApiUsage row. Pure.
const DAY_MS = 24 * 60 * 60 * 1000;

export type UsageDay = {
  date: string; // YYYY-MM-DD (UTC)
  source: string;
  calls: number;
  estCostUsd: number;
  timeouts: number; // searches in which this source timed out (#53)
};

export function usageDay(now: Date): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

// "Last N days" includes today.
export function usageSince(now: Date, days: number): Date {
  return new Date(usageDay(now).getTime() - (days - 1) * DAY_MS);
}

export function usageTotals(rows: readonly UsageDay[]) {
  const calls = rows.reduce((sum, r) => sum + r.calls, 0);
  // Not rounded here: money is rounded at display time only (CLAUDE.md).
  const estCostUsd = rows.reduce((sum, r) => sum + r.estCostUsd, 0);
  return { calls, estCostUsd };
}

const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function formatUsageDate(date: string): string {
  return shortDate.format(new Date(`${date}T00:00:00Z`));
}
