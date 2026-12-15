import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeListing } from "@/lib/search/listing-fixture";

const { requireAdminForApi, getFlagReview, resolveFlagGroup, reopenFlagGroup } =
  vi.hoisted(() => ({
    requireAdminForApi: vi.fn(),
    getFlagReview: vi.fn(),
    resolveFlagGroup: vi.fn(),
    reopenFlagGroup: vi.fn(),
  }));
vi.mock("@/lib/auth/guards", () => ({ requireAdminForApi }));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/db/flag-review", () => ({
  getFlagReview,
  resolveFlagGroup,
  reopenFlagGroup,
}));

import { GET, PATCH } from "./route";

const admin = { id: "a1", email: "admin@example.com", role: "ADMIN" };
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const patch = (id: string, body: unknown) =>
  PATCH(
    new Request(`http://localhost:3000/api/admin/flags/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    ctx(id),
  );
const get = (id: string) =>
  GET(new Request(`http://localhost:3000/api/admin/flags/${id}`), ctx(id));

const listing = makeListing({
  title: "AuraSound Q45 Silver",
  brand: "AuraSound",
});
const review = {
  id: "f1",
  status: "OPEN",
  query: "black headphones",
  listing,
  attributes: { color: "Black" },
  reports: [],
};

beforeEach(() => {
  requireAdminForApi.mockReset().mockResolvedValue({ ok: true, user: admin });
  getFlagReview.mockReset().mockResolvedValue(review);
  resolveFlagGroup.mockReset().mockResolvedValue("resolved");
  reopenFlagGroup.mockReset().mockResolvedValue("reopened");
});

describe("GET /api/admin/flags/:id", () => {
  it("US-9 AC1: a non-admin gets the guard's response", async () => {
    const forbidden = Response.json({ error: "Admins only" }, { status: 403 });
    requireAdminForApi.mockResolvedValue({ ok: false, response: forbidden });
    expect((await get("f1")).status).toBe(403);
    expect(getFlagReview).not.toHaveBeenCalled();
  });

  it("US-9 AC3: returns the flag with its attribute comparison", async () => {
    const body = await (await get("f1")).json();
    expect(body.flag.id).toBe("f1");
    expect(body.comparison).toEqual({
      rows: [
        {
          label: "Color",
          searched: "Black",
          fromListing: "Not in listing title",
          result: "MISMATCH",
        },
      ],
      summary: "Color from the search doesn't appear in the listing.",
    });
  });

  it("US-9 AC3: an unknown id is a 404", async () => {
    getFlagReview.mockResolvedValue(null);
    expect((await get("nope")).status).toBe(404);
  });
});

describe("PATCH /api/admin/flags/:id", () => {
  it("US-9 AC1: a non-admin gets the guard's response and nothing changes", async () => {
    const forbidden = Response.json({ error: "Admins only" }, { status: 403 });
    requireAdminForApi.mockResolvedValue({ ok: false, response: forbidden });
    expect((await patch("f1", { action: "DISMISSED" })).status).toBe(403);
    expect(resolveFlagGroup).not.toHaveBeenCalled();
  });

  it("US-9 AC3: resolves with the decision, note and admin from the session", async () => {
    const res = await patch("f1", {
      action: "BLOCK_EVERYWHERE",
      adminNote: "  Counterfeit  ",
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      id: "f1",
      status: "RESOLVED",
      resolution: "BLOCK_EVERYWHERE",
    });
    expect(resolveFlagGroup).toHaveBeenCalledWith({}, "f1", {
      action: "BLOCK_EVERYWHERE",
      adminNote: "Counterfeit",
      admin: "admin@example.com",
    });
  });

  it("US-9 AC3: a blank note is stored as none", async () => {
    await patch("f1", { action: "DISMISSED", adminNote: "   " });
    expect(resolveFlagGroup.mock.calls[0][2].adminNote).toBeNull();
  });

  it("US-9 AC3: reopens a resolved flag", async () => {
    const res = await patch("f1", { action: "REOPEN" });
    expect(await res.json()).toEqual({
      id: "f1",
      status: "OPEN",
      resolution: null,
    });
    expect(reopenFlagGroup).toHaveBeenCalledWith({}, "f1");
  });

  it("US-9 AC3: resolving a resolved flag, or reopening an open one, is a 409", async () => {
    resolveFlagGroup.mockResolvedValue("already-resolved");
    expect((await patch("f1", { action: "DISMISSED" })).status).toBe(409);
    reopenFlagGroup.mockResolvedValue("not-resolved");
    expect((await patch("f1", { action: "REOPEN" })).status).toBe(409);
  });

  it("US-9 AC3: an unknown id is a 404", async () => {
    resolveFlagGroup.mockResolvedValue("not-found");
    expect((await patch("nope", { action: "DISMISSED" })).status).toBe(404);
    reopenFlagGroup.mockResolvedValue("not-found");
    expect((await patch("nope", { action: "REOPEN" })).status).toBe(404);
  });

  it("US-9 AC3: an invalid body is a 400", async () => {
    for (const body of [
      "not json",
      {},
      { action: "DELETE" },
      { action: "DISMISSED", adminNote: "x".repeat(501) },
      { action: "DISMISSED", resolvedBy: "someone" },
    ]) {
      const res = await patch("f1", body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "Choose a decision" });
    }
    expect(resolveFlagGroup).not.toHaveBeenCalled();
  });

  it("US-9 AC3: a decision that would undo another group's override is a 409", async () => {
    resolveFlagGroup.mockResolvedValue("conflict");
    const res = await patch("f1", { action: "RELABEL_SIMILAR" });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error:
        "Another decision already applies to this listing in this search. Reopen that flag first.",
    });
  });

  it("US-9 AC3: says so when the listing snapshot can't be shown", async () => {
    getFlagReview.mockResolvedValue({ ...review, listing: null });
    const body = await (await get("f1")).json();
    expect(body.comparison).toEqual({
      rows: [],
      summary: "The listing snapshot can't be shown, so nothing was compared.",
    });
  });
});
