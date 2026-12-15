import { describe, expect, it, vi } from "vitest";
import valid from "../../../../tests/fixtures/anthropic/explain-valid.json";
import { ok, replay } from "@/lib/ai/replay-fixture";
import { DEFAULT_WEIGHTS } from "@/lib/ranking/score";
import { makeListing } from "@/lib/search/listing-fixture";
import {
  RATE_LIMIT_MAX,
  createMemoryRateLimiter,
} from "@/lib/search/rate-limit";
import { type ExplainDeps, handleExplain } from "./handler";

const a = makeListing({
  id: "a",
  title: "Studio Cans A",
  price: 149,
  rating: 4.7,
  reviewCount: 850,
});
const b = makeListing({
  id: "b",
  title: "Budget Buds B",
  platform: "WALMART",
  price: 99,
  rating: 4.2,
  reviewCount: 12400,
});
const BODY = {
  listings: [a, b],
  weights: DEFAULT_WEIGHTS,
  explainIds: ["a", "b"],
  compareIds: ["a", "b"],
};

function deps(overrides: Partial<ExplainDeps> = {}): ExplainDeps {
  return {
    client: null,
    limiter: createMemoryRateLimiter(),
    getUserId: async () => null,
    now: () => new Date("2026-12-14T12:00:00Z"),
    ...overrides,
  };
}

const post = (body: unknown, headers?: HeadersInit) =>
  new Request("http://localhost/api/explain", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json", ...headers },
  });

describe("POST /api/explain", () => {
  it("US-6 AC1/AC2: returns checked model sentences and the compare summary", async () => {
    const { client } = replay(ok(valid));
    const res = await handleExplain(post(BODY), deps({ client }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.source).toBe("model");
    expect(json.cards.map((c: { id: string }) => c.id)).toEqual(["b", "a"]);
    expect(json.summary.bestPrice).toMatchObject({
      listingId: "b",
      name: "Budget Buds B (Walmart)",
      source: "model",
    });
  });

  it("#18 AC3: without an API key it answers from templates", async () => {
    const res = await handleExplain(post(BODY), deps());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.source).toBe("fallback");
    expect(json.summary.bestOverall.reason).toBe(
      "Highest deal score, 64, under your weights.",
    );
  });

  it("US-6 AC3: ignores scores sent by the client and ranks on the server", async () => {
    const forged = {
      ...BODY,
      listings: [
        { ...a, dealScore: 100, rank: 1, factors: { price: 1 } },
        { ...b, dealScore: 0 },
      ],
    };
    const json = await (await handleExplain(post(forged), deps())).json();
    expect(json.cards.map((c: { id: string }) => c.id)).toEqual(["b", "a"]);
    expect(json.summary.bestOverall.listingId).toBe("b");
  });

  it.each([
    ["not JSON", "{oops"],
    ["no listings", { ...BODY, listings: [] }],
    ["more than 300 listings", { ...BODY, listings: Array(301).fill(a) }],
    [
      "no card ids and no compare ids",
      { ...BODY, explainIds: [], compareIds: undefined },
    ],
    [
      "more than 10 explainIds",
      { ...BODY, explainIds: Array.from({ length: 11 }, (_, i) => `id${i}`) },
    ],
    ["one compare id", { ...BODY, compareIds: ["a"] }],
    ["five compare ids", { ...BODY, compareIds: ["a", "b", "c", "d", "e"] }],
    [
      "an unknown weight",
      { ...BODY, weights: { ...DEFAULT_WEIGHTS, value: 10 } },
    ],
    [
      "a fractional weight",
      { ...BODY, weights: { ...DEFAULT_WEIGHTS, price: 1.5 } },
    ],
    [
      "an http listing url",
      { ...BODY, listings: [{ ...a, url: "http://example.com/a" }, b] },
    ],
    ["a negative budget", { ...BODY, budget: -1 }],
  ])("CLAUDE.md A03: 400 for %s", async (_name, body) => {
    const res = await handleExplain(post(body), deps());
    expect(res.status).toBe(400);
    expect(typeof (await res.json()).error).toBe("string");
  });

  it("US-6 AC2: a summary-only request (no card ids) returns just the summary", async () => {
    const res = await handleExplain(post({ ...BODY, explainIds: [] }), deps());
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.cards).toEqual([]);
    expect(json.summary.bestPrice.listingId).toBe("b");
  });

  it("#18: accepts as many listings as a large multi-query search returns", async () => {
    // Search has no listing cap and the price range needs every listing, so
    // the client sends them all; 3 queries can return a few hundred.
    const many = Array.from({ length: 200 }, (_, i) =>
      makeListing({ id: `l${i}`, price: 50 + i }),
    );
    const res = await handleExplain(
      post({ listings: many, weights: DEFAULT_WEIGHTS, explainIds: ["l0"] }),
      deps(),
    );
    expect(res.status).toBe(200);
  });

  it("#18: rate-limits each requester under its own explain key", async () => {
    const limiter = createMemoryRateLimiter();
    const hit = vi.spyOn(limiter, "hit");
    const d = deps({ limiter });
    for (let i = 0; i < RATE_LIMIT_MAX; i++) {
      expect((await handleExplain(post(BODY), d)).status).toBe(200);
    }
    const res = await handleExplain(post(BODY), d);
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(hit.mock.calls[0][0]).toMatch(/^explain:/);
  });

  it("#64: a guest is keyed by IP on Vercel, and shares one key elsewhere", async () => {
    const limiter = createMemoryRateLimiter();
    const hit = vi.spyOn(limiter, "hit");
    const guest = { "x-real-ip": "203.0.113.7" };
    vi.stubEnv("VERCEL", "1");
    await handleExplain(post(BODY, guest), deps({ limiter }));
    vi.stubEnv("VERCEL", "");
    await handleExplain(post(BODY, guest), deps({ limiter }));
    vi.unstubAllEnvs();
    expect(hit.mock.calls.map(([key]) => key)).toEqual([
      "explain:ip:203.0.113.7",
      "explain:ip:unknown",
    ]);
  });

  it("#18: a signed-in shopper is limited by user id", async () => {
    const limiter = createMemoryRateLimiter();
    const hit = vi.spyOn(limiter, "hit");
    await handleExplain(
      post(BODY),
      deps({ limiter, getUserId: async () => "user-1" }),
    );
    expect(hit.mock.calls[0][0]).toBe("explain:user:user-1");
  });
});
