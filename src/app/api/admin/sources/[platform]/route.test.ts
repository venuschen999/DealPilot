import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireAdminForApi, setSourceEnabled } = vi.hoisted(() => ({
  requireAdminForApi: vi.fn(),
  setSourceEnabled: vi.fn(),
}));
vi.mock("@/lib/auth/guards", () => ({ requireAdminForApi }));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/db/admin", () => ({ setSourceEnabled }));

import { PATCH } from "./route";

const admin = { id: "a1", email: "admin@example.com", role: "ADMIN" };
const patch = (platform: string, body: unknown) =>
  PATCH(
    new Request(`http://localhost:3000/api/admin/sources/${platform}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ platform }) },
  );

beforeEach(() => {
  requireAdminForApi.mockReset().mockResolvedValue({ ok: true, user: admin });
  setSourceEnabled.mockReset().mockResolvedValue(undefined);
});

describe("PATCH /api/admin/sources/:platform", () => {
  it("US-9 AC1: a non-admin gets the guard's response and nothing changes", async () => {
    const forbidden = Response.json({ error: "Admins only" }, { status: 403 });
    requireAdminForApi.mockResolvedValue({ ok: false, response: forbidden });
    const res = await patch("TARGET", { enabled: false });
    expect(res.status).toBe(403);
    expect(setSourceEnabled).not.toHaveBeenCalled();
  });

  it("US-9 AC2: turns a platform off, recording the admin from the session", async () => {
    const res = await patch("TARGET", { enabled: false });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ platform: "TARGET", enabled: false });
    expect(setSourceEnabled).toHaveBeenCalledWith(
      {},
      "TARGET",
      false,
      "admin@example.com",
    );
  });

  it("US-9 AC2: a platform without a switch is a 404", async () => {
    for (const platform of ["OTHER", "target", "NOPE"]) {
      const res = await patch(platform, { enabled: true });
      expect(res.status).toBe(404);
    }
    expect(setSourceEnabled).not.toHaveBeenCalled();
  });

  it("US-9 AC2: a body without a boolean enabled is a 400", async () => {
    for (const body of [
      "not json",
      { enabled: "no" },
      {},
      { enabled: true, role: "ADMIN" },
    ]) {
      const res = await patch("TARGET", body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: "Send { enabled: true | false }",
      });
    }
    expect(setSourceEnabled).not.toHaveBeenCalled();
  });
});
