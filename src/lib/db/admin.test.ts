import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  readSearchStats,
  readSourceConfig,
  readUsage,
  recordSearchStat,
  recordUsage,
  setSourceEnabled,
} from "./admin";

// Writes rows, so it only runs against a database whose name ends in "_test".
const url = process.env.DATABASE_URL;
const isTestDb = !!url && new URL(url).pathname.endsWith("_test");
const RUN = `usage${Date.now()}`;
const DEC_14 = new Date("2026-12-14T00:00:00Z");
const DEC_15 = new Date("2026-12-15T00:00:00Z");
// Search stats are one row per day for the whole app, so these tests use days
// no real search can land on, and delete them afterwards.
const STAT_DAY_1 = new Date("1990-01-01T00:00:00Z");
const STAT_DAY_2 = new Date("1990-01-02T00:00:00Z");
const STAT_DAY_3 = new Date("1990-01-03T00:00:00Z");

describe.skipIf(!isTestDb)("#23 admin queries (test database)", () => {
  let db: PrismaClient;

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url });
  });

  afterAll(async () => {
    await db.sourceConfig.deleteMany({ where: { platform: "TARGET" } });
    await db.apiUsage.deleteMany({ where: { source: { startsWith: RUN } } });
    await db.searchStat.deleteMany({
      where: { date: { gte: STAT_DAY_1, lte: STAT_DAY_3 } },
    });
    await db.$disconnect();
  });

  it("US-9 AC2: turns a platform off and on, recording who changed it", async () => {
    await setSourceEnabled(db, "TARGET", false, "admin@example.com");
    expect(await readSourceConfig(db)).toContainEqual({
      platform: "TARGET",
      enabled: false,
    });
    const row = await db.sourceConfig.findUnique({
      where: { platform: "TARGET" },
    });
    expect(row?.updatedBy).toBe("admin@example.com");

    await setSourceEnabled(db, "TARGET", true, "other@example.com");
    expect(await readSourceConfig(db)).toContainEqual({
      platform: "TARGET",
      enabled: true,
    });
  });

  it("US-9 AC3: adds calls and cost to one row per source per day", async () => {
    const source = `${RUN}-a`;
    await recordUsage(db, { source, day: DEC_14, calls: 1, estCostUsd: 0.015 });
    await recordUsage(db, { source, day: DEC_15, calls: 3, estCostUsd: 0.045 });
    await recordUsage(db, { source, day: DEC_15, calls: 2, estCostUsd: 0.03 });

    const rows = (await readUsage(db, DEC_14)).filter(
      (r) => r.source === source,
    );
    expect(rows).toEqual([
      { date: "2026-12-15", source, calls: 5, estCostUsd: 0.075, timeouts: 0 },
      { date: "2026-12-14", source, calls: 1, estCostUsd: 0.015, timeouts: 0 },
    ]);
  });

  it("US-9 AC3: leaves out days before the range", async () => {
    const rows = await readUsage(db, DEC_15);
    expect(rows.some((r) => r.date === "2026-12-14")).toBe(false);
  });

  it("#53: adds timeouts to the source's row for the day", async () => {
    const source = `${RUN}-t`;
    await recordUsage(db, {
      source,
      day: DEC_14,
      calls: 2,
      estCostUsd: 0.03,
      timeouts: 1,
    });
    await recordUsage(db, {
      source,
      day: DEC_14,
      calls: 1,
      estCostUsd: 0.015,
      timeouts: 0,
    });
    const [row] = (await readUsage(db, DEC_14)).filter(
      (r) => r.source === source,
    );
    expect(row?.timeouts).toBe(1);
    expect(row?.calls).toBe(3);
  });

  it("#53: counts searches and cache hits per day", async () => {
    await recordSearchStat(db, { day: STAT_DAY_1, cached: false });
    await recordSearchStat(db, { day: STAT_DAY_1, cached: true });
    await recordSearchStat(db, { day: STAT_DAY_2, cached: true });
    const rows = (await readSearchStats(db, STAT_DAY_1)).filter(
      (r) => r.date <= "1990-01-02",
    );
    expect(rows).toEqual([
      { date: "1990-01-01", searches: 2, cacheHits: 1 },
      { date: "1990-01-02", searches: 1, cacheHits: 1 },
    ]);
  });

  it("#53 review: concurrent first searches of a day all count", async () => {
    await Promise.all(
      Array.from({ length: 20 }, () =>
        recordSearchStat(db, { day: STAT_DAY_3, cached: false }),
      ),
    );
    const [row] = (await readSearchStats(db, STAT_DAY_3)).filter(
      (r) => r.date === "1990-01-03",
    );
    expect(row?.searches).toBe(20);
  });
});
