import type { PrismaClient } from "@prisma/client";
import type { Weights } from "@/lib/ranking/score";
import { parseWeights } from "@/lib/ranking/weights";

// US-4 AC3. null when nothing is saved or the stored JSON no longer parses,
// so Results falls back to 30/45/25 instead of failing.
export async function loadDefaultWeights(
  db: PrismaClient,
  userId: string,
): Promise<Weights | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { defaultWeights: true },
  });
  return parseWeights(user?.defaultWeights ?? null);
}

export async function saveDefaultWeights(
  db: PrismaClient,
  userId: string,
  weights: Weights,
): Promise<void> {
  // Copy the three keys so nothing else can reach the JSON column.
  const { price, quality, popularity } = weights;
  await db.user.update({
    where: { id: userId },
    data: { defaultWeights: { price, quality, popularity } },
  });
}
