import { describe, expect, it, vi } from "vitest";
import { DEFAULT_WEIGHTS } from "../ranking/score";
import { makeListing } from "../search/listing-fixture";
import { requestExplanations } from "./explain-client";

const BODY = {
  listings: [makeListing({ id: "a" }), makeListing({ id: "b" })],
  weights: DEFAULT_WEIGHTS,
  budget: 200,
  explainIds: ["a", "b"],
};

const RESPONSE = {
  cards: [{ id: "a", text: "Quality leads.", source: "model" }],
  summary: null,
  source: "model",
};

const respond = (body: unknown, status = 200) =>
  vi.fn<(url: unknown, init?: RequestInit) => Promise<Response>>(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
  );

describe("requestExplanations", () => {
  it("US-6 AC1: posts the listings, weights and ids as JSON to /api/explain", async () => {
    const fetchImpl = respond(RESPONSE);
    expect(await requestExplanations(BODY, { fetchImpl })).toEqual(RESPONSE);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/explain");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(BODY);
  });

  it("#18 AC3: any failure means templates (null), never an error", async () => {
    expect(
      await requestExplanations(BODY, {
        fetchImpl: respond({ error: "x" }, 429),
      }),
    ).toBeNull();
    expect(
      await requestExplanations(BODY, {
        fetchImpl: respond({ cards: "nope" }),
      }),
    ).toBeNull();
    const offline = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await requestExplanations(BODY, { fetchImpl: offline })).toBeNull();
  });

  it("passes the abort signal through", async () => {
    const fetchImpl = respond(RESPONSE);
    const controller = new AbortController();
    await requestExplanations(BODY, { fetchImpl, signal: controller.signal });
    expect(fetchImpl.mock.calls[0][1]?.signal).toBe(controller.signal);
  });
});
