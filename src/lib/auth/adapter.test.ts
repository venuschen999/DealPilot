import { Prisma, type PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { createAuthAdapter } from "./adapter";

function knownError(code: string) {
  return new Prisma.PrismaClientKnownRequestError("database error", {
    code,
    clientVersion: Prisma.prismaVersion.client,
  });
}

// Only the delegate the adapter touches; the rest of the client is unused.
function fakePrisma(remove: () => Promise<unknown>) {
  const session = { delete: vi.fn(remove) };
  return { prisma: { session } as unknown as PrismaClient, session };
}

describe("US-8 #38: sign-in after a stale session cookie", () => {
  it("US-8 #38: deleteSession resolves null when the session row is already gone", async () => {
    // Auth.js's email callback deletes the session named by the browser's
    // cookie before it signs in. If that row no longer exists (signed out,
    // expired or removed), Prisma throws P2025, and sign-in failed with
    // error=Configuration.
    const { prisma } = fakePrisma(() => Promise.reject(knownError("P2025")));
    const adapter = createAuthAdapter(prisma);

    await expect(adapter.deleteSession?.("stale-token")).resolves.toBeNull();
  });

  it("US-8 #38: deleteSession still deletes an existing session row", async () => {
    const row = {
      sessionToken: "live-token",
      userId: "u1",
      expires: new Date(),
    };
    const { prisma, session } = fakePrisma(() => Promise.resolve(row));
    const adapter = createAuthAdapter(prisma);

    await expect(adapter.deleteSession?.("live-token")).resolves.toEqual(row);
    expect(session.delete).toHaveBeenCalledWith({
      where: { sessionToken: "live-token" },
    });
  });

  it("US-8 #38: deleteSession rethrows other database errors", async () => {
    const outage = knownError("P1001");
    const { prisma } = fakePrisma(() => Promise.reject(outage));
    const adapter = createAuthAdapter(prisma);

    await expect(adapter.deleteSession?.("any-token")).rejects.toBe(outage);
  });
});
