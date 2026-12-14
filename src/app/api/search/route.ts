import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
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
    getUserId: async () => (await getSession())?.user?.id ?? null,
    now: () => new Date(),
  });
}
