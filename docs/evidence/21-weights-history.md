# Evidence: #21 Saved default weights and search history

Branch `feat/21-weights-history`, worktree `../DealPilot-21-weights-history`, cut from `origin/main` at `7388986`. Plan: [`docs/plans/21-weights-history.md`](../plans/21-weights-history.md).

## 1. Acceptance criteria

| AC                                                                                 | Status | Tests                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC1 `PATCH /api/me/weights` saves weights; they load as defaults on the next visit | Pass   | `src/app/api/me/weights/handler.test.ts`, `src/lib/db/weights-history.test.ts` (Postgres), `src/app/results/SaveWeights.test.tsx`, `src/app/results/results-params.test.ts`; browser §4     |
| AC2 `GET /api/history` returns the last 10 searches; older rows are trimmed        | Pass   | `src/app/api/history/handler.test.ts`, `src/lib/db/weights-history.test.ts` (11th search leaves 10, rows deleted), `src/app/api/search/handler.test.ts` (which requests record); browser §4 |
| AC3 Both routes require a session                                                  | Pass   | 401 tests in both handler tests; the user id comes only from the session (a forged body `userId` gets 400, a `?userId=` is ignored)                                                         |

## 2. Decisions (confirmed with the user before implementation)

- The shopper saves weights explicitly with a "Save as my default" button (signed-in only). Moving sliders never calls the network.
- Starting weights on Results come from the URL `w=` first, then the saved weights, then 30/45/25. Compare's "Back to results" now carries `w=`.
- History is written only by `POST /api/search`, and only when the request sends `recordHistory: true`. Results sends it; Compare does not. A row is written only for a signed-in user and a 200 response (fresh or cached).
- There is one row per (user, query) (new `@@unique`, migration `20261214015503_search_history_unique_query`, generated with `prisma migrate dev` on the local test DB). Repeating a search moves its row to the top. Pruning to 10 runs in the same transaction, under a per-user row lock.
- No history UI is included (no design exists; the Search page #16 can show it).

## 3. TDD commits

| Cycle                                               | Red                  | Green     |
| --------------------------------------------------- | -------------------- | --------- |
| Weights schema                                      | `be3fe58`            | `25f3bf4` |
| Initial weights precedence, `w=` on Back to results | `89ad2dc`            | `7a48f29` |
| PATCH weights / GET history handlers                | `093b3da`, `4cc2f98` | `fb4efb8` |
| Postgres weights and last-10 history                | `d8df8cf`            | `2f3d802` |
| Search records only on opt-in                       | `1324983`            | `4a9c69e` |
| Results start from saved weights, Save button       | `551b1be`            | `ed478af` |
| Review fix: log a failed session lookup             | `034ab7f`            | `7b32c94` |

The one refactor is `7899f26`, which types the test mocks. Every red commit body contains the real failing output.

## 4. Real-route browser check (Playwright MCP, signed in with the dev magic link)

The check used `next dev -p 3000` (Strict Mode on, so each Results load sends 2 search requests), the local Docker `postgres:16` `dealpilot_test`, the #19 SerpApi fixture preload (`docs/evidence/19/browser/serpapi-fixture-preload.mjs.txt`, no live provider call), a dummy `SERPAPI_API_KEY`, a random `AUTH_SECRET` and `AUTH_TRUST_HOST=true`. Route mocks were cleared first with `unrouteAll`. The magic link was read from the dev console into a scratch file outside the repository; it was never printed or committed.

| Step                                                                   | Result                                                                                                         |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| First visit `/results?q=wireless headphones`                           | Sliders at 30/45/25; "Save as my default" shown                                                                |
| Click Lowest price                                                     | 0 `PATCH` requests                                                                                             |
| Click Save                                                             | Exactly 1 `PATCH /api/me/weights`; "Saved as your default." shown ([screenshot](21/01-results-saved-1440.png)) |
| Leave (`/`), then open `/results?q=usb c hub`                          | Sliders at 70/20/10, Lowest price pressed: the saved weights were restored                                     |
| Open `/results?…&w=15-65-20`                                           | Sliders at 15/65/20: the URL weights win                                                                       |
| Results load (2 requests, both with `recordHistory`)                   | 1 history row                                                                                                  |
| Refresh Results                                                        | Still 1 row for the query, timestamp moved forward                                                             |
| Open Compare and refresh it (2 requests each, without `recordHistory`) | History unchanged ([screenshot](21/02-compare-weights-1440.png))                                               |
| Back to results                                                        | URL carries `w=70-20-10` and the ids; sliders at 70; the query moves to the top (cached search)                |
| `GET /api/history`                                                     | `["usb c hub", "wireless headphones"]`, newest first                                                           |

Not checked in the browser:

- The 401 responses from a cookie-less browser context. The tool permission prompt for that step was not approved in this session. Unit tests cover the 401s.
- An 11th search through the browser, which would hit the 20-per-10-minutes rate limit. The Postgres test covers it.

## 5. Gates (on the local test DB)

- `npm run lint`, `npm run format:check` and `npm run typecheck`: pass.
- `DATABASE_URL=…localhost:54421/dealpilot_test npm run test:coverage`: 524 passed, 96.99% statements / 94.84% branches. All 9 #21 Postgres tests ran; none were skipped.
- `npm audit --audit-level=high`: 0 vulnerabilities.
- `npm run build`: pass, with `/api/history` and `/api/me/weights` dynamic. The build ran after the dev server was stopped.

## 6. Independent review

- [Review 1](21/review-1-feature-reviewer.md): APPROVE WITH NITS. Finding 1 (Low) fixed; finding 2 documented; findings 3 and 4 deferred.
- [Review 2](21/review-2-feature-reviewer.md): APPROVE WITH NITS. Both fixes confirmed.

## 7. Follow-ups

- Weights that are not multiples of 5 are accepted (the same rule as Compare's `w=`).
- Signed-in Results makes one extra DB read before it streams.
- A history UI belongs with #16.
- When #15/#16 add AI queries, `recordHistory` should record the shopper's text and attributes, not the first generated query.
