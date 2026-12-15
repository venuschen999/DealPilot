import { anthropicClient } from "@/lib/ai/client";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { createPrismaRateLimiter } from "@/lib/search/prisma-stores";
import { handleExplain } from "./handler";

export async function POST(request: Request) {
  return handleExplain(request, {
    client: anthropicClient(),
    limiter: createPrismaRateLimiter(prisma),
    getUserId: async () => (await getSession())?.user?.id ?? null,
    now: () => new Date(),
  });
}
