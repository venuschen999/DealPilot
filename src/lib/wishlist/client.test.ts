import { describe, expect, it, vi } from "vitest";
import { makeListing } from "../search/listing-fixture";
import { removeFromWishlist, saveToWishlist } from "./client";

const respond = (status: number, body?: unknown) =>
  vi.fn<(url: unknown, init?: RequestInit) => Promise<Response>>(
    async () =>
      new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
  );

const listing = makeListing({ id: "aura" });

describe("saveToWishlist", () => {
  it("US-7 AC1: posts the listing and the deal score, and returns the item id", async () => {
    const fetchImpl = respond(201, { id: "w1" });
    expect(await saveToWishlist(listing, 61, { fetchImpl })).toEqual({
      ok: true,
      id: "w1",
      created: true,
    });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/wishlist");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ listing, dealScore: 61 });
  });

  it("#20, #57: an already-saved listing (200) is a success, but not a new item", async () => {
    expect(
      await saveToWishlist(listing, 61, {
        fetchImpl: respond(200, { id: "w0" }),
      }),
    ).toEqual({ ok: true, id: "w0", created: false });
  });

  it("US-8: a 401 says the shopper must sign in again", async () => {
    expect(
      await saveToWishlist(listing, 61, {
        fetchImpl: respond(401, { error: "x" }),
      }),
    ).toEqual({ ok: false, reason: "signed-out" });
  });

  it("#20: other failures, bad bodies and network errors are plain failures", async () => {
    for (const fetchImpl of [
      respond(500, { error: "x" }),
      respond(201, { nope: true }),
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    ]) {
      expect(await saveToWishlist(listing, 61, { fetchImpl })).toEqual({
        ok: false,
        reason: "failed",
      });
    }
  });
});

describe("removeFromWishlist", () => {
  it("US-7: deletes the item by id; a 404 (already gone) also counts as removed", async () => {
    const fetchImpl = respond(204);
    expect(await removeFromWishlist("w1", { fetchImpl })).toBe(true);
    expect(fetchImpl.mock.calls[0][0]).toBe("/api/wishlist/w1");
    expect(fetchImpl.mock.calls[0][1]?.method).toBe("DELETE");
    expect(
      await removeFromWishlist("w1", {
        fetchImpl: respond(404, { error: "x" }),
      }),
    ).toBe(true);
  });

  it("#20: escapes the id and reports other failures", async () => {
    const fetchImpl = respond(500, { error: "x" });
    expect(await removeFromWishlist("a/b", { fetchImpl })).toBe(false);
    expect(fetchImpl.mock.calls[0][0]).toBe("/api/wishlist/a%2Fb");
  });
});
