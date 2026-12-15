import { sessionUserId } from "@/lib/auth/api-session";
import { enabledPlatforms } from "@/lib/admin/sources";
import {
  readSourceConfig,
  recordSearchStat,
  recordUsage,
} from "@/lib/db/admin";
import { readOverrides } from "@/lib/db/flag-review";
import { prisma } from "@/lib/db/prisma";
import { recordSearch } from "@/lib/db/search-history";
import { refreshPrices } from "@/lib/db/wishlist";
import {
  createPrismaRateLimiter,
  createPrismaSearchCache,
} from "@/lib/search/prisma-stores";
import { estimateCostUsd } from "@/lib/usage/cost";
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
    refreshSavedPrices: async (userId, listings) => {
      await refreshPrices(prisma, userId, listings);
    },
    enabledPlatforms: async () =>
      enabledPlatforms(await readSourceConfig(prisma)),
    recordUsage: (source, calls, day, timeouts) =>
      recordUsage(prisma, {
        source,
        day,
        calls,
        estCostUsd: estimateCostUsd(source, calls),
        timeouts,
      }),
    recordSearchStat: (cached, day) =>
      recordSearchStat(prisma, { day, cached }),
    readOverrides: (urls) => readOverrides(prisma, urls),
    now: () => new Date(),
  });
}
