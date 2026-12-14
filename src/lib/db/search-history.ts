import type { Prisma, PrismaClient } from "@prisma/client";

// PRD privacy: store only the last 10 searches.
export const HISTORY_LIMIT = 10;

const NEWEST_FIRST = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.SearchHistoryOrderByWithRelationInput[];

type Entry = { query: string; attributes?: Prisma.InputJsonObject; now: Date };

// docs/plans/21-weights-history.md: one row per (user, query); a repeat moves
// it to the top. One transaction: lock the user row so concurrent searches by
// the same user run one at a time, upsert, then delete beyond the newest 10.
export async function recordSearch(
  db: PrismaClient,
  userId: string,
  { query, attributes = {}, now }: Entry,
): Promise<void> {
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { updatedAt: now } });
    await tx.searchHistory.upsert({
      where: { userId_query: { userId, query } },
      create: { userId, query, attributes, createdAt: now },
      update: { attributes, createdAt: now },
    });
    const keep = await tx.searchHistory.findMany({
      where: { userId },
      orderBy: NEWEST_FIRST,
      take: HISTORY_LIMIT,
      select: { id: true },
    });
    await tx.searchHistory.deleteMany({
      where: { userId, id: { notIn: keep.map((r) => r.id) } },
    });
  });
}

export async function listRecentSearches(db: PrismaClient, userId: string) {
  return db.searchHistory.findMany({
    where: { userId },
    orderBy: NEWEST_FIRST,
    take: HISTORY_LIMIT,
    select: { id: true, query: true, attributes: true, createdAt: true },
  });
}
