import { beforeEach, describe, expect, it, vi } from "vitest";

const { calls, requireUser, deleteAccount, signOut } = vi.hoisted(() => {
  const calls: string[] = [];
  return {
    calls,
    requireUser: vi.fn(async (path: string) => {
      calls.push(`requireUser ${path}`);
      return { id: "u1", email: "you@example.com" };
    }),
    deleteAccount: vi.fn(async (_db: unknown, id: string) => {
      calls.push(`deleteAccount ${id}`);
    }),
    signOut: vi.fn(async (opts: { redirect: boolean }) => {
      calls.push(`signOut redirect=${opts.redirect}`);
    }),
  };
});
vi.mock("@/lib/auth/guards", () => ({ requireUser }));
vi.mock("@/lib/db/account", () => ({ deleteAccount }));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/auth", () => ({ signOut }));

import { deleteAccountAction } from "./actions";

beforeEach(() => {
  calls.length = 0;
  vi.clearAllMocks();
});

describe("deleteAccountAction (#27 AC3)", () => {
  it("#27 AC3: checks the session, deletes that user's account, then signs out", async () => {
    await deleteAccountAction();
    // No server redirect: the browser does a full-page navigation instead,
    // so the hidden cached /account route (with the email) is dropped.
    expect(calls).toEqual([
      "requireUser /account",
      "deleteAccount u1",
      "signOut redirect=false",
    ]);
  });

  it("#27 AC3: a guest is sent to sign-in and nothing is deleted", async () => {
    const redirect = new Error("NEXT_REDIRECT");
    requireUser.mockRejectedValueOnce(redirect);
    await expect(deleteAccountAction()).rejects.toBe(redirect);
    expect(deleteAccount).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });
});
