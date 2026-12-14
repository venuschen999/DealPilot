# Plan: #14 feat(search): POST /api/search with caching, timeouts and rate limit

## Context

US-2 (PRD): listings from several platforms in one place. This route takes the 1–3 queries that `/api/extract` (#15) generates or the shopper types, runs each enabled `ProductSource`, and returns normalized `Listing[]`. Ranking stays client-side; this route never scores.

Acceptance criteria (issue #14):

1. Input validated with Zod; `{ error }` with the right status on failure
2. A failed or slow (> 8 s) source never blocks the others; the response names it
3. Identical queries within 30 minutes are served from SearchCache
4. Guests and shoppers are limited to 20 searches per 10 minutes
5. Integration tests use recorded fixtures only

## Explore findings

- `ProductSource.search(query, { signal })` exists; the only adapter is Google Shopping (SerpApi), which covers all five platforms. It throws `SourceResponseError` on bad responses and honours `signal`.
- `SearchCache { queryHash @id, payload Json, expiresAt }` comes from #13 (PR #33), so this branch is stacked on `chore/13-app-schema`.
- No API route exists yet besides `/api/auth`. `getSession()` in `src/lib/auth/session.ts` reads the session.
- In Next 16, `POST` route handlers always run at request time, even with `cacheComponents`. No `use cache` here: the cache must be shared across instances and expire after 30 minutes, so it lives in PostgreSQL.
- CI runs tests against a throwaway `dealpilot_test` Postgres with migrations applied. No test writes to a database yet; this is the first.
- Out of scope, owned by other issues: source toggles and ApiUsage writes (#23), admin overrides on served results (#24), SearchHistory writes (#21), AI match type (#15/#18).

## Decisions

- **Request:** `{ queries: string[] }`, 1–3 items, each trimmed, 1–200 chars. JSON only. Errors: malformed JSON or schema failure → 400; rate limited → 429 with `Retry-After`; no source configured (missing `SERPAPI_API_KEY`) → 503. Every error body is `{ error: string }`.
- **Response 200:** `{ listings: Listing[], failedSources: { source: string, reason: "timeout" | "error" }[], cached: boolean }`. If every source fails, it is still a 200 with empty `listings`, so the UI can name the failed sources (US-2 AC2).
- **Fan-out (`src/lib/search/run-sources.ts`, pure apart from the injected sources):** every (source × query) call runs in parallel under its own 8 s `AbortSignal.timeout` and `Promise.race`, so an adapter that ignores the signal still can't block. A source counts as failed if any of its calls failed. Listings merge in source order, de-duplicated by `id` across queries (each platform's listing stays separate, per the PRD).
- **Cache key:** sha256 of the queries trimmed, lowercased, de-duplicated and sorted, plus the sorted list of source ids. Only fully successful responses are cached, so a source that timed out once isn't hidden for 30 minutes. A cache hit is re-validated with `listingSchema.array()`; an invalid payload counts as a miss. Expired rows are ignored on read and overwritten on write (upsert).
- **Rate limit: new table, needs your OK.** Vercel runs many instances, so in-memory counters don't work, and the schema has no table for this. I'll add a `RateLimit { key @id, windowStart, count }` table in a new additive migration, with a fixed 10-minute window. Each search is one atomic upsert-and-increment. The key is `user:<id>` when signed in, else `ip:<first x-forwarded-for entry>` (Vercel sets that header). Cache hits count too, because the PRD limits searches, not provider calls. I'll update `docs/architecture.md` (8 → 9 tables).
  - Alternatives: an in-memory limiter (each instance gets its own 20, so it isn't a real limit), or Upstash Redis (a new dependency and service).
- **Stores behind small interfaces** (`SearchCacheStore`, `RateLimiter`), so the route logic is unit-tested with in-memory fakes. A Prisma implementation of each gets a database integration test.
- **Integration tests protect real data:** DB tests run only when `DATABASE_URL` names a database ending in `_test`, and are skipped otherwise. That means CI (`dealpilot_test`) or a local `dealpilot_test` database in the existing Docker container. They never touch the dev database or a hosted one.
- **No live calls:** the route builds its sources through `getSources()`, and tests inject a source backed by `tests/fixtures/google-shopping/headphones.json` through the adapter's existing `fetchFn` option.
- **New env var** `SERPAPI_API_KEY`, server-only, gets a row in the README table.
- **No new npm dependencies.** `node:crypto` provides sha256.
- **If a test finds a bug in existing code** (adapter, normalizer, schema), I'll stop and show you a minimal failing case, then commit it as `[red]` and the fix as `fix(...) [green]` before going on.

## TDD cycles

| #   | AC      | Red test (file)                                                                                                                                                            | Green                                 |
| --- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| 1   | AC1     | `search-request.test.ts`: rejects empty, >3, blank, >200-char queries; trims                                                                                               | `searchRequestSchema`                 |
| 2   | AC2     | `run-sources.test.ts`: a throwing source and a never-resolving source (fake timers, 8 s) are named; the healthy source's listings return; dedupe by id                     | `runSources()`                        |
| 3   | AC3     | `query-hash.test.ts`: same hash for reordered, case- and whitespace-varied queries; different for different queries or source sets                                         | `queryHash()`                         |
| 4   | AC3     | `search-service.test.ts` (fakes): second identical search within 30 min doesn't call sources; after expiry it does; partial failures aren't cached; corrupt payload = miss | `searchListings()`                    |
| 5   | AC4     | `rate-limit.test.ts` (fake clock): 20 allowed, 21st blocked with retry-after, new window resets; keys are independent                                                      | in-memory limiter + `rateLimitKey()`  |
| 6   | AC3/AC4 | `prisma-stores.test.ts` (`_test` DB only): cache round-trip and expiry; limiter increments atomically under 25 concurrent calls                                            | Prisma stores + `RateLimit` migration |
| 7   | AC1/4/5 | `src/app/api/search/route.test.ts`: 400 bad JSON or input, 429 with `Retry-After`, 503 unconfigured, 200 with fixture listings and `failedSources`                         | `route.ts`                            |

## Done checklist

- [x] All 5 ACs have tests named `US-2 AC…` / `#14 AC…`
- [x] `npm run lint && npm run format:check && npm run typecheck && npm test` pass
- [x] DB integration tests pass against a local `dealpilot_test` database
- [x] README env row for `SERPAPI_API_KEY`; architecture.md updated for `RateLimit`
- [x] Findings section added

## Findings during implementation

- **Bug caught before it shipped (not in existing code):** an adapter whose `search` throws synchronously, instead of returning a rejected promise, rejected the whole fan-out, so one bad source took every source down. A test written after the first green caught it (`US-2 AC2: a source that throws synchronously…`); the red/green commits wrap the call in an async function.
- **RateLimit shape changed from the plan:** `@@id([key, windowStart])` with epoch-aligned windows instead of `key @id` plus a reset. This makes the counter a single native `INSERT … ON CONFLICT DO UPDATE` upsert, so no read-modify-write race. Mutation check: a read-then-write counter let 25 of 25 concurrent searches through and failed the concurrency test. Old windows for a key are deleted on its next hit.
- **Fixed-window trade-off:** a client can make up to 40 searches across a window boundary (20 at 9:59, 20 at 10:00). That's acceptable for cost control and much simpler than a sliding window.
- **Fail-open choices:** if the cache or the rate-limit table can't be reached, the search still runs and a warning is logged. Search availability wins over cost control during a database outage; revisit this if the provider bill matters more.
- **Guest IP:** read from `x-real-ip`, then the first `x-forwarded-for` entry, which Vercel sets. Behind a different host these headers could be spoofed.
- **DB tests skip unless the database name ends in `_test`.** Vitest doesn't load `.env`, and Prisma would otherwise fall back to the dev database. CI's `dealpilot_test` runs them; locally:
  `DATABASE_URL=postgresql://dealpilot:dealpilot@localhost:5432/dealpilot_test npm test` (create the database once with `docker exec dealpilot-db-1 createdb -U dealpilot dealpilot_test`, then `prisma migrate deploy`).
- **Not verified against the running app:** a dev server was already running on port 3000, and the request to it was not permitted in this session. The route is covered through `handleSearch` with the recorded fixture; `route.ts` is wiring only.
- **Left for other issues:** source toggles and ApiUsage writes (#23), ListingOverride application (#24), SearchHistory (#21), and calling this route from the Results page (#16/#17).
- **Coverage:** 96% lines overall; `src/lib/search` is at 98.9% lines and 91.4% branches.
