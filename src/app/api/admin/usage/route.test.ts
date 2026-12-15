import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requireAdminForApi, readUsage } = vi.hoisted(() => ({
  requireAdminForApi: vi.fn(),
  readUsage: vi.fn(),
}));
vi.mock("@/lib/auth/guards", () => ({ requireAdminForApi }));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/db/admin", () => ({ readUsage }));

import { GET } from "./route";

const admin = { id: "a1", email: "admin@example.com", role: "ADMIN" };
const get = (query = "") =>
  GET(new Request(`http://localhost:3000/api/admin/usage${query}`));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-14T12:00:00Z") });
  requireAdminForApi.mockReset().mockResolvedValue({ ok: true, user: admin });
  readUsage.mockReset().mockResolvedValue([
    {
      date: "2026-12-14",
      source: "google-shopping",
      calls: 4,
      estCostUsd: 0.06,
    },
    {
      date: "2026-12-13",
      source: "google-shopping",
      calls: 2,
      estCostUsd: 0.03,
    },
  ]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/admin/usage", () => {
  it("US-9 AC1: a non-admin gets the guard's response and nothing is read", async () => {
    const forbidden = Response.json({ error: "Admins only" }, { status: 403 });
    requireAdminForApi.mockResolvedValue({ ok: false, response: forbidden });
    const res = await get();
    expect(res.status).toBe(403);
    expect(readUsage).not.toHaveBeenCalled();
  });

  it("US-9 AC3: returns calls and cost per source per day for the last 7 days, with totals", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      usage: [
        {
          date: "2026-12-14",
          source: "google-shopping",
          calls: 4,
          estCostUsd: 0.06,
        },
        {
          date: "2026-12-13",
          source: "google-shopping",
          calls: 2,
          estCostUsd: 0.03,
        },
      ],
      totals: { calls: 6, estCostUsd: 0.75 },
    });
    expect(readUsage).toHaveBeenCalledWith(
      {},
      new Date("2026-12-08T00:00:00Z"),
    );
  });

  it("US-9 AC3: days=30 widens the range", async () => {
    await get("?days=30");
    expect(readUsage).toHaveBeenCalledWith(
      {},
      new Date("2026-11-15T00:00:00Z"),
    );
  });

  it("US-9 AC3: any other range is a 400", async () => {
    const res = await get("?days=365");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "days must be 7 or 30" });
    expect(readUsage).not.toHaveBeenCalled();
  });
});
