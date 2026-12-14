import { beforeEach, describe, expect, it, vi } from "vitest";
import fixture from "../../../../tests/fixtures/search/headphones-results.json";
import { searchListings } from "@/lib/search/client";
import { searchRequestSchema } from "../search/schema";
import { searchHash } from "@/lib/search/query-hash";

const { requireUserForApi, createMatchFlag } = vi.hoisted(() => ({
  requireUserForApi: vi.fn(),
  createMatchFlag: vi.fn(),
}));
vi.mock("@/lib/auth/guards", () => ({ requireUserForApi }));
vi.mock("@/lib/db/match-flags", () => ({ createMatchFlag }));

import { POST } from "./route";

const shopper = { id: "user-1", email: "you@example.com", role: "SHOPPER" };
const listing = fixture.listings[4];
const body = {
  listing,
  query: "Wireless  Headphones",
  attributes: { budget: 200 },
  reason: "DIFFERENT_PRODUCT",
  note: "This is the on-ear model",
};

const post = (payload: unknown) =>
  POST(
    new Request("http://localhost:3000/api/flags", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    }),
  );

beforeEach(() => {
  requireUserForApi.mockReset().mockResolvedValue(shopper);
  createMatchFlag
    .mockReset()
    .mockResolvedValue({ id: "flag-1", status: "OPEN", created: true });
});

describe("POST /api/flags", () => {
  it("US-2 AC4: returns 401 { error } for a guest and stores nothing", async () => {
    requireUserForApi.mockResolvedValue(null);
    const res = await post(body);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Sign in to report a listing" });
    expect(createMatchFlag).not.toHaveBeenCalled();
  });

  it("US-2 AC4: returns 400 { error } for a body that is not JSON", async () => {
    const res = await post("{not json");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Invalid JSON body" });
    expect(createMatchFlag).not.toHaveBeenCalled();
  });

  it("US-2 AC4: returns 400 { error } for an invalid reason or missing listing", async () => {
    for (const bad of [
      { ...body, reason: "SPAM" },
      { ...body, listing: undefined },
      { ...body, note: "x".repeat(501) },
    ]) {
      const res = await post(bad);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "Invalid report" });
    }
    expect(createMatchFlag).not.toHaveBeenCalled();
  });

  it("returns 413 { error } for a body over 16 KB without parsing it", async () => {
    const res = await post({ ...body, padding: "x".repeat(17 * 1024) });
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "Report is too large" });
    expect(createMatchFlag).not.toHaveBeenCalled();
  });

  it("US-2 AC4: stores the listing snapshot, query and attributes with userId from the session and a server-computed queryHash", async () => {
    const res = await post({
      ...body,
      userId: "attacker",
      queryHash: "client-value",
    });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: "flag-1", status: "OPEN" });
    expect(createMatchFlag).toHaveBeenCalledWith({
      userId: "user-1",
      listing,
      query: "Wireless Headphones",
      queryHash: searchHash(["wireless headphones"]),
      attributes: { budget: 200 },
      reason: "DIFFERENT_PRODUCT",
      note: "This is the on-ear model",
    });
  });

  it("US-2 AC4: answers 200 with the existing flag for a repeat report", async () => {
    createMatchFlag.mockResolvedValue({
      id: "flag-1",
      status: "OPEN",
      created: false,
    });
    const res = await post(body);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "flag-1", status: "OPEN" });
  });
});

// The flag must carry the id of the search the Results page actually ran, so
// #24 can match it to POST /api/search's `queries` when applying an override.
describe("POST /api/flags — search id contract with /api/search (#24)", () => {
  beforeEach(() => {
    requireUserForApi.mockResolvedValue(shopper);
    createMatchFlag.mockResolvedValue({
      id: "f",
      status: "OPEN",
      created: true,
    });
  });

  it("US-9 AC3: stores searchHash of the exact queries the Results client sent to /api/search", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async () => new Response("{}", { status: 500 }),
    );
    await searchListings(body.query, { fetchImpl });
    const init = fetchImpl.mock.calls[0]?.[1];
    const sent = JSON.parse(String(init?.body)) as { queries: string[] };

    await post(body);

    expect(createMatchFlag).toHaveBeenCalledWith(
      expect.objectContaining({ queryHash: searchHash(sent.queries) }),
    );
  });
});

describe("POST /api/flags — queries field (#16 contract)", () => {
  beforeEach(() => {
    requireUserForApi.mockResolvedValue(shopper);
    createMatchFlag.mockResolvedValue({
      id: "f",
      status: "OPEN",
      created: true,
    });
  });

  it("US-9 AC3: with queries, stores searchHash of exactly what /api/search gets for that array", async () => {
    const queries = ["  Sony WH-1000XM5 ", "wireless headphones"];
    const res = await post({ ...body, queries });
    expect(res.status).toBe(201);
    const searchGets = searchRequestSchema.parse({ queries }).queries;
    expect(createMatchFlag).toHaveBeenCalledWith(
      expect.objectContaining({
        query: "Wireless Headphones",
        queryHash: searchHash(searchGets),
      }),
    );
  });

  it("US-9 AC3: without queries, the id is unchanged from searchHash([query])", async () => {
    await post(body);
    expect(createMatchFlag).toHaveBeenCalledWith(
      expect.objectContaining({
        queryHash:
          "cb824d4a97e59b3245f646cf7a6992a99d49c1851caaf441794aa96cea3703b9",
      }),
    );
  });

  it("returns 400 { error } for invalid queries without storing anything", async () => {
    for (const queries of [[], ["a", "b", "c", "d"], ["  "], "q"]) {
      const res = await post({ ...body, queries });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "Invalid report" });
    }
    expect(createMatchFlag).not.toHaveBeenCalled();
  });
});

describe("POST /api/flags — early size check (#22 review 5)", () => {
  it("returns 413 from Content-Length before reading the body", async () => {
    const request = new Request("http://localhost:3000/api/flags", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": "20000",
      },
      body: JSON.stringify(body),
    });
    const text = vi.spyOn(request, "text");
    const res = await POST(request);
    expect(res.status).toBe(413);
    expect(text).not.toHaveBeenCalled();
  });
});
