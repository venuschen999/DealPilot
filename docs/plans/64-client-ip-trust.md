# #64 Rate-limit client IP trusts proxy headers off Vercel

Found in the #56 review. `clientIp` (`src/lib/search/rate-limit.ts`) reads `x-real-ip`, then the first `x-forwarded-for` entry.

- On Vercel the platform overwrites both headers, so the value is trustworthy.
- Anywhere else a client can set them and get a fresh guest bucket on every request, for search, extract and magic-link limits.

## Change

- `clientIp(headers, onVercel = process.env.VERCEL === "1")`. Vercel sets `VERCEL=1` in every build and runtime environment.
  - On Vercel: unchanged.
  - Elsewhere: every guest shares the key `unknown`. A spoofed header no longer buys a new bucket, at the cost of one shared guest limit on a self-hosted deploy. Signed-in shoppers keep per-user keys.
- The comment next to `clientIp` states the Vercel assumption.
- README "Environment variables" gets a `VERCEL` row (set by Vercel, never by hand), because this is a new `process.env` read.
- Tests that depend on per-IP buckets (search and extract handlers, magic-link limits) run with `VERCEL=1` stubbed.

## TDD cycles

| #   | Red test                                                                                                                                                                                               | Green      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| 1   | `rate-limit.test.ts`: on Vercel, `x-real-ip` and then `x-forwarded-for` are used (as today); off Vercel, both headers are ignored and the key is `ip:unknown`; the default reads `VERCEL` at call time | `clientIp` |

## Checks

- Gate, coverage (test DB), audit. No UI change, so no browser check.

## Results

- Red 2d2f90a → green 31cb1fa; review nits a12cf89.
- Gate green: lint, format, typecheck and 1156 tests. Coverage with the test DB 98%; `npm audit --audit-level=high` reports no high or critical issues.
- E2E is unaffected: search is mocked in the browser, and extract runs in the test worker with its own unlimited in-memory limiter.
- Locally, `next dev` / `next start` key guests as `unknown`, which in practice is the same single local bucket as before.

## Review (feature-reviewer, approve with nits → addressed)

| #   | Finding                                                                     | Outcome                                                   |
| --- | --------------------------------------------------------------------------- | --------------------------------------------------------- |
| 1   | Low: explain's guest key and the off-Vercel magic-link key had no assertion | Tests added (a12cf89)                                     |
| 2   | Low: `vercel dev` also sets `VERCEL=1` locally                              | Comment added next to `clientIp`                          |
| 3   | Nit: a CDN in front of Vercel would collapse guests into one bucket         | Accepted: not spoofable, and CLAUDE.md allows only Vercel |
