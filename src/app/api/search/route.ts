import { sessionUserId } from "@/lib/auth/api-session";
import { prisma } from "@/lib/db/prisma";
import { recordSearch } from "@/lib/db/search-history";
import {
  createPrismaRateLimiter,
  createPrismaSearchCache,
} from "@/lib/search/prisma-stores";
import { handleSearch } from "./handler";
import { configuredSources } from "./sources";

export async function POST(request: Request) {
  return handleSearch(request, {
    sources: configuredSources(process.env),
    cache: createPrismaSearchCache(prisma),
    limiter: createPrismaRateLimiter(prisma),
    getUserId: sessionUserId,
    recordSearch: (userId, query) =>
      recordSearch(prisma, userId, { query, now: new Date() }),
    now: () => new Date(),
  });
}
