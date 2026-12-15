import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type RateLimiter,
  createMemoryRateLimiter,
} from "@/lib/search/rate-limit";
import {
  LINK_MAX_PER_EMAIL,
  LINK_MAX_PER_IP,
  linkLimitKeys,
  mayEmailLink,
} from "./link-rate-limit";

const NOW = new Date(Date.UTC(2026, 11, 15, 12, 0, 0));
const headersFrom = (ip: string) => new Headers({ "x-real-ip": ip });

function limiters() {
  return {
    email: createMemoryRateLimiter(LINK_MAX_PER_EMAIL),
    ip: createMemoryRateLimiter(LINK_MAX_PER_IP),
  };
}

// Guests get per-IP limits only on Vercel, which sets the IP headers (#64).
beforeEach(() => vi.stubEnv("VERCEL", "1"));
afterEach(() => vi.unstubAllEnvs());

describe("linkLimitKeys (#56)", () => {
  it("A07: keys the email by a hash, case-insensitively, never the address", () => {
    const a = linkLimitKeys("You@Example.com", headersFrom("1.2.3.4"));
    const b = linkLimitKeys("you@example.com", headersFrom("5.6.7.8"));
    expect(a.email).toBe(b.email);
    expect(a.email).toMatch(/^link-email:[0-9a-f]{32}$/);
    expect(a.email).not.toContain("example");
    expect(a.ip).toBe("link-ip:1.2.3.4");
  });

  it("#64: off Vercel the IP headers are ignored, so a spoofed one buys nothing", () => {
    vi.stubEnv("VERCEL", "");
    expect(linkLimitKeys("you@example.com", headersFrom("1.2.3.4")).ip).toBe(
      "link-ip:unknown",
    );
  });
});

describe("mayEmailLink (#56)", () => {
  it("A07: the 6th link for one address in a window is refused", async () => {
    const l = limiters();
    const results = [];
    for (let i = 0; i < 6; i++) {
      results.push(
        await mayEmailLink(l, "a@b.test", headersFrom(`10.0.0.${i}`), NOW),
      );
    }
    expect(results).toEqual([true, true, true, true, true, false]);
  });

  it("A07: the 21st link from one IP in a window is refused", async () => {
    const l = limiters();
    const results = [];
    for (let i = 0; i < 21; i++) {
      results.push(
        await mayEmailLink(l, `u${i}@b.test`, headersFrom("9.9.9.9"), NOW),
      );
    }
    expect(results.filter(Boolean)).toHaveLength(20);
    expect(results.at(-1)).toBe(false);
  });

  it("a broken counter store lets the link through (fails open, logged)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const broken: RateLimiter = {
      hit: async () => {
        throw new Error("db down");
      },
    };
    expect(
      await mayEmailLink(
        { email: broken, ip: broken },
        "a@b.test",
        headersFrom("1.1.1.1"),
        NOW,
      ),
    ).toBe(true);
    warn.mockRestore();
  });
});
