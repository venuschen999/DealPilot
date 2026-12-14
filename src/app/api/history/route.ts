import { sessionUserId } from "@/lib/auth/api-session";
import { prisma } from "@/lib/db/prisma";
import { listRecentSearches } from "@/lib/db/search-history";
import { handleGetHistory } from "./handler";

export async function GET(request: Request) {
  return handleGetHistory(request, {
    getUserId: sessionUserId,
    listSearches: (userId) => listRecentSearches(prisma, userId),
  });
}
