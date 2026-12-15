import type { PrismaClient } from "@prisma/client";
import type { SourceConfigRow } from "@/lib/admin/sources";
import type { SelectablePlatform } from "@/lib/search/platforms";
import type { UsageDay } from "@/lib/usage/days";
import type { SearchStatDay } from "@/lib/usage/search-metrics";

export async function readSourceConfig(
  db: PrismaClient,
): Promise<SourceConfigRow[]> {
  return db.sourceConfig.findMany({
    select: { platform: true, enabled: true },
  });
}

export async function setSourceEnabled(
  db: PrismaClient,
  platform: SelectablePlatform,
  enabled: boolean,
  updatedBy: string,
): Promise<void> {
  await db.sourceConfig.upsert({
    where: { platform },
    create: { platform, enabled, updatedBy },
    update: { enabled, updatedBy },
  });
}

type UsageHit = {
  source: string;
  day: Date;
  calls: number;
  estCostUsd: number;
  timeouts?: number; // #53
};

// Atomic upsert with increment: concurrent searches on one day add up
// instead of overwriting each other.
export async function recordUsage(
  db: PrismaClient,
  { source, day, calls, estCostUsd, timeouts = 0 }: UsageHit,
): Promise<void> {
  await db.apiUsage.upsert({
    where: { source_date: { source, date: day } },
    create: { source, date: day, calls, estCostUsd, timeouts },
    update: {
      calls: { increment: calls },
      estCostUsd: { increment: estCostUsd },
      timeouts: { increment: timeouts },
    },
  });
}

// #53: one row per UTC day for the whole app, incremented atomically.
export async function recordSearchStat(
  db: PrismaClient,
  { day, cached }: { day: Date; cached: boolean },
): Promise<void> {
  const cacheHits = cached ? 1 : 0;
  await db.searchStat.upsert({
    where: { date: day },
    create: { date: day, searches: 1, cacheHits },
    update: {
      searches: { increment: 1 },
      cacheHits: { increment: cacheHits },
    },
  });
}

// Oldest day first, from `since` on.
export async function readSearchStats(
  db: PrismaClient,
  since: Date,
): Promise<SearchStatDay[]> {
  const rows = await db.searchStat.findMany({
    where: { date: { gte: since } },
    orderBy: { date: "asc" },
  });
  return rows.map((r) => ({
    date: r.date.toISOString().slice(0, 10),
    searches: r.searches,
    cacheHits: r.cacheHits,
  }));
}

// Newest day first, then by source name.
export async function readUsage(
  db: PrismaClient,
  since: Date,
): Promise<UsageDay[]> {
  const rows = await db.apiUsage.findMany({
    where: { date: { gte: since } },
    orderBy: [{ date: "desc" }, { source: "asc" }],
  });
  return rows.map((r) => ({
    date: r.date.toISOString().slice(0, 10),
    source: r.source,
    calls: r.calls,
    estCostUsd: r.estCostUsd.toNumber(),
    timeouts: r.timeouts,
  }));
}
