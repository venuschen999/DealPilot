import Anthropic from "@anthropic-ai/sdk";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { createPrismaRateLimiter } from "@/lib/search/prisma-stores";
import { handleExtract } from "./handler";

// The key is read here, on the server, and never sent to the browser. Without
// it the route still answers, from the template fallback.
function anthropicClient(): Anthropic | null {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  return apiKey ? new Anthropic({ apiKey }) : null;
}

export async function POST(request: Request) {
  return handleExtract(request, {
    client: anthropicClient(),
    limiter: createPrismaRateLimiter(prisma),
    getUserId: async () => (await getSession())?.user?.id ?? null,
    now: () => new Date(),
  });
}
