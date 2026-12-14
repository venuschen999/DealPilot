import { sessionUserId } from "@/lib/auth/api-session";
import { prisma } from "@/lib/db/prisma";
import { saveDefaultWeights } from "@/lib/db/user-weights";
import { handleSaveWeights } from "./handler";

export async function PATCH(request: Request) {
  return handleSaveWeights(request, {
    getUserId: sessionUserId,
    saveWeights: (userId, weights) =>
      saveDefaultWeights(prisma, userId, weights),
  });
}
