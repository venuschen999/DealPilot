import { PrismaAdapter } from "@auth/prisma-adapter";
import type { PrismaClient } from "@prisma/client";
import type { Adapter } from "next-auth/adapters";

export function createAuthAdapter(prisma: PrismaClient): Adapter {
  return PrismaAdapter(prisma);
}
