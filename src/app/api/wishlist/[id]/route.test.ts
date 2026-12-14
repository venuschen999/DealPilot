import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireUserForApi, removeItem } = vi.hoisted(() => ({
  requireUserForApi: vi.fn(),
  removeItem: vi.fn(),
}));
vi.mock("@/lib/auth/guards", () => ({ requireUserForApi }));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/db/wishlist", () => ({ removeItem }));

import { DELETE } from "./route";

const del = (id: string) =>
  DELETE(
    new Request(`http://localhost:3000/api/wishlist/${id}`, {
      method: "DELETE",
    }),
    { params: Promise.resolve({ id }) },
  );

beforeEach(() => {
  requireUserForApi
    .mockReset()
    .mockResolvedValue({ id: "user-1", email: "you@example.com" });
  removeItem.mockReset().mockResolvedValue(true);
});

describe("DELETE /api/wishlist/:id", () => {
  it("US-7 AC3: a guest gets 401 and nothing is removed", async () => {
    requireUserForApi.mockResolvedValue(null);
    const res = await del("w1");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: "Sign in to change your wishlist",
    });
    expect(removeItem).not.toHaveBeenCalled();
  });

  it("US-7 AC3: removes the session user's own item with 204", async () => {
    const res = await del("w1");
    expect(res.status).toBe(204);
    expect(removeItem).toHaveBeenCalledWith({}, "user-1", "w1");
  });

  it("US-7 AC3: another shopper's item (or a missing one) is a 404 that reveals nothing", async () => {
    removeItem.mockResolvedValue(false);
    const res = await del("someone-elses-item");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });

  it("CLAUDE.md A03: an implausible id is a 404 without a database call", async () => {
    const res = await del("x".repeat(200));
    expect(res.status).toBe(404);
    expect(removeItem).not.toHaveBeenCalled();
  });
});
