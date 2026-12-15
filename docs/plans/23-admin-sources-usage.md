# #23 Admin: source toggles and usage per source

## Scope

Issue #23 replaces the `/admin` stub with sources and usage:

- `/admin` and its API routes require ADMIN; others get 403.
- Admins toggle sources; disabled sources are skipped by `/api/search`.
- Usage shows calls and estimated cost per source per day.

Flagged matches on `/admin` are #24.

## Explore findings

- `/admin` already calls `requireAdmin("/admin")`, which runs `forbidden()` for non-admins (`authInterrupts` is on, and `src/app/forbidden.tsx` renders the 403). The proxy redirects guests on `/admin/:path*`.
- Route handlers use `requireUserForApi()`, which returns the session user or null. There is no admin variant for APIs yet.
- The `SourceConfig` (`platform @id`, `enabled`, `updatedBy`, `updatedAt`) and `ApiUsage` (`source`, `date @db.Date`, `calls`, `estCostUsd Decimal(10,4)`, unique `(source, date)`) tables exist in the init migration. No code uses them yet, so no migration is needed.
- `/api/search` (`handler.ts`) gets `sources: ProductSource[]` from `configuredSources(env)`. Today that is one provider, `google-shopping` (SerpApi), which returns listings for all five platforms plus brand-run `OTHER` stores. `searchListings` returns `{ listings, failedSources, cached }`, and each `(source, query)` pair is one provider call.
- DESIGN §4.7 and `05-admin.png` show four metric cards, a searches-per-day chart, a Range select, a Platform sources table (with per-platform API calls, timeout rate and cost, plus a switch) and Flagged matches.

## Decisions

- **What a "source" is.**
  - The admin toggles platforms: Amazon, eBay, Walmart, Best Buy and Target, one `SourceConfig` row each.
  - A platform without a row counts as enabled, so a fresh database needs no seed.
  - `OTHER` (brand-run stores) has no switch, matching the design.
- **Skipping a disabled platform.**
  - One provider call returns every platform, so "skip" means `/api/search` drops listings from disabled platforms before answering.
  - This applies to cached results too.
  - The cache key doesn't change, so turning a platform back on restores it at once.
  - This deviates from DESIGN's "cached results stay until they expire". The reason: an admin who turns off a platform expects it gone now, which matches US-9's "decisions apply immediately, including cached results". The subtitle copy changes to say so.
- **Failure mode.**
  - If the toggle lookup fails, search fails open: every platform is served and a warning is logged.
  - A broken admin table must not take search down.
- **Usage recording.**
  - After a search that was not served from cache, the handler records `queries.length` calls for each source for the current UTC day. A call counts even when it timed out or failed, because the provider still bills it.
  - Each source's estimated cost per call is in `src/lib/usage/cost.ts`. `google-shopping` is set to $0.015, which is SerpApi's Developer plan at $75 for 5,000 searches.
  - The write is an atomic upsert with increment. A failed write is logged and the shopper still gets results.
- **Per-platform calls, cost and timeout rate (from the design) can't be measured with one provider.** Usage is shown per provider source per day, as the issue's acceptance criterion asks. This is documented on the page.
- **APIs.**
  - `requireAdminForApi()` returns `{ ok: true, user }` or `{ ok: false, response }` with a ready 401 or 403. The role comes only from the session.
  - `GET /api/admin/usage?days=7|30` (default 7) returns `{ usage: [{ date, source, calls, estCostUsd }], totals: { calls, estCostUsd } }`, newest day first.
  - `PATCH /api/admin/sources/:platform` takes `{ enabled: boolean }` and returns `{ platform, enabled }`. It records `updatedBy` as the admin's email. An unknown platform gets 404 and a bad body gets 400.
- **Page.** A Server Component that fetches; a Client Component for the switches.
  - Header: H1 "Admin" and the subtitle "Platform sources and API usage".
  - Two metric cards: **Provider API calls** and **Estimated cost**, both for the last 7 days.
  - **Platform sources**: name, Enabled/Disabled pill, and `<button role="switch" aria-checked aria-label="Amazon source">`. A toggle PATCHes, then updates. On failure it reverts and shows an alert.
  - **Usage per day**: the last 7 days, with rows of Date · Source · API calls · Est. cost, plus an empty state ("No provider calls in the last 7 days").
  - Tables use CSS grid inside `overflow-x-auto`.
- **Deferred to a follow-up issue:** the searches count and chart, cache hit rate, Range select, monthly budget, and timeout rate (which needs a new `ApiUsage` column).

## TDD cycles

| #   | Area           | Red test                                                                                                                                                                                      | Green                                                       |
| --- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1   | Pure helpers   | `src/lib/admin/sources.test.ts`: `enabledPlatforms(rows)` (missing = on), `dropDisabled(listings, enabled)` keeps OTHER; `src/lib/usage/cost.test.ts`: `estimateCostUsd(source, calls)`       | `src/lib/admin/sources.ts`, `src/lib/usage/cost.ts`         |
| 2   | DB queries     | `src/lib/db/admin.test.ts` (test DB): `setSourceEnabled`, `readSourceConfig`, `recordUsage` increments one row per (source, day), `readUsage(since)`                                          | `src/lib/db/admin.ts`                                       |
| 3   | Search handler | `handler.test.ts`: disabled platform dropped (fresh and cached); lookup failure serves all; usage recorded for uncached only, with `queries.length` calls per source; usage failure still 200 | `SearchDeps.enabledPlatforms`, `SearchDeps.recordUsage`     |
| 4   | Admin APIs     | `requireAdminForApi` tests; route tests: guest 401, shopper 403, admin 200; unknown platform 404; bad body 400; `days` validation                                                             | `guards.ts`, `src/app/api/admin/{usage,sources/[platform]}` |
| 5   | Admin page     | `SourcesTable.test.tsx`/`UsageSection.test.tsx`: rows with pills, `aria-checked`, PATCH on click, revert and alert on failure; usage rows and empty state                                     | `src/app/admin/*`                                           |

## Checks

- Gate: `npm run lint && npm run format:check && npm run typecheck && npm test`, coverage against `dealpilot_test`, `npm audit --audit-level=high`.
- Browser: seed an ADMIN user and session in the local dev DB. Check that `/admin` shows the sources and usage, that the switch persists across a reload, and that a SHOPPER gets the 403 page. Check at 390 px.

## Results

- **Gate:** lint, format, typecheck and `npm test` all pass, with 962 tests including the DB integration tests against `dealpilot_test`. Coverage is 98.4% of statements. `npm audit --audit-level=high` passes; the only advisories are 3 moderate ones in Stryker's `minimatch`.
- **Browser check** (production build; throwaway ADMIN and SHOPPER users and sessions seeded in the dev DB, then removed):
  - A shopper on `/admin` sees the 403 page, and `PATCH /api/admin/sources/TARGET` returns 403 for them.
  - As an admin, switching Target off survived a reload.
  - Usage rows and totals render from the seeded `ApiUsage` rows.
  - At 390 px, the original `min-w-[560px]` grid pushed the switches and the cost column off-screen. I removed the minimum width, and both tables now fit with the switches at 56×44 px.
- **Known limitation, same as the old stub:** with `cacheComponents`/PPR, the static shell streams before `forbidden()` runs inside Suspense. A shopper therefore sees the 403 UI but gets HTTP 200. The admin APIs return a real 403.

## Review findings (feature-reviewer: approve with nits)

| Finding                                                                                       | Fix                                                                                                        |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Low: a natively disabled switch drops keyboard focus to `<body>` while saving                 | The switch uses `aria-disabled`, and the table ignores taps during a save. A test checks that focus stays. |
| Low: the usage day used `new Date()` instead of the handler's clock                           | The handler computes `usageDay(deps.now())` and passes it to `recordUsage`. Tests assert the day.          |
| Low: `usageTotals` rounded money in API data, which goes against "round at display time only" | It now returns the raw sum, and `formatPrice` rounds on the page.                                          |
| Low: serial DB calls on every search                                                          | The switch read and the usage writes now run concurrently.                                                 |
| Nit: the page footer claimed every non-admin gets a 403 (guests are redirected)               | I removed the footer.                                                                                      |
| Nit: the "Enabled" column header was confusing next to the Enabled/Disabled pill              | I renamed it to "On/off".                                                                                  |
| Nit: the plan had drifted from the code                                                       | I updated the plan (this file).                                                                            |
| Noted, not changed: a source that fails before reaching the provider is still counted         | This is deliberate, because it is an estimate. Revisit it when a second provider is added.                 |
