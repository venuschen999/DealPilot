# Plan: Issue #25 — Playwright E2E and axe accessibility checks

Branch `feat/25-playwright-e2e` in worktree `../DealPilot-25-playwright-e2e`, created on 2026-12-13 with
`git worktree add -b feat/25-playwright-e2e ../DealPilot-25-playwright-e2e c154759`.
Base `c154759` = head of draft PR #31 (#19 Compare), which is stacked on draft PR #30 (#17 Results). #19 is unmerged, so this branch is stacked on it and its draft PR targets `feat/19-compare`.
This plan is committed before any test, config or workflow change.

## Issue

[#25](https://github.com/venuschen999/DealPilot/issues/25) — "End-to-end coverage of the main flows with fixtures instead of live APIs."

Acceptance criteria (verbatim):

1. Flows: search → results → compare; sign in → save → wishlist; both empty states
2. 0 critical axe violations on every page
3. Runs in CI

## Dependency status (checked 2026-12-13, after `git fetch origin`)

| Item                             | State                                    | Consequence for #25                                                                                                                                 |
| -------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| #19 Compare (draft PR #31)       | Open, head `c154759`                     | Base of this branch. Results → Compare and the Compare empty state are testable now.                                                              |
| #17 Results (draft PR #30)       | Open                                     | Below #19 in the stack.                                                                                                                             |
| #14 `POST /api/search`           | Open, no route                           | No server route exists. E2E mocks `POST /api/search` in the browser with `page.route` and `tests/fixtures/search/headphones-results.json`.         |
| #16 Search page                  | Open                                     | `/` is a placeholder. "search → results" starts at `/results?q=…`, not from the Search UI. Pending.                                                |
| #20 Wishlist + guest sign-in     | Open                                     | No heart, no wishlist page beyond a guard placeholder. "sign in → save → wishlist" and the Wishlist empty state are pending.                        |
| #26 Stryker (draft PR #34)       | Open, base `main`                        | Out of scope.                                                                                                                                       |
| Existing #25 branch or PR        | None                                     | —                                                                                                                                                   |

#25 therefore stays open after this PR (`Refs #25`, not `Closes`).

## Dependencies (approved by the user on 2026-12-13, via AskUserQuestion)

Exact devDependencies, no caret:

- `@playwright/test` **1.66.0** (released 2026-12-10; pulls `playwright` and `playwright-core` 1.66.0)
- `@axe-core/playwright` **4.14.1** (pulls `axe-core` ~4.14.1)

CI downloads Chromium with `npx playwright install --with-deps chromium`. No other dependency.

## Design

### Fixtures stay in the test layer

- The app gets no fixture code, flag or route. `e2e/support/search-mock.ts` intercepts `POST /api/search` in the browser with `page.route` and fulfills it with `tests/fixtures/search/headphones-results.json` (the same fixture the #17/#19 unit tests and Playwright MCP checks used). It counts calls so tests can assert the empty state makes none.
- Any other `/api/*` request the page makes fails the test (`route.abort` + recorded), so a test can never silently hit a real provider.
- The production build therefore cannot show sample listings: without the mock, `/results` shows the normal error state (no route exists yet).

### Server

- `playwright.config.ts` `webServer` runs `npm run start -- -p 3100` against an existing production build (`next build` is a separate, earlier step locally and in CI; the config never builds, so it never runs a build while a server is up). `reuseExistingServer: false` in CI.
- Env for the server: `AUTH_SECRET` (throwaway, per run), `DATABASE_URL` pointing at an unreachable throwaway URL is not needed if guests never touch the DB; the header's `getSession()` without a cookie does not query. Verified when running; if a DB is needed, the CI job gets a job-local `postgres:16` like the test job.
- Chromium only (desktop 1440×1000 and mobile 390×844 projects, matching DESIGN.md's 390 px rule).

### Tests (`e2e/`)

`e2e/compare.spec.ts`, test names cite the AC:

1. `US-5 AC1 + #25 AC1: results → select two → compare` — open `/results?q=wireless+headphones&budget=200`, header compare disabled at 0, select two cards (`aria-pressed`), tray link "Compare side by side" enabled, click it, `/compare?…ids=a,b…` shows a table with both titles and "BEST" marks.
2. `US-5 AC2: refreshing the compare URL keeps the comparison` — reload, same two columns, search re-run once (fixture).
3. `US-5 AC2: compare empty state makes no search call` — `/compare` shows "No products selected yet", 0 `/api/search` calls.
4. `#25 AC2: 0 critical axe violations` on each page exercised: `/results` (ready state, 2 selected), `/compare?ids=…` (populated), `/compare` (empty). `e2e/support/axe.ts` runs `AxeBuilder` with tags `wcag2a, wcag2aa, wcag21a, wcag21aa`, asserts no `critical` impact and attaches the full result JSON to the report; serious/moderate are logged in evidence, not gated (the AC says critical).

All run in both projects (1440 and 390).

### Scripts and config

- `package.json`: `"test:e2e": "playwright test"`.
- `.gitignore`: `/test-results/`, `/playwright-report/`, `/blob-report/`, `/playwright/.cache/`.
- ESLint/Prettier ignore the generated report dirs. `tsconfig` already includes `**/*.ts`, so `e2e/` and `playwright.config.ts` are typechecked.
- Vitest `include` is `src/**`, so it never picks up `e2e/*.spec.ts`.

### CI

New job `e2e` in `.github/workflows/ci.yml` (same triggers: `pull_request` and `push` to `main`; workflow-level `permissions: contents: read`; no secrets):

`checkout (persist-credentials: false)` → `setup-node` (`.nvmrc`, npm cache) → `npm ci` → `npx playwright install --with-deps chromium` → `npm run build` → `npm run test:e2e` → upload `playwright-report/` (always, 14 days). Throwaway `AUTH_SECRET` per run like the test job. No `continue-on-error`; existing jobs unchanged.

Because CI triggers only on PRs/pushes to `main`, a PR stacked on `feat/19-compare` gets no run; GitHub execution is pending retargeting to `main`.

## TDD note

E2E specs are tests of existing behaviour, not new logic; there is no production code change. The specs are first run against the built app and must fail for the right reason when the behaviour is broken: verified once by pointing a test at a wrong expectation (recorded in evidence), then fixed.

## Verification

`npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run test:coverage`, `npm audit --audit-level=high`, `npm run build` then `npm run test:e2e`. Evidence in `docs/evidence/25-playwright-e2e.md`; rubric rows for E2E + axe and CI stage 4 updated as "on `feat/25-playwright-e2e`, not merged".

## Remaining after this PR (keeps #25 open)

- Search → Results from the real Search UI (#16).
- Sign in → Save → Wishlist and the Wishlist empty state, and axe on `/wishlist` and the sign-in dialog (#20).
- Real `/api/search` instead of the browser mock (#14).
- GitHub execution of the `e2e` job (after retargeting to `main`).

## Addendum (2026-12-14): saved-weights scenario after #21 (PR #40) merged

Request: sign in through the local test authentication flow, open Results, save 70/20/10 as the default, open a fresh Results URL without `w=`, and verify that 70/20/10 comes back. Persistence must go through the real `PATCH /api/me/weights` route and the database.

### Sign-in under `next start`

The E2E server is a production build (`NODE_ENV=production`), where `sendMagicLink` sends mail through Resend and never prints the link. A real email can't be made deterministic in CI, and printing the link in production is off-limits (CLAUDE.md). So the test does what the email would carry:

1. Generate a random token in the test process. It is never logged.
2. Insert a `VerificationToken` row with `sha256(token + AUTH_SECRET)`, as Auth.js's `send-token` step does.
3. Open `/api/auth/callback/resend?token=…&email=…` in the browser with `page.evaluate(location.assign)`, so the URL is not a Playwright step title.

From step 3 on, everything is the app's own code:

- Auth.js consumes the token (single use) and creates the user (SHOPPER) and the `Session` row.
- Auth.js sets the HttpOnly `authjs.session-token` cookie.
- `auth()` reads the cookie on every request.

What this does not cover: the sign-in form's "Send link" request (Auth.js's `sendToken`: its `signIn` callback, token generation and `PrismaAdapter.createVerificationToken`, all bypassed because the test writes the row) and the email delivery. The test copies Auth.js's hashing; if upstream changes it, sign-in fails with `Verification` instead of passing falsely.

### Database

The scenario needs `DATABASE_URL` pointing at a local `*_test` database, which both the spec and `next start` read. The spec refuses any other host or name:

- **CI:** it fails rather than skips.
- **Locally:** it skips with a reason when the variable is missing.

Each run uses a unique random email, and the user row is deleted afterwards (cascade).

### Test shape

- **Before saving:** the test checks in the database that the user has no saved weights.
- **Saving:** on `/results?q=…`, it clicks the "Lowest price" preset (70/20/10), then "Save as my default". It waits for the real `PATCH /api/me/weights` to return 200 and for the "Saved as your default." status message.
- **After saving:** the database row holds `{price:70, quality:20, popularity:10}`.
- **Restore:** a fresh navigation to `/results?q=…` without `w=` shows the sliders at 70/20/10 with the "Lowest price" preset pressed. axe runs on the signed-in Results page.
- **Mocks:** `/api/search` stays mocked with the recorded fixture. The mock allows `PATCH /api/me/weights` through to the server.

### Artifacts

The signed-in spec sets `trace: "off"`, so no cookies, callback URL or network log reach `playwright-report/`. A sign-in error from Auth.js redirects to `/sign-in?error=…` without the token, and the helper fails there with only the error code. If the callback route itself crashed and rendered a page, the timeout's call log could contain the (single-use, 10-minute, random-user) link; accepted, since the database is discarded with the job.

### CI

The `e2e` job gets the same throwaway `postgres:16` service as the `test` job and runs `prisma migrate deploy` before the build. It keeps `contents: read`, `pull_request` only, and no secrets.

## Addendum (2026-12-14): wrong-match report flow after #22 (PR #36) merged

**Request:** from a Results card, open the report dialog, pick a reason, add a note, and submit it through the real `POST /api/flags`. The confirmation must appear. The stored row must be checked.

**Reused:**
- `signInWithMagicLink`, `testDatabaseUrl` and `deleteTestUser` from `e2e/support/test-auth.ts`.
- The recorded `/api/search` fixture.
- The rule that the test database must be local and named `*_test`.

The search mock now also lets `POST /api/flags` through to the server, and counts those calls.

**Test** (`e2e/report-match.spec.ts`, run at 1440 and 390 px):
1. Sign in as a new random user, then open `/results?q=wireless+headphones&budget=200`.
2. On the "Vellum H7 Noise Cancelling Headphones" card (Target), click "Not what you searched for?".
3. The "Report a wrong match" dialog opens, and axe runs with it open.
4. Choose "Wrong color or size", type a note, and submit.
5. Expect `POST /api/flags` to return 201, the dialog to close, and "Thanks, we'll review this listing" to appear on that card.
6. Check the `MatchFlag` row, filtered by this test's user id:
   - exactly one row;
   - `userId` equals the signed-in user;
   - `listingUrl` and the `listing` snapshot equal `listingSchema.parse(fixture listing)`;
   - `reason` is `WRONG_COLOR_OR_SIZE`, with the note;
   - `query` is `wireless headphones`;
   - `queryHash` is `searchHash(searchQueriesFor("wireless headphones"))`, computed with the app's own functions;
   - `attributes` is `{ budget: 200 }`;
   - `status` is `OPEN`.

**Isolation:** setup and cleanup touch only this test's own user, found by its unique email. Deleting the user cascades its sessions and `MatchFlag` rows. Nothing is deleted by pattern.

**Artifacts:** trace is off, as in the saved-weights spec.

## Addendum (2026-12-14): homepage search, Wishlist and the remaining axe scans after #16 (PR #44) and #20 (PR #48) merged

**Request:**
1. Homepage search → Results → Compare.
2. Sign in → save → Wishlist, and the empty Wishlist page.
3. Start the report test from the homepage, as #22 evidence.
4. axe on `/`, `/sign-in`, the sign-in dialog, `/wishlist` and `/admin`.

The existing desktop and mobile tests stay as they are.

### Deterministic AI and search
- **`/api/search`:** still answered in the browser from the recorded fixture. The mock now also records each request body, so a test can check the exact `queries` array that was sent.
- **`/api/extract`:** answered in the test worker by the route's real `handleExtract()` (review fix: first drafted with `extractAttributes()` alone), with the recorded model response (`tests/fixtures/anthropic/extract-valid.json`) replayed through the Anthropic SDK's `fetch` option. That is the same server code path the route runs, with no network call. The real route can't use a fixture under `next start`: without a key it only returns the fallback, whose query is the product name.
- **`/api/explain`:** answered in the test worker by the real `handleExplain()` with no model client, so it gives the template fallback. Results and Compare call it about 1 s after the page settles. Review fix: it first went through to the server, where it wrote `RateLimit` rows under one shared guest key.
- **Server keys:** the E2E server gets `ANTHROPIC_API_KEY=""` and `SERPAPI_API_KEY=""`. Even a request that got past the browser mock could not reach a live provider, and explain always answers with its template fallback.

### Pass-through routes
These reach the real server and database: `/api/auth/*`, `PATCH /api/me/weights`, `POST /api/flags`, `POST /api/wishlist` and `DELETE /api/wishlist/:id`. The server's `DATABASE_URL` is set explicitly to the checked `*_test` database (review fix). Any other API call is still aborted and fails the test.

### Sign-in helper
`signInWithMagicLink` takes a `callbackUrl` (default `/`), so a test can return to the URL the sign-in dialog would send. The test reads that URL from the dialog's own hidden `callbackUrl` input; it is never typed by hand.

### Tests
- **`e2e/search-flow.spec.ts`** (guest):
  1. Type a product, features, budget and color on `/`, then press Find deals. The attributes panel shows the generated queries and features. axe runs on the homepage in both states.
  2. Press Find deals again. Results opens with `q`, `qs`, `a` and `budget`. `POST /api/search` is sent exactly the generated queries.
  3. Select two listings, then Compare side by side.
- **`e2e/wishlist.spec.ts`** (signed in, own user):
  - As a guest, tap the heart on a Results card. The "Sign in to save {title} to your wishlist" dialog opens, and axe runs on it.
  - Sign in through the dialog's callback (`save=<id>`). The pending save runs through the real `POST /api/wishlist`, the confirmation banner appears and the heart is pressed.
  - The `WishlistItem` row belongs to the user and holds the listing's URL, title, price and snapshot.
  - `/wishlist` shows the row: current price, price when saved, and an Open listing link to the original URL in a new tab. axe runs on the page.
  - A new user's `/wishlist` shows the empty state; axe runs on it.
  - `/sign-in` as a guest is scanned with axe.
  - A user promoted to ADMIN in the test database opens `/admin`, which is scanned with axe.
- **`e2e/report-match.spec.ts`** (extended, #22):
  1. Start on `/`. Type shopper text that is not one of the generated queries, with several features. Add one more feature in Edit attributes, then press Find deals.
  2. Report a card. The row must keep:
     - the listing snapshot, reason and note;
     - `query`, the first query sent to `/api/search`;
     - `queryHash = searchHash(<the queries array the browser sent>)`;
     - the full edited attributes (category, color, connectivity, use case, every feature) plus `budget`.
  3. Whether the shopper's original typed text is kept anywhere in the row is checked once, by a diagnostic copy of the test that is not committed. If the app drops it, the evidence names the failing check and where the text is lost. A committed test would either fail CI or assert the gap as correct behaviour.

### Isolation
Each signed-in test creates and deletes only its own user, found by its unique email. Deleting the user cascades its sessions, wishlist items and flags. The admin test sets ADMIN on its own user only.
