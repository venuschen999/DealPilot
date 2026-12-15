import type { Prisma, PrismaClient } from "@prisma/client";
import {
  RATE_LIMIT_MAX,
  type RateLimiter,
  decide,
  windowStart,
} from "./rate-limit";
import type { SearchCacheStore } from "./search-listings";

export function createPrismaSearchCache(db: PrismaClient): SearchCacheStore {
  return {
    async get(queryHash) {
      const row = await db.searchCache.findUnique({ where: { queryHash } });
      return row && { payload: row.payload, expiresAt: row.expiresAt };
    },
    async set(queryHash, listings, expiresAt) {
      // Listing holds only JSON-safe values (see listingSchema).
      const payload = listings as Prisma.InputJsonValue;
      await db.searchCache.upsert({
        where: { queryHash },
        create: { queryHash, payload, expiresAt },
        update: { payload, expiresAt },
      });
    },
  };
}

export function createPrismaRateLimiter(
  db: PrismaClient,
  max = RATE_LIMIT_MAX,
): RateLimiter {
  return {
    async hit(key, now) {
      const start = windowStart(now);
      const id = { key, windowStart: start };
      const { count } = await db.rateLimit.upsert({
        where: { key_windowStart: id },
        create: { ...id, count: 1 },
        update: { count: { increment: 1 } },
      });
      // Older windows for this key can never matter again.
      await db.rateLimit.deleteMany({
        where: { key, windowStart: { lt: start } },
      });
      return decide(count, now, max);
    },
  };
}
