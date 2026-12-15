import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeListing } from "./listing-fixture";
import {
  createPrismaRateLimiter,
  createPrismaSearchCache,
} from "./prisma-stores";
import { RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS } from "./rate-limit";

// These tests write rows, so they only run against a database whose name ends
// in "_test" (CI's throwaway dealpilot_test, or a local one). Prisma would
// otherwise fall back to .env and hit the dev database.
const url = process.env.DATABASE_URL;
const isTestDb = !!url && new URL(url).pathname.endsWith("_test");

const RUN = `t${Date.now()}`;
const T0 = new Date(Date.UTC(2026, 11, 13, 12, 0, 0));

describe.skipIf(!isTestDb)("Prisma search stores (test database)", () => {
  let db: PrismaClient;

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url });
  });

  afterAll(async () => {
    await db.searchCache.deleteMany({
      where: { queryHash: { startsWith: RUN } },
    });
    await db.rateLimit.deleteMany({ where: { key: { startsWith: RUN } } });
    await db.$disconnect();
  });

  it("US-2 AC3: stores a search payload and reads it back with its expiry", async () => {
    const cache = createPrismaSearchCache(db);
    const expiresAt = new Date(T0.getTime() + 30 * 60 * 1000);
    const payload = [makeListing({ id: "a" }), makeListing({ id: "b" })];
    await cache.set(`${RUN}-1`, payload, expiresAt);
    expect(await cache.get(`${RUN}-1`)).toEqual({ payload, expiresAt });
  });

  it("US-2 AC3: writing the same search again replaces the payload and expiry", async () => {
    const cache = createPrismaSearchCache(db);
    await cache.set(`${RUN}-2`, [makeListing({ id: "old" })], T0);
    const later = new Date(T0.getTime() + 1000);
    await cache.set(`${RUN}-2`, [makeListing({ id: "new" })], later);
    expect(await cache.get(`${RUN}-2`)).toEqual({
      payload: [makeListing({ id: "new" })],
      expiresAt: later,
    });
  });

  it("US-2 AC3: an unknown search is a miss", async () => {
    expect(await createPrismaSearchCache(db).get(`${RUN}-none`)).toBeNull();
  });

  it("US-2 AC4: counts concurrent searches atomically and blocks past 20", async () => {
    const limiter = createPrismaRateLimiter(db);
    const decisions = await Promise.all(
      Array.from({ length: RATE_LIMIT_MAX + 5 }, () =>
        limiter.hit(`${RUN}-ip`, T0),
      ),
    );
    expect(decisions.filter((d) => d.allowed)).toHaveLength(RATE_LIMIT_MAX);
  });

  it("US-2 AC4: a new window starts a new count and drops the key's old windows", async () => {
    const limiter = createPrismaRateLimiter(db);
    const key = `${RUN}-reset`;
    for (let i = 0; i <= RATE_LIMIT_MAX; i++) await limiter.hit(key, T0);
    const next = new Date(T0.getTime() + RATE_LIMIT_WINDOW_MS);
    expect((await limiter.hit(key, next)).allowed).toBe(true);
    expect(await db.rateLimit.count({ where: { key } })).toBe(1);
  });

  it("#56: honours a custom max per window", async () => {
    const limiter = createPrismaRateLimiter(db, 5);
    const key = `${RUN}-link`;
    for (let i = 0; i < 5; i++) {
      expect((await limiter.hit(key, T0)).allowed).toBe(true);
    }
    expect((await limiter.hit(key, T0)).allowed).toBe(false);
  });
});
