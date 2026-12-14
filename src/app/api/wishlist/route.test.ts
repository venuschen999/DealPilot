import { beforeEach, describe, expect, it, vi } from "vitest";
import fixture from "../../../../tests/fixtures/search/headphones-results.json";

const { requireUserForApi, saveItem, listItems } = vi.hoisted(() => ({
  requireUserForApi: vi.fn(),
  saveItem: vi.fn(),
  listItems: vi.fn(),
}));
vi.mock("@/lib/auth/guards", () => ({ requireUserForApi }));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/db/wishlist", () => ({ saveItem, listItems }));

import { GET, POST } from "./route";

const shopper = { id: "user-1", email: "you@example.com", role: "SHOPPER" };
const listing = fixture.listings[0];

const post = (payload: unknown, headers: HeadersInit = {}) =>
  POST(
    new Request("http://localhost:3000/api/wishlist", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    }),
  );

beforeEach(() => {
  requireUserForApi.mockReset().mockResolvedValue(shopper);
  saveItem.mockReset().mockResolvedValue({ id: "w1", created: true });
  listItems.mockReset().mockResolvedValue([]);
});

describe("GET /api/wishlist", () => {
  it("US-7 AC3: a guest gets 401 and nothing is read", async () => {
    requireUserForApi.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Sign in to see your wishlist" });
    expect(listItems).not.toHaveBeenCalled();
  });

  it("US-7 AC3: lists only the session user's items", async () => {
    listItems.mockResolvedValue([{ id: "w1", title: "AuraSound Q45" }]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      items: [{ id: "w1", title: "AuraSound Q45" }],
    });
    expect(listItems).toHaveBeenCalledWith({}, "user-1");
  });
});

describe("POST /api/wishlist", () => {
  it("US-7 AC1: a guest gets 401 and nothing is saved", async () => {
    requireUserForApi.mockResolvedValue(null);
    const res = await post({ listing });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Sign in to save a listing" });
    expect(saveItem).not.toHaveBeenCalled();
  });

  it("US-7 AC1: saves for the session user and answers 201 { id }", async () => {
    const res = await post({ listing, dealScore: 61, userId: "someone-else" });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: "w1" });
    const [, userId, item] = saveItem.mock.calls[0];
    expect(userId).toBe("user-1");
    expect(item.listing.url).toBe(listing.url);
    expect(item.dealScore).toBe(61);
    expect(item.now).toBeInstanceOf(Date);
  });

  it("#20 AC3: saving an already-saved URL answers 200 with the existing id", async () => {
    saveItem.mockResolvedValue({ id: "w0", created: false });
    const res = await post({ listing });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "w0" });
  });

  it("CLAUDE.md A03: 400 for a body that isn't JSON or isn't a valid listing", async () => {
    for (const bad of [
      "{oops",
      { listing: { ...listing, url: "http://x.com" } },
      {},
    ]) {
      const res = await post(bad);
      expect(res.status).toBe(400);
      expect(typeof (await res.json()).error).toBe("string");
    }
    expect(saveItem).not.toHaveBeenCalled();
  });

  it("CLAUDE.md A03: 413 for an oversized body, by header or by length", async () => {
    expect(
      (await post({ listing }, { "content-length": "999999" })).status,
    ).toBe(413);
    const huge = { listing: { ...listing, title: "x".repeat(20_000) } };
    expect((await post(huge)).status).toBe(413);
    expect(saveItem).not.toHaveBeenCalled();
  });
});
