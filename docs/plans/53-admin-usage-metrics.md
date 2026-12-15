# #53 Admin: searches chart, cache hit rate, range select, budget, timeout rate

## Scope

Issue #53 covers the parts of DESIGN §4.7 (screen `05-admin.png`) that #23 left out:

- Metric cards for **Searches** (with the change vs the previous period) and **Cache hit rate**.
- A **Searches per day** bar chart.
- A **Range** select: Last 7 days, Last 30 days, This month.
- A **monthly budget** under Estimated cost.
- A **timeout rate** per source.

## Explore findings

- `/api/search` (`handler.ts`) knows whether a result was cached (`found.cached`) and which sources failed and why (`failedSources[].reason` is `timeout` or `error`; there is one entry per source per search).
- Usage is recorded per configured source on every uncached search (`recordUsage`). Nothing records searches or cache hits.
- `/admin` (`page.tsx`) reads `readUsage(since 7 days)` and shows two metric cards plus the usage-per-day table (`UsageSection`).
- The README "Environment variables" table must gain a row for any new `process.env` read.

## Decisions

- **Counters.** New table `SearchStat(date @db.Date @id, searches Int, cacheHits Int)`. `ApiUsage` gains `timeouts Int @default(0)`.
  - Both are expand-only migrations (a new table and a defaulted column), so they are safe while the old deployment serves.
  - Days are UTC, as for `ApiUsage`.
- **Recording** in `handleSearch`. Like the other admin writes, both fail open: a failure is logged and never breaks search.
  - One `recordSearchStat(cached, day)` per served search.
  - `recordUsage(source, calls, day, timeouts)`, where `timeouts` is 1 when that source timed out in this search.
- **Timeout rate** = timeouts ÷ uncached searches (every configured source is called on each uncached search). It is shown per provider in the usage table, not per platform: one provider serves every platform, so per-platform timeouts can't be measured (as the issue notes).
- **Range** (`?range=7d|30d|month`, default `7d`; anything else falls back to the default).
  - The window always includes today. "This month" runs from the 1st (UTC) to today.
  - The previous period is the same number of days immediately before.
  - The select is a small client component that sets `?range=` with `router.replace`, so the page reads it on the server. It is a native `<select>` with a visible "Range" label.
- **Metric cards:**
  - Searches, with "+12% vs previous 7 days", or "No searches in the previous 7 days" when that period had none.
  - Provider API calls.
  - Estimated cost, with the budget note.
  - Cache hit rate in `primary`, with "Served without a provider call"; "No searches yet" when there are none.
- **Budget.** Optional env `ADMIN_MONTHLY_BUDGET_USD`, parsed by a pure helper: a positive number or nothing.
  - The note reads "Budget $250 / month · 18% used this month" (month-to-date cost), or "No monthly budget set".
  - It is read server-side only and gets a README row.
- **Chart.** Pure SVG (no new dependency, no inline styles): one `primary` bar per day, its value above and its date below. The days come from a pure `searchesPerDay(stats, window)` that fills missing days with 0.
  - The SVG is `aria-hidden`. An sr-only table (Date, Searches) carries the data.
  - For 30 days, bars stay readable because the chart sits in the existing `overflow-x-auto` box with a minimum width.
- **"Last updated"** time in the subtitle (server render time, UTC), per §4.7.
- Out of scope: a real 403 HTTP status for non-admins (PPR streams the shell first; noted in the issue), and changing how usage counts failed calls.

## TDD cycles

| #   | Red test                                                                                                                                                      | Green                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| 1   | `src/lib/usage/range.test.ts`: parseRange; window for 7d/30d/month (start, days, previous start); unknown → 7d                                                | `range.ts`             |
| 2   | `src/lib/usage/search-metrics.test.ts`: totals, change % (null without a previous period), cache hit rate, `searchesPerDay` zero-fill and order, timeout rate | `search-metrics.ts`    |
| 3   | `src/lib/usage/budget.test.ts`: parse env (positive, junk, empty) and the note text                                                                           | `budget.ts`            |
| 4   | `src/app/api/search/handler.test.ts`: records one search stat (cached / fresh), passes timeouts per source, and a failing stat write doesn't break the search | handler + deps         |
| 5   | `src/lib/db/admin.test.ts` (integration, test DB): `recordSearchStat` upserts with increments; `readSearchStats`; usage reads and writes timeouts             | DB helpers + migration |
| 6   | `src/app/admin/*.test.tsx`: metric cards, chart's sr table, range select sets `?range=`, timeouts column                                                      | UI                     |

## Checks

- Gate, coverage, audit.
- `prisma migrate dev` on the local Docker database only. The test database gets `migrate deploy`.
- Browser check as a seeded admin: seeded stats render in the cards and the chart; Range changes the window; works at 390 px.

## Results

- Gate passes: lint (0 errors), format, typecheck, 1080 tests. Coverage with the test database: 98.5% statements, both thresholds pass. `npm audit --audit-level=high` exits 0.
- Migration `20261215065311_admin_metrics` (expand only) was applied to the local dev and test databases.
- **Browser check** (dev server, throwaway admin, 20–30 days of seeded stats deleted afterwards, `ADMIN_MONTHLY_BUDGET_USD=250`):
  - The figures match a hand calculation from the seed: 7,077 searches, −8% vs 7,690 the week before; cache hit rate 36%; budget note "· 74% used this month".
  - Last 30 days shows 30 days.
  - With 2.5 s latency, the select shows "Last 30 days" with `aria-busy="true"` until the figures arrive.
  - Both the 7-day and 30-day charts fit the card on desktop (`scrollWidth` = `clientWidth`).
  - The page doesn't overflow at 390 px.

## Review (feature-reviewer, approve with nits → addressed)

| Finding                                                                                      | Severity | Outcome                                                                             |
| -------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------- |
| The budget % read as part of the range's cost                                                | Low      | Fixed: "· N% used this month"                                                       |
| The Range select snapped back to the old value while loading, with no pending state          | Low      | Fixed: `useOptimistic` + transition, `aria-busy`; checked with throttling           |
| A timeout after an error on an earlier query counted as an error                             | Low      | Fixed: `runSources` prefers timeout (test with two queries)                         |
| The 30-day chart always scrolled, and keyboard users couldn't scroll it                      | Low      | Fixed: focusable labelled region; a month labels every fifth day and fits the card  |
| The "Timeouts" header held a rate                                                            | Low      | Renamed to "Timeout rate"                                                           |
| `SearchesChart` was too long; `during()` keyed on a label; a test that never rendered the UI | Nit      | Fixed: split into Bars, DateLabels and DataTable; `RangeWindow.range`; test removed |
| Concurrent first `SearchStat` upserts                                                        | Nit      | Integration test with 20 parallel writes: all counted (Prisma native upsert)        |
