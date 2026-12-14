import { PrismaAdapter } from "@auth/prisma-adapter";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { Adapter } from "next-auth/adapters";

// Prisma's "record to delete does not exist".
const RECORD_NOT_FOUND = "P2025";

function isMissingRecord(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === RECORD_NOT_FOUND
  );
}

export function createAuthAdapter(prisma: PrismaClient): Adapter {
  const adapter = PrismaAdapter(prisma);
  return {
    ...adapter,
    // Auth.js's email callback deletes whatever session the browser's cookie
    // names before signing in. A stale cookie (row already deleted by
    // sign-out, expiry or cleanup) made that throw and sign-in fail with
    // error=Configuration. A row that is already gone is the goal, not an error.
    async deleteSession(sessionToken) {
      try {
        return await prisma.session.delete({ where: { sessionToken } });
      } catch (error) {
        if (isMissingRecord(error)) return null;
        throw error;
      }
    },
  };
}
