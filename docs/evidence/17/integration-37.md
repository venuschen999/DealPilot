# #17 × #14 integration check (2026-12-13)

Run by Claude Code (Opus 5.5). Every number below comes from a command or Playwright MCP call in this session.

## Setup

- **#17:** `feat/17-results-page` at `9f4e773` (after merging `origin/main` at `fbfaa38`).
- **#14:** PR #37 (`feat/14-search-api` at `2bfb3bd`). It was **open** when checked (`gh pr view 37`: `state: OPEN`).
- **Temporary integration worktree:** `../DealPilot-17-integration-37`, branch `tmp/17-37-integration`, never pushed. It contains #17 + `origin/feat/14-search-api` (clean merge, no conflicts) + one contract test. None of #37's commits are in PR #30.
- **Database:** a throwaway Docker `postgres:16` container (`dealpilot-17-test`, `127.0.0.1:54317`, database `dealpilot_test`). `prisma migrate deploy` applied all 4 migrations, including #37's `20261213233548_rate_limit`. No hosted database was used.
- **Provider:** no live SerpApi call. A Node `--import` preload (session scratchpad, not app code) answered every `serpapi.com` request with `tests/fixtures/google-shopping/headphones.json`. Queries starting with `fail` got HTTP 500, and queries starting with `slow` waited 9.5 s (past the 8 s source timeout). `SERPAPI_API_KEY` was the dummy `test-key-not-real`, and `AUTH_SECRET` was a random throwaway value. There was no `.env` in the integration worktree. No Anthropic calls were made.

## Contract comparison (request, response, failed sources, errors)

| Aspect                   | #37 route                                                                                                                                                      | #17 client (`src/lib/search/client.ts`, `response.ts`)                                              | Result                                                                                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request                  | `{ queries: string[] }`, 1–3 items, each trimmed to 1–200 chars                                                                                                | `{ queries: [q] }`, where `q` is whitespace-collapsed, trimmed and cut to 200 (`results-params.ts`) | Match. A 200-char query is accepted (contract test).                                                                                                       |
| 200 body                 | `{ listings: Listing[], failedSources, cached: boolean }`                                                                                                      | `{ listings, failedSources }` (Zod object; extra keys stripped)                                     | Compatible. **Difference:** `cached` was not in the provisional contract or fixture. The fixture now has it, and a test pins that it never breaks parsing. |
| Listing                  | adapter output parsed with the shared `listingSchema`                                                                                                          | the same `listingSchema`                                                                            | Match                                                                                                                                                      |
| Failed source            | `{ source: ProductSource.id, reason: "timeout" \| "error" }`; a source is failed if _any_ of its query calls fails, and listings from its other calls are kept | same shape; `"google-shopping"` → "Google Shopping"                                                 | Match                                                                                                                                                      |
| All sources failed       | 200, `listings: []`, `failedSources` non-empty                                                                                                                 | "No source responded" alert naming the sources                                                      | Match                                                                                                                                                      |
| Bad JSON / invalid input | 400 `{ error }`                                                                                                                                                | non-OK → "Search is unavailable right now" + Try again                                              | Compatible. `/results` cannot send invalid input (empty `q` shows "Start a search"; length capped).                                                        |
| Rate limit               | 429 `{ error }` + `Retry-After` seconds                                                                                                                        | 429 → "Too many searches… Try again in a few minutes."                                              | Compatible. The client ignores `Retry-After` and the message (possible copy follow-up, not changed).                                                       |
| No provider key          | 503 `{ error }`                                                                                                                                                | → "Search is unavailable right now"                                                                 | Compatible                                                                                                                                                 |
| Cache                    | 30-min cache keyed by queries + source ids; partial results are not cached                                                                                     | n/a                                                                                                 | A cache hit returns `cached: true, failedSources: []`.                                                                                                     |

**Partial failure from the Results page:** with the one configured source (Google Shopping) and the single query Results sends, the real route cannot return listings _and_ a failed source. The partial-failure notice was therefore checked against the real route's body with a failed source added at the network layer (`page.route` + `route.fetch()`), plus component tests and the handler-level contract test with two sources.

## Contract test (integration worktree only)

`src/app/results/search-contract.test.ts` wires `searchListings` (fetch) to the real `handleSearch`, in process, with the recorded fixture source and in-memory stores. Its 6 tests pass:

- the 200 body parses (6 listings);
- a failed source reaches the client by id and reason while its listings are kept (2 sources);
- all sources failed is a 200 with no listings;
- a 200-char query is accepted;
- the 21st request maps to `rate-limited`;
- 503 maps to `unavailable`.

Full suite in the integration worktree with `DATABASE_URL` set to the local `_test` DB: **29 files, 430 tests passed**, including #37's Prisma cache/rate-limiter tests and #13's schema tests. The test should move into PR #30 once #37 is merged (it imports `@/app/api/search/handler`).

## Real route in the browser (Playwright MCP, `http://localhost:3017`)

`next dev` was used first, then the production `next build` + `next start` of the integration worktree.

| Check                                                      | Result                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Renders returned listings                                  | `/results?q=wireless headphones&budget=200` → `POST /api/search` 200, 6 listings (`failedSources: []`). The page shows 3 ranked cards within $200 and 3 under "Over your $200.00 budget", with the header "6 listings found". Screenshot: `real-route-results.png`.                                                       |
| Cache                                                      | First search: 1 provider call (`serpapi q="wireless headphones"`). Later loads returned `cached: true` from the Postgres `SearchCache` with no provider call.                                                                                                                                                             |
| All sources failed (error)                                 | `q=fail headphones` → 200 `{ listings: [], failedSources: [{ source: "google-shopping", reason: "error" }], cached: false }` in 0.19 s. The alert reads "No source responded. These sources failed: Google Shopping. Try again in a moment." Screenshot: `real-route-all-failed.png`.                                     |
| All sources failed (timeout)                               | `q=slow headphones` → the same body with `reason: "timeout"` after 8.16 s, and the same alert. The alert says "failed" for a timeout too (wording only).                                                                                                                                                                  |
| Partial failure (real body + injected failed source)       | Notice: "Some sources didn't respond. Google Shopping timed out. Showing listings from the other sources." The 3 ranked cards stay visible.                                                                                                                                                                               |
| No extra search on weight/budget change (production build) | 1 `/api/search` request on load. After the Lowest price preset, budget 150 (2 ranked), budget cleared (6 ranked), a Quality slider change and 50 keyboard slider steps, the count was still 1.                                                                                                                            |
| Dev-only double request                                    | Under `next dev`, each load sent 2 requests, and the first was aborted (`net::ERR_ABORTED`). This is React Strict Mode's effect double-invoke, which `useSearch` cancels with its `AbortController`. The production build sends 1. The aborted dev request can still reach the route and count toward the dev rate limit. |
| Console                                                    | Errors only for the fixture `serpapi.com/images/...` blocked by the MCP's `--allowed-origins`, and the `/compare?_rsc` 404 prefetch (`/compare` is #19).                                                                                                                                                                  |

**Not covered:** homepage → Results. #16 (Search page) is still open with no PR, so `/` is a placeholder and this check stays pending.

## Re-rank latency recheck (production build, headed Chrome 159 via Playwright MCP, visible and focused)

Three metrics:

- **Event Timing:** `PerformanceEventTiming.duration` for trusted `keydown` on the focused Price slider, which is input → next paint, the INP definition. It has 8 ms granularity and only reports entries ≥ 16 ms.
- **rAF+task:** from `keydown.timeStamp` to a task queued after the next `requestAnimationFrame`. This counts main-thread work after the paint, so it overestimates.
- **2nd rAF:** the earlier §7 method (native setter + `input` event → second rAF).

| Scenario                                                           | Metric       | n   | first | median | p95   | max   | > 100 ms                                                   |
| ------------------------------------------------------------------ | ------------ | --- | ----- | ------ | ----- | ----- | ---------------------------------------------------------- |
| Real route, 6 listings; Arrow ×40 then End/Home ×10                | Event Timing | 50  | 24    | 24     | 32    | 32    | 0                                                          |
| same                                                               | rAF+task     | 50  | 7.8   | 4.2    | 7.5   | 9.5   | 0                                                          |
| 200 synthetic listings (LCG seed 17, mocked); Arrow/End/Home cycle | Event Timing | 40  | 32    | 48     | 72    | 72    | 0                                                          |
| same                                                               | rAF+task     | 40  | 19.1  | 58.2   | 102.8 | 104.5 | 7 (all on `End`, a 0→100 jump that reorders all 200 cards) |
| 200 synthetic listings; §7 method (values 80/10/55/30)             | 2nd rAF      | 40  | 29.9  | 29.9   | 88.8  | 91.5  | 0                                                          |

Raw values (ms):

- Event Timing, 200 listings: `32,40,40,48,40,32,64,56,48,32,72,64,48,40,72,64,40,40,72,56,48,40,72,64,48,40,72,56,40,40,72,56,48,40,72,56,48,32,64,64`
- rAF+task, 200 listings: `19.1,16.6,27.9,31.5,19.5,48.3,94.6,93.5,54.8,38.7,101.5,91.7,58.2,39.5,104.5,88,58.3,37.4,100.3,89.7,57.8,40.1,102.5,86,55.5,41.8,102.8,87.6,56.9,39.2,102.2,90.7,55.3,40.5,103.7,99.4,59.6,38.3,90.4,87.5`
- 2nd rAF, 200 listings: `29.9,82.7,33.7,22.9,28.2,81.8,33.3,23.3,27.4,85.4,32.8,23.1,29,85.1,33.5,23,29.6,91.5,32.8,24.2,29.5,88.8,33.2,23.1,29.2,89.9,33.8,23,28,77.3,30.9,21.5,27.3,87.4,31,22.6,81.6,32.6,24.7,23.7`

**Reading:** input → next paint stays under 100 ms in every run, at both sizes (max 72 ms at 200 cards). The rAF+task metric, which also counts main-thread work after that paint, reaches 100–104.5 ms on the 7 full-range `End` jumps with 200 cards. That case is real-world rare (Results normally has tens of listings) but is recorded as a margin warning, not hidden. Desktop-class machine only (Apple M4); no phone-class CPU.

## Final round on `feat/17-results-page` after #37 and #39 merged (2026-12-14 UTC)

- **Merges:** PR #37 merged as `76e453e` and PR #39 as `7b794a3` (`gh pr view`). `origin/main` was merged into #17 at `26b94e8` with a normal merge and no conflicts. The downstream branches (#31, #35, #36) were not touched.
- **Contract tests recovered:** `src/app/results/search-contract.test.ts` (`6d3395e`), the same 6 tests. Correction to the section above: the file had been left **untracked** in the integration worktree, not committed to `tmp/17-37-integration`. It was copied unchanged. No fixture changes were needed beyond `9f4e773`.
  - **Scope:** these tests drive the real `handleSearch` in process with the recorded provider fixture and **in-memory** cache and limiter stores.
  - **PostgreSQL coverage elsewhere:** the Postgres-backed stores are covered by #14's `prisma-stores.test.ts`, which runs on the local `dealpilot_test`. The full HTTP route with the Postgres cache is covered by the browser check below.
- **Gates at `6d3395e`** (with `DATABASE_URL` set to the local Docker `dealpilot_test`; no DB test skipped):
  - lint, format:check and typecheck: exit 0;
  - test:coverage: exit 0, 30 files, 434 tests; statements 96.43%, branches 94.91%, functions 97.72%, lines 97.31%;
  - audit: 0 vulnerabilities;
  - `npm run build`: exit 0 (`ƒ /api/search`, `◐ /results`), with no server running.
- **Browser, production `next start` of #17 itself** (Playwright MCP, `localhost:3017`; provider fixture preload; local `dealpilot_test`):

| Check                                             | How exercised                                                                                                                                                 | Result                                                                                                                                                                                      |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Renders returned listings                         | Real handler; fresh query `noise cancelling headphones`; 1 provider call (fixture)                                                                            | 200, 6 listings, `cached: false`. 3 ranked cards within $200, "Over your $200.00 budget" section, no source notice. Screenshot `real-route-results.png` (replaced with this run).           |
| Repeat load                                       | Real handler                                                                                                                                                  | `cached: true`, 6 listings, served from Postgres `SearchCache` with no provider call                                                                                                        |
| No extra search request                           | Real handler                                                                                                                                                  | 1 request on load. Still 1 after: Lowest price preset (pressed, then released by a Quality slider change), budget 150 (2 ranked), budget cleared (6 ranked), 20 keyboard slider steps.      |
| All sources failed: error                         | Real handler (`fail…` → provider HTTP 500)                                                                                                                    | 200 `failedSources: [{ google-shopping, error }]`; alert "No source responded. These sources failed: Google Shopping."                                                                      |
| All sources failed: timeout                       | Real handler (`slow…` → 9.5 s provider)                                                                                                                       | Same alert, with `reason: "timeout"`, after 8.07 s                                                                                                                                          |
| Partial success (some listings + a failed source) | **Fixture injection**: the real handler's body, with `failedSources` added by `page.route`. The real handler cannot produce it with one source and one query. | Notice "Google Shopping timed out. Showing listings from the other sources."; 3 ranked cards kept. Handler-level partial success (two sources) is covered by the contract test, in process. |

- **Console:** only the fixture `serpapi.com` images blocked by the MCP's `--allowed-origins`, and the `/compare?_rsc` 404 prefetch (`/compare` is #19).
- **Still open:** homepage → Results (#16 has no PR). The 200-listing post-paint latency margin (7 of 40 full-range jumps reached 100–104.5 ms on the stricter metric; input → next paint stays at most 72 ms) is unchanged and was not re-measured: the merge did not touch Results rendering code.
