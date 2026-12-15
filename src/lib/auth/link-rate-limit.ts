// Magic-link throttle (#56, OWASP A07): stops scripted sends that would flood
// someone's inbox and run up email cost. Server-only (node:crypto).
import { createHash } from "node:crypto";
import {
  type RateLimiter,
  clientIp,
  retryAfter,
} from "@/lib/search/rate-limit";

// Per fixed 10-minute window, like search.
export const LINK_MAX_PER_EMAIL = 5;
export const LINK_MAX_PER_IP = 20;

const MAX_KEY_LENGTH = 64;

export type LinkLimiters = { email: RateLimiter; ip: RateLimiter };

// The address is hashed so the RateLimit table never holds it.
export function linkLimitKeys(email: string, headers: Headers) {
  const hash = createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("hex")
    .slice(0, 32);
  return {
    email: `link-email:${hash}`,
    ip: `link-ip:${clientIp(headers)}`.slice(0, MAX_KEY_LENGTH),
  };
}

// Both counters count every request; either one over its limit refuses.
// Like search, a broken counter store lets the request through (logged).
export async function mayEmailLink(
  limiters: LinkLimiters,
  email: string,
  headers: Headers,
  now: Date,
): Promise<boolean> {
  const keys = linkLimitKeys(email, headers);
  const [byEmail, byIp] = await Promise.all([
    retryAfter(limiters.email, keys.email, now),
    retryAfter(limiters.ip, keys.ip, now),
  ]);
  return byEmail === null && byIp === null;
}
