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

## 9. Remaining before #25 can close

| Acceptance criterion         | Status                                                                                                                                                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| search → results → compare   | **Partial.** Results → Compare verified; the Search step starts at `/results?q=…` because `/` is still a placeholder (#16 open, no PR). `/api/search` exists on `main` (#14) but E2E uses the recorded fixture by design. |
| sign in → save → wishlist    | **Pending #20** (no heart, no save, no wishlist list, no guest sign-in dialog).                                                                                                                                           |
| both empty states            | **Partial.** Compare empty state verified; Wishlist empty state pending #20.                                                                                                                                              |
| 0 critical axe on every page | **Partial.** 3 page states × 2 viewports scanned, 0 critical. `/`, `/sign-in`, `/wishlist`, sign-in dialog, `/admin` not scanned.                                                                                         |
| Runs in CI                   | Job added; PR #35 targets `main` since 2026-12-14; result of the run on the published head is in the PR #35 description.                                                                                                  |

## 10. Update 2026-12-14: rebased onto `main` by merge

- PR #30 (`a3f31c4`) and PR #31 (`7388986`) are merged into `main`; #14 is closed. #16 and #20 are open with no branch or PR, so `/` and `/wishlist` are still placeholders and their flows cannot be tested.
- `git merge --no-ff origin/main` → `6ab751a`. Conflicts: `README.md` (env table: kept `main`'s rows incl. `SERPAPI_API_KEY`, re-added the E2E row) and `docs/project3-rubric.md` (took `main`'s, re-applied the #25 rows). `git diff origin/main --stat` then lists only #25 files (plan, evidence, `e2e/`, `playwright.config.ts`, `ci.yml` job, deps, ignore files, README row, CLAUDE.md notes, rubric rows).
- PR #35 retargeted to `main` (`gh pr edit 35 --base main`).
- Fixture check: `main`'s `tests/fixtures/search/headphones-results.json` already carries `cached: false`. `searchResponseSchema` accepts and drops `cached`. The E2E mock now validates the fixture at load (schema + boolean `cached`), so contract drift fails the suite instead of passing silently.
- Rebuilt (`npm ci`, `npm run build`, no server running), then `npm run test:e2e`: **8 passed** (4.7 s). axe: 0 violations of any impact on `/results?…&ids=aura-q45-amazon,vellum-h7-target`, `/compare?…ids=…` and `/compare`, at 1440 and 390 px.
- Flows exercised (each at 1440 and 390 px): `/results?q=wireless+headphones&budget=200` → select AuraSound Q45 + Vellum H7 → tray "Compare side by side" → `/compare`; reload of the comparison URL → "Back to results"; `/compare` with no ids (empty state, 0 search calls); `/results` with search answered 503 (no sample listings).

## 11. AI disclosure

Planned, implemented and verified by Claude Code (Claude Opus 5.5) in a side session started from the #19 session, with the user approving the two dependencies. All commands, results and logs above are from this session.
