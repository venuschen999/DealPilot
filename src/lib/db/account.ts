import type { PrismaClient } from "@prisma/client";

// PRD Privacy: "users can delete their account" (#27 AC3). The user row
// cascades to sessions, accounts, wishlist, history and flags (schema.prisma).
// Sign-in tokens (keyed by email) and rate-limit counters (keyed by
// "[route:]user:<id>") have no foreign key, so they are removed here too.
// Admin audit fields (ListingOverride.createdBy, SourceConfig.updatedBy) stay.
export async function deleteAccount(
  db: PrismaClient,
  userId: string,
): Promise<void> {
  await db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (!user) return; // already gone: nothing left to delete
    await tx.verificationToken.deleteMany({
      where: { identifier: user.email },
    });
    await tx.rateLimit.deleteMany({
      where: { key: { endsWith: `user:${userId}` } },
    });
    await tx.user.delete({ where: { id: userId } });
  });
}
