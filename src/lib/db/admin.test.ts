import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  readSourceConfig,
  readUsage,
  recordUsage,
  setSourceEnabled,
} from "./admin";

// Writes rows, so it only runs against a database whose name ends in "_test".
const url = process.env.DATABASE_URL;
const isTestDb = !!url && new URL(url).pathname.endsWith("_test");
const RUN = `usage${Date.now()}`;
const DEC_14 = new Date("2026-12-14T00:00:00Z");
const DEC_15 = new Date("2026-12-15T00:00:00Z");

describe.skipIf(!isTestDb)("#23 admin queries (test database)", () => {
  let db: PrismaClient;

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url });
  });

  afterAll(async () => {
    await db.sourceConfig.deleteMany({ where: { platform: "TARGET" } });
    await db.apiUsage.deleteMany({ where: { source: { startsWith: RUN } } });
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
      { date: "2026-12-15", source, calls: 5, estCostUsd: 0.075 },
      { date: "2026-12-14", source, calls: 1, estCostUsd: 0.015 },
    ]);
  });

  it("US-9 AC3: leaves out days before the range", async () => {
    const rows = await readUsage(db, DEC_15);
    expect(rows.some((r) => r.date === "2026-12-14")).toBe(false);
  });
});
