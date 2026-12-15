// PRD, Data sources: shoppers are limited to 20 searches per 10 minutes.
export const RATE_LIMIT_MAX = 20;
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

const MAX_KEY_LENGTH = 64;

export type RateLimitDecision =
  { allowed: true } | { allowed: false; retryAfterSeconds: number };

export interface RateLimiter {
  // Counts this search and says whether it may run.
  hit(key: string, now: Date): Promise<RateLimitDecision>;
}

// Fixed slots aligned to the epoch, so every instance agrees on the window
// without coordinating; the counter is then a single atomic upsert.
export function windowStart(now: Date): Date {
  const ms = now.getTime();
  return new Date(ms - (ms % RATE_LIMIT_WINDOW_MS));
}

// `count` includes the request being decided. `max` defaults to the search
// limit; magic links use their own (#56).
export function decide(
  count: number,
  now: Date,
  max = RATE_LIMIT_MAX,
): RateLimitDecision {
  if (count <= max) return { allowed: true };
  const windowEnd = windowStart(now).getTime() + RATE_LIMIT_WINDOW_MS;
  return {
    allowed: false,
    retryAfterSeconds: Math.ceil((windowEnd - now.getTime()) / 1000),
  };
}

// Per-process limiter for tests and local tools; production uses the
// PostgreSQL one because serverless instances don't share memory.
export function createMemoryRateLimiter(max = RATE_LIMIT_MAX): RateLimiter {
  const counts = new Map<string, number>();
  return {
    async hit(key, now) {
      const slot = `${key}@${windowStart(now).getTime()}`;
      const count = (counts.get(slot) ?? 0) + 1;
      counts.set(slot, count);
      return decide(count, now, max);
    },
  };
}

// The user id comes from the server session, never the request. Guests are
// keyed by the IP the hosting platform reports.
export function rateLimitKey(userId: string | null, headers: Headers): string {
  const key = userId ? `user:${userId}` : `ip:${clientIp(headers)}`;
  return key.slice(0, MAX_KEY_LENGTH);
}

// Vercel overwrites x-real-ip and x-forwarded-for with the real client IP,
// so they are trusted only there (it sets VERCEL=1). On any other host a
// client could send its own and get a fresh bucket per request, so every
// guest shares one key instead (#64). (`vercel dev` also sets VERCEL=1, but
// only on a developer's machine, never a deploy path.)
export function clientIp(
  headers: Headers,
  onVercel = process.env.VERCEL === "1",
): string {
  if (!onVercel) return "unknown";
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0];
  return (headers.get("x-real-ip") ?? forwarded)?.trim() || "unknown";
}

// Counts one request and returns the seconds to wait, or null when it may
// run. Fails open: if the counter store is down the request is allowed (and
// logged), so a broken limiter table doesn't take the feature down with it.
export async function retryAfter(
  limiter: RateLimiter,
  key: string,
  now: Date,
): Promise<number | null> {
  try {
    const decision = await limiter.hit(key, now);
    return decision.allowed ? null : decision.retryAfterSeconds;
  } catch (e) {
    console.warn("rate limit check failed", e instanceof Error ? e.message : e);
    return null;
  }
}
