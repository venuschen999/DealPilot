import { describe, expect, it, vi } from "vitest";
import fixture from "../../../tests/fixtures/search/headphones-results.json";
import { listingSchema } from "../sources/types";
import { reportListing } from "./client";

const report = {
  listing: listingSchema.parse(fixture.listings[0]),
  query: "wireless headphones",
  attributes: {},
  reason: "WRONG_PRICE" as const,
  note: "",
};

const respond = (status: number, body: unknown = {}) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("reportListing", () => {
  it("US-2 AC4: POSTs the report as JSON to /api/flags", async () => {
    const fetchImpl = respond(201, { id: "f1", status: "OPEN" });
    await reportListing(report, { fetchImpl });
    expect(fetchImpl).toHaveBeenCalledWith("/api/flags", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(report),
    });
  });

  it.each([201, 200])(
    "US-2 AC4: a %s response is a stored report",
    async (status) => {
      const result = await reportListing(report, {
        fetchImpl: respond(status, { id: "f1", status: "OPEN" }),
      });
      expect(result).toEqual({ ok: true });
    },
  );

  it.each([
    [401, "unauthenticated"],
    [400, "invalid"],
    [413, "invalid"],
    [500, "unavailable"],
    [503, "unavailable"],
  ] as const)("maps HTTP %s to %s", async (status, error) => {
    const result = await reportListing(report, { fetchImpl: respond(status) });
    expect(result).toEqual({ ok: false, error });
  });

  it("treats a network failure as unavailable so the shopper can retry", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await reportListing(report, { fetchImpl })).toEqual({
      ok: false,
      error: "unavailable",
    });
  });
});
