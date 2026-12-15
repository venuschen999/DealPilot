import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_MS,
  clientIp,
  createMemoryRateLimiter,
  decide,
  rateLimitKey,
  windowStart,
} from "./rate-limit";

const WINDOW = RATE_LIMIT_WINDOW_MS;
const T0 = new Date(Date.UTC(2026, 11, 13, 12, 0, 0)); // on a window boundary
const at = (ms: number) => new Date(T0.getTime() + ms);

describe("rate limit rules", () => {
  it("US-2 AC4: allows 20 searches per 10 minutes", () => {
    expect(RATE_LIMIT_MAX).toBe(20);
    expect(RATE_LIMIT_WINDOW_MS).toBe(10 * 60 * 1000);
  });

  it("US-2 AC4: windows are fixed 10-minute slots", () => {
    expect(windowStart(at(0))).toEqual(T0);
    expect(windowStart(at(WINDOW - 1))).toEqual(T0);
    expect(windowStart(at(WINDOW))).toEqual(at(WINDOW));
  });

  it("US-2 AC4: the 20th search in a window is allowed and the 21st is not", () => {
    expect(decide(20, at(0))).toEqual({ allowed: true });
    expect(decide(21, at(0)).allowed).toBe(false);
  });

  it("US-2 AC4: a blocked search is told to retry when the window ends, rounded up to whole seconds", () => {
    expect(decide(21, at(0))).toEqual({
      allowed: false,
      retryAfterSeconds: 600,
    });
    expect(decide(21, at(WINDOW - 1500))).toEqual({
      allowed: false,
      retryAfterSeconds: 2,
    });
  });
});

describe("createMemoryRateLimiter", () => {
  it("US-2 AC4: blocks the 21st search, then resets in the next window", async () => {
    const limiter = createMemoryRateLimiter();
    for (let i = 0; i < 20; i++) {
      expect((await limiter.hit("ip:1", at(i))).allowed).toBe(true);
    }
    expect((await limiter.hit("ip:1", at(20))).allowed).toBe(false);
    expect((await limiter.hit("ip:1", at(WINDOW))).allowed).toBe(true);
  });

  it("US-2 AC4: each key has its own budget", async () => {
    const limiter = createMemoryRateLimiter();
    for (let i = 0; i < 21; i++) await limiter.hit("ip:1", at(0));
    expect((await limiter.hit("ip:2", at(0))).allowed).toBe(true);
  });
});

describe("rateLimitKey", () => {
  const headers = (init: Record<string, string>) => new Headers(init);
  // Production runs on Vercel, which sets these headers itself (#64).
  beforeEach(() => vi.stubEnv("VERCEL", "1"));
  afterEach(() => vi.unstubAllEnvs());

  it("US-2 AC4: a signed-in shopper is limited by user id, wherever they connect from", () => {
    expect(rateLimitKey("user_1", headers({ "x-real-ip": "1.2.3.4" }))).toBe(
      "user:user_1",
    );
  });

  it("US-2 AC4: a guest is limited by the client IP the platform reports", () => {
    expect(rateLimitKey(null, headers({ "x-real-ip": "1.2.3.4" }))).toBe(
      "ip:1.2.3.4",
    );
    expect(
      rateLimitKey(null, headers({ "x-forwarded-for": " 5.6.7.8 , 10.0.0.1" })),
    ).toBe("ip:5.6.7.8");
  });

  it("US-2 AC4: a guest with no IP header shares one bucket", () => {
    expect(rateLimitKey(null, headers({}))).toBe("ip:unknown");
  });

  it("US-2 AC4: an oversized header cannot create an oversized key", () => {
    const key = rateLimitKey(null, headers({ "x-real-ip": "9".repeat(500) }));
    expect(key.length).toBeLessThanOrEqual(64);
  });
});

describe("clientIp (#64)", () => {
  const spoofed = new Headers({
    "x-real-ip": "1.2.3.4",
    "x-forwarded-for": "5.6.7.8",
  });
  afterEach(() => vi.unstubAllEnvs());

  it("trusts the platform's headers on Vercel, x-real-ip first", () => {
    expect(clientIp(spoofed, true)).toBe("1.2.3.4");
    expect(clientIp(new Headers({ "x-forwarded-for": "5.6.7.8" }), true)).toBe(
      "5.6.7.8",
    );
  });

  it("off Vercel a client could set them, so every guest shares one key", () => {
    expect(clientIp(spoofed, false)).toBe("unknown");
  });

  it("knows it is on Vercel from VERCEL=1, read at call time", () => {
    vi.stubEnv("VERCEL", "");
    expect(clientIp(spoofed)).toBe("unknown");
    expect(rateLimitKey(null, spoofed)).toBe("ip:unknown");
    vi.stubEnv("VERCEL", "1");
    expect(clientIp(spoofed)).toBe("1.2.3.4");
  });
});

describe("custom limits (#56)", () => {
  const now = new Date(Date.UTC(2026, 11, 13, 12, 0, 0));

  it("decide honours a smaller max", () => {
    expect(decide(5, now, 5)).toEqual({ allowed: true });
    expect(decide(6, now, 5).allowed).toBe(false);
  });

  it("a memory limiter with max 5 refuses the 6th hit in a window", async () => {
    const limiter = createMemoryRateLimiter(5);
    for (let i = 0; i < 5; i++) {
      expect((await limiter.hit("k", now)).allowed).toBe(true);
    }
    expect((await limiter.hit("k", now)).allowed).toBe(false);
  });
});
