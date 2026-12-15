# Evidence: Issue #25 — Playwright E2E and axe accessibility checks

Branch `feat/25-playwright-e2e` (worktree `../DealPilot-25-playwright-e2e`), draft PR #35. First stacked on `feat/19-compare`; since 2026-12-14 it is based on `main` (§10) and PR #35 targets `main`. Not merged. Written 2026-12-13 UTC, updated 2026-12-14 UTC. Plan: `docs/plans/25-playwright-e2e.md`.

## 1. Dependency check (2026-12-13, after `git fetch origin`)

| Item                          | State                      |
| ----------------------------- | -------------------------- |
| #19 Compare, PR #31           | Open draft, head `c154759` |
| #17 Results, PR #30           | Open draft                 |
| #14 `POST /api/search`        | Open, no route in the app  |
| #16 Search page               | Open, `/` is a placeholder |
| #20 Wishlist + sign-in dialog | Open                       |
| Existing #25 branch / PR      | None                       |

Worktree: `git worktree add -b feat/25-playwright-e2e ../DealPilot-25-playwright-e2e c154759`. No other branch or worktree was touched.

## 2. Dependencies

Approved by the user on 2026-12-13 (AskUserQuestion: "Approve both"), installed with `npm install -D -E`:

- `@playwright/test` 1.66.0 (+ `playwright`, `playwright-core` 1.66.0)
- `@axe-core/playwright` 4.14.1 (`axe-core` was already in the tree)

npm 11 dropped the `libc` fields of 48 optional native packages on install; they were restored from the previous lockfile, so the lockfile diff is only the new packages (+66 lines). `npm ci --dry-run` succeeds; `npm audit --audit-level=high`: 0 vulnerabilities.

## 3. What was added

| File                                                 | Purpose                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `playwright.config.ts`                               | Chromium, projects `desktop-1440` (1440×1000) and `mobile-390` (390×844). `webServer` = `next start -p 3100` on an existing build; it never builds. Throwaway `AUTH_SECRET`, `AUTH_TRUST_HOST=true` (Auth.js off Vercel).                                                  |
| `e2e/support/search-mock.ts`                         | Validates the fixture against `searchResponseSchema` plus a boolean `cached` (#14 contract) at load. `page.route("**/api/**")`: `POST /api/search` → `tests/fixtures/search/headphones-results.json`; `/api/auth/*` passes through; anything else is aborted and recorded. |
| `e2e/support/test.ts`                                | `test` with an auto fixture `api` that installs the mock for every test and fails the test on any unmocked API call.                                                                                                                                                       |
| `e2e/support/axe.ts`                                 | `AxeBuilder` with `wcag2a, wcag2aa, wcag21a, wcag21aa`; fails on any `critical` violation; logs every violation and attaches the full JSON to the HTML report.                                                                                                             |
| `e2e/compare.spec.ts`                                | 4 tests × 2 viewports (below).                                                                                                                                                                                                                                             |
| `.github/workflows/ci.yml`                           | New `e2e` job (§6).                                                                                                                                                                                                                                                        |
| `package.json`                                       | `test:e2e`: `playwright test`.                                                                                                                                                                                                                                             |
| `.gitignore`, `.prettierignore`, `eslint.config.mjs` | Ignore `test-results/`, `playwright-report/`.                                                                                                                                                                                                                              |
| `README.md`, `CLAUDE.md`                             | Env table row (`AUTH_TRUST_HOST`, `E2E_PORT`, E2E only); command and CI notes.                                                                                                                                                                                             |

No app code changed. The fixture is read only by `e2e/` and the existing unit tests; the app has no flag, route or import that can serve it.

## 4. Tests

| Test                                                                 | What it proves                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| US-5 AC1, #25 AC1: Results → select two → Compare side by side       | `/results?q=wireless+headphones&budget=200`: header compare disabled at 0; select AuraSound Q45 and Vellum H7 (`aria-pressed=true`); tray disabled at 1, "2 selected for comparison" at 2; URL holds both ids; tray link opens `/compare?…ids=…`; table caption "Side-by-side comparison of 2 products", both column headers, a BEST mark; exactly 1 search call for Compare. axe on Results and Compare. |
| US-5 AC2, #25 AC1: refreshing the comparison URL keeps both products | Same selection → Compare → `page.reload()`: same URL, same 2 columns; "Back to results" restores both pressed toggles.                                                                                                                                                                                                                                                                                    |
| US-5 AC2, #25 AC1: /compare with no ids shows the empty state        | "Compare products" + "No products selected yet", no table, **0** `/api/search` calls. axe on the empty state.                                                                                                                                                                                                                                                                                             |
| #25: the app has no built-in sample listings when search fails       | `/api/search` answered with 503 by the test (never passed through, so it cannot reach a live provider after #14); Results shows "Search is unavailable right now", no fixture title, no ranked list. Separately, `grep -rl AuraSound .next/static .next/server` finds 0 files, and nothing in `src/` imports `tests/fixtures`.                                                                            |

Negative check (the specs fail for the right reason): changing the empty-state expectation to `searchCalls === 1` failed with `Expected: 1, Received: 0` (`docs/evidence/25/logs/negative-check.log`), then reverted.

## 5. Local results (macOS, Node 24, Chromium headless shell 1259)

`npm run build` (exit 0, no `.env` present; `logs/gate-build.log`), then `npm run test:e2e` twice with no server of mine running during the build: **8 passed** both times (3.9–5.1 s), again after the review fixes (5.0 s), and again after merging `feat/19-compare` `f575e35` and rebuilding (4.1 s; `logs/gate-e2e.log`). The reviewer also ran `CI=1 npx playwright test --repeat-each=5`: 40 passed, 0 flaky.

### axe: pages scanned (both 1440 and 390 px)

| Page and state                                                                                       | Critical | Other violations                                                                                       |
| ---------------------------------------------------------------------------------------------------- | -------: | ------------------------------------------------------------------------------------------------------ |
| `/results?q=wireless+headphones&budget=200&ids=aura-q45-amazon,vellum-h7-target` (ready, 2 selected) |        0 | none (the serious `label-content-name-mismatch` found first was fixed on `feat/19-compare`, see below) |
| `/compare?q=wireless+headphones&ids=aura-q45-amazon,vellum-h7-target&…` (table, 2 products)          |        0 | none                                                                                                   |
| `/compare` (empty state)                                                                             |        0 | none                                                                                                   |

Not scanned (not exercised or not built yet): `/` (Search placeholder, #16), `/sign-in`, `/wishlist`, the guest sign-in dialog (#20), `/admin`, Results loading/error/no-results states, the Compare notices state.

**Finding (from #19, now fixed):** the first runs showed a pressed `CompareToggle` displaying "Comparing" while its accessible name stayed "Compare {title}", failing WCAG 2.5.3 Label in Name (axe impact _serious_, 2 nodes at each width). The #19 session fixed it on `feat/19-compare` (`0723112` [red], `6dab607` [green], `f575e35`): the name now follows the visible label ("Compare {title}" / "Comparing {title}"). This branch merged `feat/19-compare` at `f575e35` (normal merge, no rebase), changed the E2E toggle locator to `/^Compar(e|ing) {title}$/`, rebuilt and re-ran: **0 violations of any impact** on all three page states at both widths (`logs/gate-e2e.log`).

## 6. CI

`e2e` job in `.github/workflows/ci.yml`: checkout (`persist-credentials: false`) → `setup-node` (`.nvmrc`, npm cache) → `npm ci` → `npx playwright install --with-deps chromium` → `npm run build` → `npm run test:e2e` → upload `playwright-report/` (always, 14 days). Inherits workflow `permissions: contents: read`; triggers unchanged (`pull_request` and `push` to `main`, never `pull_request_target`); no secrets (per-run throwaway `AUTH_SECRET`, same pattern as the test job); no database. Existing jobs unchanged; no `continue-on-error`, no `|| true`, no threshold changes.

GitHub execution: none while PR #35 targeted `feat/19-compare` (the workflow runs only for PRs to / pushes on `main`). After the retarget to `main` (§10), see the PR #35 description for the run on the published head.

## 7. Gates (local)

| Gate                           | Result                                                                                                                                                                              | Log                   |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `npm run lint`                 | exit 0                                                                                                                                                                              | —                     |
| `npm run format:check`         | All matched files use Prettier code style                                                                                                                                           | —                     |
| `npm run typecheck`            | exit 0                                                                                                                                                                              | —                     |
| `npm test`                     | after merging `main` (§10): 33 files passed, 1 skipped; 475 tests passed, 5 skipped (`src/lib/search/prisma-stores.test.ts`, `describe.skipIf` without a test database; CI runs it) | `logs/gate-test.log`  |
| `npm run test:coverage`        | exit 0; after merging `main`: all files 94.44 / 94.62 / 93.80 / 94.67 (stmts/branch/funcs/lines); `src/lib/ranking` 100% (hidden by `skipFull`)                                     | `logs/gate-cov.log`   |
| `npm audit --audit-level=high` | 0 vulnerabilities                                                                                                                                                                   | `logs/gate-audit.log` |
| `npm run build`                | exit 0                                                                                                                                                                              | `logs/gate-build.log` |
| `npm run test:e2e`             | 8 passed                                                                                                                                                                            | `logs/gate-e2e.log`   |

## 8. Independent review

Project agent `ci-reviewer` (read-only, `.claude/agents/ci-reviewer.md`) reviewed `c154759..c4344d9`: **APPROVE WITH NITS**, no critical/high/medium findings. It re-ran lint, format, typecheck, coverage, audit, `npm ci --dry-run`, build and E2E, plus a 40-run repeat, and grepped the build for fixture content.

| #   | Finding (severity)                                                                                                          | Outcome                                                                                                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The "no sample listings" test dropped the mock, so after #14 it would hit the real route and possibly a live provider (Low) | **Fixed**: the test answers `/api/search` with 503 itself                                                                         |
| 2   | axe gates only critical; serious `label-content-name-mismatch` on the pressed compare toggle is untracked (Low)             | **Fixed on `feat/19-compare`** and merged here; axe now reports 0 violations on the scanned pages. Gate stays critical-only (AC2) |
| 3   | Chromium download not checksum-pinned (Low)                                                                                 | **Accepted and documented** in a `ci.yml` comment (no secrets, `contents: read`)                                                  |
| 4   | `mobile-390` is desktop Chromium at 390 px, no touch (Nit)                                                                  | **Documented** in `playwright.config.ts`                                                                                          |
| 5   | Evidence files uncommitted at review time (Nit)                                                                             | Committed with this file                                                                                                          |

## 9. #25 acceptance criteria (status as of §14)

| Acceptance criterion         | Status                                                                                                                                                                                                                      |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| search → results → compare   | **Done (§14).** `/` → attributes → Results → Compare, with the generated queries checked at `/api/search` (recorded fixtures for search and extraction).                                                                    |
| sign in → save → wishlist    | **Done (§14).** Guest heart → sign-in dialog → signed in through the dialog's callback → real `POST /api/wishlist` → `/wishlist` row with prices and Open listing → remove.                                                 |
| both empty states            | **Done.** Compare empty state (§4) and Wishlist empty state (§14).                                                                                                                                                          |
| 0 critical axe on every page | **Done (§14).** Every route: `/`, `/sign-in`, `/results`, `/compare`, `/wishlist`, `/account`, `/account-deleted`, `/admin`, `/admin/flags/:id`, plus the sign-in and report dialogs; 32 scans, 0 violations of any impact. |
| Runs in CI                   | Job added; PR #35 targets `main` since 2026-12-14; result of the run on the published head is in the PR #35 description.                                                                                                    |

## 10. Update 2026-12-14: rebased onto `main` by merge

- PR #30 (`a3f31c4`) and PR #31 (`7388986`) are merged into `main`; #14 is closed. #16 and #20 are open with no branch or PR, so `/` and `/wishlist` are still placeholders and their flows cannot be tested.
- `git merge --no-ff origin/main` → `6ab751a`. Conflicts: `README.md` (env table: kept `main`'s rows incl. `SERPAPI_API_KEY`, re-added the E2E row) and `docs/project3-rubric.md` (took `main`'s, re-applied the #25 rows). `git diff origin/main --stat` then lists only #25 files (plan, evidence, `e2e/`, `playwright.config.ts`, `ci.yml` job, deps, ignore files, README row, CLAUDE.md notes, rubric rows).
- PR #35 retargeted to `main` (`gh pr edit 35 --base main`).
- Fixture check: `main`'s `tests/fixtures/search/headphones-results.json` already carries `cached: false`. `searchResponseSchema` accepts and drops `cached`. The E2E mock now validates the fixture at load (schema + boolean `cached`), so contract drift fails the suite instead of passing silently.
- Rebuilt (`npm ci`, `npm run build`, no server running), then `npm run test:e2e`: **8 passed** (4.7 s). axe: 0 violations of any impact on `/results?…&ids=aura-q45-amazon,vellum-h7-target`, `/compare?…ids=…` and `/compare`, at 1440 and 390 px.
- Flows exercised (each at 1440 and 390 px): `/results?q=wireless+headphones&budget=200` → select AuraSound Q45 + Vellum H7 → tray "Compare side by side" → `/compare`; reload of the comparison URL → "Back to results"; `/compare` with no ids (empty state, 0 search calls); `/results` with search answered 503 (no sample listings).

## 12. Update 2026-12-14: saved-weights scenario after PRs #40 and #41 merged

**Sync.**

- PR #40 (#21, `450d606`) and PR #41 (`c40c22c`) are merged into `main`.
- `git merge origin/main` produced `662118d`, a normal merge with no force-push.
- Five files conflicted:
  - `package.json` and `package-lock.json`: kept both dev-dependency pairs (Playwright/axe and Stryker). `npm ci` installed them cleanly.
  - `eslint.config.mjs`: kept both ignore sets.
  - `CLAUDE.md`: both commands moved under Commands.
  - `docs/project3-rubric.md`: took `main`'s version and re-applied the #25 rows.
- The existing compare and axe specs are unchanged.

**Plan.** The addendum in `docs/plans/25-playwright-e2e.md`, committed as `2e01932` before the spec.

**Scenario.** `e2e/saved-weights.spec.ts`, run at 1440 and 390 px:

1. **Sign in.** Sign-in goes through Auth.js's own magic-link callback (`/api/auth/callback/resend`). The helper `e2e/support/test-auth.ts`:
   - stores a hashed `VerificationToken` for a random `e2e-<uuid>@example.test` address;
   - opens the link with `page.evaluate(location.assign)`.

   Auth.js then consumes the token, creates the SHOPPER user and its `Session` row, and sets the HttpOnly `authjs.session-token` cookie. The test checks the cookie's flags only, never its value, and checks the database row: SHOPPER, 1 session, no saved weights.

2. **Save.** On `/results?q=wireless+headphones`, the weights start at 30/45/25. The test clicks the "Lowest price" preset (70/20/10), then "Save as my default":
   - the real `PATCH /api/me/weights` returns 200;
   - "Saved as your default." appears;
   - `User.defaultWeights` reads `{price:70, quality:20, popularity:10}`, polled from Postgres.
3. **Restore.** A fresh `page.goto` to the same URL, without `w=`, shows sliders at 70/20/10 with "Lowest price" `aria-pressed=true`. axe then runs on the signed-in Results page: `results-signed-in`, 0 violations.
4. **Request counts.** Exactly 1 weights save went to the server. Both searches were answered by the recorded fixture; the search mock lets only `PATCH /api/me/weights` and `/api/auth/*` through.

**Isolated database.**

- `DATABASE_URL` must be a local `*_test` database. The spec skips locally without one and fails in CI.
- Locally: my own throwaway container `dealpilot-25-e2e-pg` (`postgres:16`, `127.0.0.1:54425`, `prisma migrate deploy`).
- In CI: a job-local `postgres:16` service.
- After the runs, `User`, `Session` and `VerificationToken` each have 0 rows.

**Coverage gap (stated honestly).** Under `next start`, the "Send link" request is not exercised. That covers Auth.js `sendToken`: its `signIn` callback, token generation, `createVerificationToken` and the Resend email. A production build only emails the link, so the test writes the token row itself.

**Credentials kept out of artifacts.**

- `trace: "off"` for this spec, and the cookie value is never read.
- The link never appears as a step title.
- A bad token fails fast with `sign-in failed: Verification`. The URL has no token in it.
- Decoded `playwright-report/index.html` (embedded zip) and grepped `test-results/` and the logs for `callback/resend`, `session-token`, `token=` and the test email: 0 hits.
- Residual risk, accepted: if the callback route itself crashed and rendered a page, the `waitForURL` timeout's call log could include the single-use link. It expires after 10 minutes, belongs to a random user, and the database is discarded.

**Negative checks.**

- With the save step removed, the test fails with `Expected: "70" / Received: "30"` (`logs/negative-check-saved-weights.log`).
- With a wrong token hash, it fails with `sign-in failed: Verification` (`logs/negative-check-bad-token.log`).

**Local results.** Run after `npm ci` and `npm run build`, with no server running. Logs are in `docs/evidence/25/logs/`.

| Check                                     | Result                                                                        |
| ----------------------------------------- | ----------------------------------------------------------------------------- |
| lint, format:check, typecheck             | exit 0                                                                        |
| `npm test` (no database)                  | 37 files passed, 2 skipped; 513 tests passed, 14 skipped                      |
| `test:coverage` with the `_test` database | 39 files, 527 tests passed; 96.99% statements                                 |
| `npm audit --audit-level=high`            | exit 0. 3 moderate advisories (minimatch via Stryker, from `main`), none high |
| `npm run build`                           | exit 0                                                                        |
| `npm run test:e2e`                        | **10 passed**: 4 compare/axe tests and 1 saved-weights test, × 2 viewports    |

axe ran 8 scans, all with 0 violations:

- `/results?…&ids=…` (guest)
- `/compare?…ids=…`
- `/compare`
- `/results?q=…` signed in

Each of these ran at 1440 and 390 px.

**CI.** The `e2e` job now has:

- a `postgres:16` service, the same block as the `test` job;
- `DATABASE_URL`;
- `prisma migrate deploy` before the build.

It still has `contents: read`, `pull_request` only, no secrets, and no gate changes. The run on the published head, with its link and test count, is in the PR #35 description.

**Independent review.** The `ci-reviewer` agent returned APPROVE WITH NITS, with no Critical, High or Medium findings. Its six findings and what was done:

| #   | Finding                                                          | Severity | Done                                                                                                |
| --- | ---------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------- |
| 1   | `CLAUDE.md` said the `e2e` job had no database                   | Low      | Fixed: corrected the line, and noted the `DATABASE_URL` need under the `test:e2e` command           |
| 2   | Token could reach a timeout log if sign-in hung                  | Low      | Fixed: the helper now also stops on `/sign-in` and fails with the error code; plan wording softened |
| 3   | `afterEach` added a second, confusing error after a failed guard | Nit      | Fixed: guarded, with `try/finally` around the disconnect                                            |
| 4   | Duplicated service block                                         | Nit      | Fixed: "keep in sync" comment added                                                                 |
| 5   | Coverage-gap wording was imprecise                               | Nit      | Fixed: plan now names everything `sendToken` covers                                                 |
| 6   | Commit `12380b1` uses `ci(e2e):`, which is not a CLAUDE.md type  | Nit      | Not rewritten, since history is never force-pushed; later commits use `chore(ci)` or `test(e2e)`    |

**Still outstanding for #25:**

- Homepage search: blocked on #16.
- Sign in → save → wishlist and the Wishlist empty state: blocked on #20.
- axe on `/`, `/sign-in`, `/wishlist`, the sign-in dialog and `/admin`.

## 13. Update 2026-12-14: wrong-match report flow after PR #36 merged

**Sync.**

- PR #36 (#22) is merged into `main` as `32b262e`.
- `git merge origin/main` produced `784aee6`, a normal merge.
- The only conflict was in `docs/project3-rubric.md`: I took `main`'s Testing table and kept the #25 E2E row.

**Plan.** The second addendum in `docs/plans/25-playwright-e2e.md`, committed before the spec.

**Test.** `e2e/report-match.spec.ts` runs at 1440 and 390 px. It reuses the sign-in helper, the `*_test` database guard and the recorded `/api/search` fixture. The search mock lets `POST /api/flags` through to the real server and counts those calls.

1. Sign in as a new random `e2e-<uuid>@example.test` user, then open `/results?q=wireless+headphones&budget=200`.
2. On the "Vellum H7 Noise Cancelling Headphones" card, click "Not what you searched for?".
3. The "Report a wrong match" dialog opens with the listing named and "Submit report" disabled. **axe runs with the dialog open** (`results-report-dialog`): 0 violations.
4. Choose "Wrong color or size", type a note, and submit. The real `POST /api/flags` returns **201**, the dialog closes, and the card shows "Thanks, we'll review this listing".
5. Check the database. The user has exactly 1 `MatchFlag` row, with:
   - `userId` = the signed-in user;
   - `listingUrl`, and a `listing` snapshot equal to `listingSchema.parse(fixture listing)`;
   - `reason` `WRONG_COLOR_OR_SIZE`, with the note;
   - `query` `wireless headphones`;
   - `queryHash` = `searchHash(searchQueriesFor("wireless headphones"))`, computed with the app's own functions;
   - `attributes` `{budget: 200}`;
   - `status` `OPEN`, `resolution` null.

   The test also asserts that `searchQueriesFor(q)` is still `[q]`, the single-query flow in place until #16.

6. Exactly 1 report call and 1 search call.

**Isolation.**

- Setup and cleanup touch only this test's own user, found by its unique email. Deleting it cascades its sessions and flags. Nothing is deleted by pattern.
- `--repeat-each=4 --workers=4` gave 8 passed (`logs/report-isolation-repeat.log`).
- Afterwards `User`, `Session`, `MatchFlag` and `VerificationToken` each have 0 rows.

**Negative check.** With the note left untyped, the row check fails with `"note": null` vs the expected note (`logs/negative-check-report-note.log`).

**Credentials.** Trace is off. `callback/resend`, `session-token` and `token=` appear 0 times in the decoded HTML report, in `test-results/` and in the E2E log.

**Local results.** Run after `npm ci` and `npm run build`, with no server running.

| Check                              | Result                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| lint, format:check, typecheck      | exit 0                                                                         |
| `npm test` (no database)           | 42 files passed, 2 skipped; 575 passed, 17 skipped                             |
| coverage with the `_test` database | 44 files, 592 passed; 98.01% statements                                        |
| `npm audit --audit-level=high`     | exit 0. 3 moderate advisories (Stryker's minimatch), none high                 |
| `npm run build`                    | exit 0                                                                         |
| `npm run test:e2e`                 | **12 passed**: 4 compare/axe, 1 saved-weights and 1 report test, × 2 viewports |

axe ran 10 scans, all with 0 violations, each at 1440 and 390 px:

- `/results?…&ids=…`
- `/compare?…ids=…`
- `/compare`
- `/results` signed in
- `/results` with the report dialog open

**CI.** The run on the published head, with its link and test count, is in the PR #35 description.

**Still open:**

- #22 stays open until #16 passes the full extracted attributes and they are verified in a browser.
- #25 stays open for homepage search (#16), and for sign in → save → wishlist and the Wishlist empty state (#20).

## 14. Update 2026-12-15: homepage search, Wishlist, #22 from the homepage, and every page under axe

### Merge

- `origin/main` was at `ff9309a`. It brings in 14 merged PRs since round 5, among them #42 (extract API), #44 (Search page, #16), #45 (explanations), #48 (Wishlist, #20), #54 and #55 (admin), #58 (dialog "Check your email") and #65 (magic-link rate limit).
- Merged normally as `d2f4c49`. There was one conflict, in the README environment-variable table: I took `main`'s table and kept the #25 E2E row.
- The existing 12 tests passed unchanged on the merged build before any new test was added.

### Deterministic inputs (plan addendum, `6e2c424`)

| Call                           | In E2E                                                                                                                                                                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/search`             | Answered in the browser from `tests/fixtures/search/headphones-results.json`. Every request's `queries` array is recorded.                                                                                                                             |
| `POST /api/extract`            | Answered in the test worker by the route's real `handleExtract()`, with `tests/fixtures/anthropic/extract-valid.json` replayed through the Anthropic SDK's `fetch` option and an in-memory, unlimited rate limiter. No network and no database writes. |
| `POST /api/explain`            | Answered in the test worker by the real `handleExplain()` with no model client, so it gives the template fallback. `search-flow.spec.ts` asserts every answer is `200` with `source: "fallback"`.                                                      |
| wishlist, flags, weights, auth | Real routes and the real `*_test` database.                                                                                                                                                                                                            |

The E2E server (`playwright.config.ts`) gets empty `ANTHROPIC_API_KEY`, `SERPAPI_API_KEY`, `AUTH_RESEND_KEY` and `AUTH_GOOGLE_*`, so even a request that got past the browser mock could not reach a live model or provider, and no test run can send email. Its `DATABASE_URL` is set explicitly to the checked local `*_test` database; with no such database it gets an address that never connects, so `.env` can't supply one. Locally without a database: 12 guest tests pass and the 10 signed-in tests skip.

### New and changed tests (each at 1440 and 390 px)

| Test                                                                      | What it proves                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `search-flow.spec.ts`: homepage search → Results → Compare                | The shopper types product, features, budget and color on `/`, then presses Find deals. `POST /api/extract` gets exactly those fields. The attributes panel shows the model's two features, the typed color, the budget and both generated queries. The second Find deals opens Results with `q` = query 1, `qs` = query 2, `budget=200` and `a` = the confirmed attributes. `POST /api/search` is sent exactly the generated queries. Selecting two listings and Compare side by side opens the comparison table, and Compare re-runs the same queries. axe: `home`, `home-attributes`, `compare-from-home`.                                                                                                                                                                   |
| `wishlist.spec.ts`: guest heart → sign in → saved → Wishlist row → remove | As a guest, the heart opens "Sign in to save Vellum H7… to your wishlist" (axe `sign-in-dialog`). The dialog's own hidden `callbackUrl` is `/results?…budget=200&save=vellum-h7-target`. Signing in through that URL returns to Results, the pending save goes through the real `POST /api/wishlist` (201), the banner says "…was saved to your wishlist.", the heart is pressed, and `save=` leaves the URL. The `WishlistItem` row belongs to the user, with the URL, title, platform, `priceAtSave` 139.5 and the listing snapshot. `/wishlist` shows "$139.50" and "$139.50 when saved", with Open listing linking to the original URL in a new tab (axe `wishlist`). Remove goes through the real `DELETE /api/wishlist/:id`, the empty state appears, and 0 rows remain. |
| `wishlist.spec.ts`: a new shopper's empty Wishlist                        | "Your wishlist is empty", Start a new search → `/`, no rows, no search call. axe `wishlist-empty`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `pages-a11y.spec.ts`: guest pages                                         | A guest opening `/wishlist` is redirected to `/sign-in?callbackUrl=%2Fwishlist` (axe `sign-in`). `/account-deleted` is also scanned (axe `account-deleted`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `pages-a11y.spec.ts`: `/account`, then `/admin` as shopper and admin      | Signed in: `/account` (axe `account`). As a shopper, `/admin` shows the 403 screen with no admin content. After setting ADMIN on this test's own user in the database, `/admin` is scanned (axe `admin`), then `/admin/flags/:id` for a flag of this user (axe `admin-flag-review`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `report-match.spec.ts`: rewritten to start from the homepage (#22)        | See below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

### #22 evidence: report started from the homepage

The shopper types:

- Product "comfy headphones for long-haul flights";
- Features "Strong noise cancelling, long battery life";
- Max budget 200;
- Color "Midnight blue".

The model fixture generates the queries `over-ear wireless ANC headphones black bluetooth` and `noise cancelling travel headphones`. The shopper's text is not one of them, and the test asserts that. The shopper then adds a third feature, "Folds flat for travel", in Edit attributes, and confirms. On Results they report the Vellum H7 card as "Wrong color or size" with a note. `POST /api/flags` returns 201 and the card shows "Thanks, we'll review this listing".

The stored `MatchFlag` row (the only row for the test's user):

| Field                      | Expected and verified                                                                                                                                                                                                                                                                                                                     |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `userId`                   | the signed-in user                                                                                                                                                                                                                                                                                                                        |
| `listing`, `listingUrl`    | `listingSchema.parse(<fixture listing>)`                                                                                                                                                                                                                                                                                                  |
| `query`                    | `over-ear wireless ANC headphones black bluetooth`, the first query sent to `/api/search`                                                                                                                                                                                                                                                 |
| `queryHash`                | `searchHash(<the exact queries array the browser sent to /api/search>)`, taken from the mock's record of the request, not rebuilt from constants                                                                                                                                                                                          |
| `attributes`               | deep-equal to `{ category: "Over-ear headphones", color: "Midnight blue", connectivity: "Bluetooth", useCase: "Travel", features: ["Active noise cancelling", "Long battery life", "Folds flat for travel"], budget: 200 }`: every confirmed attribute, including the typed color that overrode the model's and the feature added by hand |
| `reason`, `note`, `status` | `WRONG_COLOR_OR_SIZE`, the note, `OPEN`                                                                                                                                                                                                                                                                                                   |

**Finding: the shopper's original typed text is not stored.**

- **Check:** a one-off copy of the test, run once locally and not committed, asserted that the row contains "comfy headphones for long-haul flights". It **fails** (`logs/22-original-text-check.log`): the text appears nowhere in the row.
- **Where it is lost:** `goToResults` in `src/app/use-search-flow.ts` builds the Results URL with `resultsHrefFor({ ...edited, budget, platforms })` (`src/lib/search-form/attributes.ts`). It passes the generated queries and the edited attributes, but not `fields.product`, and the URL has no parameter for it. Results, and the report sent from it, never see the typed text.
- **Effect:** `POST /api/flags` stores `query` = the first generated query. `MatchFlag` has no field for the shopper's text.
- **What is kept:** the typed color and budget survive as attributes. The typed features text goes to the model, which returns its own feature list; that list, as confirmed, is what gets stored.

### Negative checks (one-off copies, not committed)

- **Report without the hand-added feature:** the `attributes` deep-equal fails (`- Expected - 1`; `logs/negative-check-report-attributes.log`).
- **Sign-in through a callback without `save=`:** no `POST /api/wishlist` is sent, and the test times out waiting for it (`logs/negative-check-wishlist-save.log`).

### Local results

| Check                                  | Result                                                                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run build`                        | OK (`logs/gate-build.log`)                                                                                                                                   |
| `npm run test:e2e`                     | **22 passed**, × 2 viewports: 4 compare, 1 homepage search flow, 1 saved-weights, 1 report from homepage, 2 wishlist, 2 page-axe tests (`logs/gate-e2e.log`) |
| `--repeat-each=3`                      | 66 passed                                                                                                                                                    |
| Rows left in the test database         | 0 in `User`, `Session`, `MatchFlag`, `WishlistItem` and `VerificationToken`                                                                                  |
| Credential scan                        | 0 hits for `callback/resend`, `session-token` or `token=` in the decoded HTML report, `test-results/` and `logs/`                                            |
| lint, `format:check`, typecheck        | OK                                                                                                                                                           |
| `npm test`                             | 1089 passed, 44 skipped (database suites skip without `DATABASE_URL`; `logs/gate-test.log`)                                                                  |
| `npm run test:coverage`, test database | 1133 passed; 98.35 % statements (`logs/gate-cov.log`)                                                                                                        |
| `npm audit --audit-level=high`         | exit 0; 3 moderate advisories (`logs/gate-audit.log`)                                                                                                        |

### axe: pages actually scanned

Each page state was scanned at 1440 and 390 px: 16 states, 32 scans, **0 violations of any impact**.

| Page               | Scan labels                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| `/`                | `home` (form filled), `home-attributes` (attributes panel open)                                   |
| `/sign-in`         | `sign-in`                                                                                         |
| Sign-in dialog     | `sign-in-dialog` (guest heart on Results)                                                         |
| `/results`         | `results-two-selected` (guest), `results-signed-in`, `results-report-dialog` (report dialog open) |
| `/compare?ids=`    | `compare-two`, `compare-from-home`                                                                |
| `/compare`         | `compare-empty`                                                                                   |
| `/wishlist`        | `wishlist` (one row), `wishlist-empty`                                                            |
| `/account`         | `account`                                                                                         |
| `/account-deleted` | `account-deleted`                                                                                 |
| `/admin`           | `admin`                                                                                           |
| `/admin/flags/:id` | `admin-flag-review`                                                                               |

**Not scanned:** the magic-link "Check your email" and "You're signed in" states. A production build only reaches them after Resend sends the email.

### Other finding (outside #25, for the admin issues)

A signed-in shopper opening `/admin` sees the 403 screen, but the HTTP status is **200**, not 403. `requireAdmin` runs inside a `<Suspense>` boundary (`src/app/admin/page.tsx`), after the 200 shell has started streaming under `cacheComponents`, so `forbidden()` can only render its UI. No admin content is shown; the test asserts the screen and the absence of the Admin heading. PRD US-9 AC1 says "others get 403". This was not changed here.

## 15. Update 2026-12-15: report E2E after PR #66 (#22 typed text)

- **State checked on GitHub:**
  - PR #66 merged as `c0e1f02`; PR #35 merged as `93430c3`, at head `2a9ac0f`.
  - CI on `main` at `93430c3` (run 49616171481) failed only `e2e/report-match.spec.ts`, at both widths. The test expected `query` = the first generated query, and #66 now stores the shopper's typed text. The other 20 E2E tests and every other job passed.
- **Fix** (branch `fix/22-report-e2e-typed-text`, from `main`; plan in `docs/plans/22-report-e2e-typed-text.md`):
  - `report-match.spec.ts` now asserts `MatchFlag.query` = "comfy headphones for long-haul flights", the text typed in Product.
  - `queryHash` is still `searchHash(<the exact queries array sent to /api/search>)`, and `attributes` still deep-equals every confirmed attribute plus the budget.
  - The typed text is still asserted not to be one of the sent queries.
  - `search-flow.spec.ts` asserts `t` = the typed text in the Results URL.
- **Local results:**
  - Build OK. `npm run test:e2e`: **22 passed**, axe 32 scans with 0 violations (`logs/gate-e2e-22-typed-text.log`).
  - lint, format and typecheck OK. `npm test`: 1098 passed, 44 skipped.
  - Rows left in the test database: 0. Credential strings in the log: 0.
- **#22 result:** the original-text check that failed in §14 (`logs/22-original-text-check.log`) is now a committed assertion, and it passes.

## 11. AI disclosure

Planned, implemented and verified by Claude Code (Claude Opus 5.5) in a side session started from the #19 session, with the user approving the two dependencies. All commands, results and logs above are from this session.
