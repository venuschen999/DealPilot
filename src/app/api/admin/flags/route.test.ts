import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireAdminForApi, listFlagGroups } = vi.hoisted(() => ({
  requireAdminForApi: vi.fn(),
  listFlagGroups: vi.fn(),
}));
vi.mock("@/lib/auth/guards", () => ({ requireAdminForApi }));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/db/flag-review", () => ({ listFlagGroups }));

import { GET } from "./route";

const admin = { id: "a1", email: "admin@example.com", role: "ADMIN" };

beforeEach(() => {
  requireAdminForApi.mockReset().mockResolvedValue({ ok: true, user: admin });
  listFlagGroups.mockReset().mockResolvedValue([{ id: "f1", reportCount: 2 }]);
});

describe("GET /api/admin/flags", () => {
  it("US-9 AC1: a non-admin gets the guard's response and nothing is read", async () => {
    const forbidden = Response.json({ error: "Admins only" }, { status: 403 });
    requireAdminForApi.mockResolvedValue({ ok: false, response: forbidden });
    const res = await GET();
    expect(res.status).toBe(403);
    expect(listFlagGroups).not.toHaveBeenCalled();
  });

  it("US-9 AC3: lists flagged matches grouped by listing and search", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ flags: [{ id: "f1", reportCount: 2 }] });
  });
});
