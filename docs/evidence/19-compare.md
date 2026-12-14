# Evidence: Issue #19 — compare tray and `/compare` page

Branch `feat/19-compare`, stacked on draft PR #30 (`feat/17-results-page`). Not merged. Every number below comes from a command or tool call in the implementing session (2026-12-12); raw logs are in `docs/evidence/19/logs/` and `docs/evidence/19/browser/`.

## 1. Session and tooling

- Session started in the worktree root: `pwd` and `git rev-parse --show-toplevel` were both `/Users/collinscao/Documents/ai coding/project3/DealPilot-19-compare` (2026-12-12T21:18:47Z).
- `implement-issue` skill: the parent session passed `/implement-issue 19 --status` as text; it did not expand natively, so it was loaded with the Skill tool (`Launching skill: implement-issue`).
- `feature-reviewer` subagent type: listed in the session's agent types and used for both reviews (§8).
- Playwright MCP (`.mcp.json`, `@playwright/mcp@0.0.86`): `mcp__playwright__*` tools were available and used for every browser check (§7).
- Stop hook (`.claude/hooks/quality-gate.mjs`): configured in `.claude/settings.json`; this record does not claim an observed firing.

## 2. Worktree

| Item                                | Value                                                                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Command (run by the parent session) | `git worktree add -b feat/19-compare "../DealPilot-19-compare" origin/feat/17-results-page`, then `git branch --unset-upstream` |
| Created                             | 2026-12-11T23:29:23Z                                                                                                            |
| Base                                | `7434460` = head of draft PR #30 (#17)                                                                                          |
| Other worktrees (unchanged)         | `DealPilot` (`feat/10-ci`), `DealPilot-11-deployment`, `DealPilot-17-results-page`                                              |

`feat/17-results-page` and its worktree were not modified. No parallel development is claimed: #17's last commit (`7434460`) came before this branch was created, and no other session edited these files while #19 was being built.

## 3. Dependency status (2026-12-12)

| Issue                  | State                         | Effect                                                                                                   |
| ---------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| #17 Results page       | Open, draft PR #30 (CI green) | Base branch; its components and search client are reused                                                 |
| #14 `POST /api/search` | Open, no branch               | No lookup by id. `/compare` re-runs the search through #17's provisional client; **integration pending** |
| #18 / #20 / #21        | Open                          | Recommendation summary + pros/cons, Saved heart, and "Top picks from your last search" are not rendered  |

Missing contract, stated in the plan: listings are not persisted, so `/compare` depends on (1) #14 serving an identical query from its 30-minute cache and (2) `Listing.id` being stable across those responses. If either fails, the page shows the "no longer in these results" notice instead of wrong data. No sample listings are shown in production: the only listing data in this branch is `tests/fixtures/search/headphones-results.json`, which tests and the browser mock use.

No dependencies were added (`package.json` unchanged).

## 4. Human decisions (AskUserQuestion, 2026-12-12)

1. Compare data: **re-run the search**. The URL carries `q`, `ids`, `budget` and `w`.
2. Weights and budget: **in the URL** (`w=30-45-25`; invalid → defaults).
3. BEST ties: **mark all tied; need 2 values**. No marker if all present values tie; missing values never win.

## 5. TDD trail

| Cycle                            | Red       | Green     | Red failure (first lines, also in the commit body)                                                                                      |
| -------------------------------- | --------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 1 URL params                     | `a97550f` | `14287d0` | `Cannot find module './compare-params'`, 0 tests                                                                                        |
| 2 Best value                     | `b08980a` | `26a72cc` | `Cannot find module './best-values'`                                                                                                    |
| 3 Results toggles + tray         | `54569bd` | `43f3c26` | 9 × `Unable to find an accessible element with the role "button" and name "Compare AuraSound…"` / `"Select at least 2"`                 |
| 4 `/compare` page                | `b9a6797` | `da12ee4` | `Failed to resolve import "./CompareView"`                                                                                              |
| 5 Fast toggles (browser finding) | `6aec344` | `8edcbd1` | `Expected: "aura-q45-amazon,vellum-h7-target,brio-lite-amazon"` / `Received: "brio-lite-amazon"`                                        |
| 6 Review findings 3, 4, 8        | `cebcfdd` | `5458939` | 17 failed: focus on `<body>` after Clear; unknown ids took slots (`expected 'false' to be 'true'`); `missing` absent; `rawIds` not read |

Full red and green output: `docs/evidence/19/logs/red-*.log` and `green-*.log`.

Notes:

- `a97550f` (red 1) also committed the baseline gate logs. Those are docs only; no implementation code.
- `54569bd` (red 3) adds `tests/helpers/next-navigation.ts`. It stands in for Next 16's documented `replaceState` → `useSearchParams` sync in jsdom. It also adds the same `vi.mock` to the #17 `ResultsView.test.tsx`, which still passed 26/26.
- `43f3c26` (green 3) narrows one #17 test from "no compare, wishlist or report buttons" to "no wishlist or report buttons", because compare controls are this issue.
- Reds 1, 2 and 4 failed on a missing module. That is a valid red, but the reviewer called it weak; reds 3, 5 and 6 failed on behaviour.
- `[refactor]` `846487f` (after the follow-up review, nit 1): the fewer-than-2-columns branch can no longer drop the first notice; tests unchanged. Its commit body says "13 passed", but the run printed `Tests 12 passed (12)`. That is a typo in the message; history was not rewritten.
- Fix commits outside TDD: `b3280e1` and `141aafd` are 390 px layout overflows found in the browser, which jsdom cannot measure; `e16db62` is markup only (review findings 2 and 7).

## 6. Quality gates (final code at `846487f`)

| Gate                           | Result                                                                                                                                                                                                                                    | Log                       |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `npm run lint`                 | exit 0                                                                                                                                                                                                                                    | `logs/gate-lint.log`      |
| `npm run format:check`         | exit 0                                                                                                                                                                                                                                    | `logs/gate-format.log`    |
| `npm run typecheck`            | exit 0                                                                                                                                                                                                                                    | `logs/gate-typecheck.log` |
| `npm test`                     | exit 0, 23 files, **395 tests** passed (baseline 19 files / 350)                                                                                                                                                                          | `logs/gate-test.log`      |
| `npm run test:coverage`        | exit 0; all files 96.51 % statements, 95.83 % branches, 98.71 % functions, 97.38 % lines; `src/lib/compare` 100 % / 97.67 % branches; `src/lib/ranking` at 100 % (hidden in the table as fully covered); thresholds 70 % / 90 % unchanged | `logs/gate-coverage.log`  |
| `npm audit --audit-level=high` | exit 0, "found 0 vulnerabilities"                                                                                                                                                                                                         | `logs/gate-audit.log`     |
| `npm run build`                | exit 0; `/compare` and `/results` are Partial Prerender (◐)                                                                                                                                                                               | `logs/gate-build.log`     |

The first evidence commit (`210d325`) broke `format:check` because the browser scripts were not Prettier-formatted. The reviewer caught it, and it was fixed in `74bd1b1` and `d87dc35`.

## 7. Browser checks (Playwright MCP)

Setup: `npm run build`, then `npx next start -p 3000` (production) as a background task. The server was stopped before every rebuild. Only `POST /api/search` was mocked, with `page.route` and the test fixture, because #14 is unmerged. Viewports: 1440×1000 and 390×844. Scripts: `docs/evidence/19/browser/*.js.txt`. Verbatim results: `browser/results-final-build.json`. Every screenshot uses the mocked fixture.

| Check                                                                                                                          | 1440        | 390       |
| ------------------------------------------------------------------------------------------------------------------------------ | ----------- | --------- |
| Compare buttons disabled at 0 and 1 ("Select at least 2" / "… to compare")                                                     | Pass        | Pass      |
| Keyboard selection (Enter, Space) and `aria-pressed`                                                                           | Pass        | Pass      |
| 4-item limit: other toggles disabled, hint "You can compare up to 4 products.", forced click on a 5th leaves the URL unchanged | Pass        | Pass      |
| URL state `ids=a,b,c,d` and compare href with q, ids, budget, w                                                                | Pass        | Pass      |
| Keyboard removal from the tray; focus moves to the tray heading                                                                | Pass        | Pass      |
| Clear: URL loses `ids`, tray hidden, focus on "Best deals for you"                                                             | Pass (1440) | —         |
| Refresh keeps the selection                                                                                                    | Pass        | Pass      |
| Results → Compare (1 search call), Back to results keeps `ids`                                                                 | Pass        | Pass      |
| Direct navigation and refresh on `/compare`: columns, tags `BEST OVERALL · #1` / `#2` / `OVER BUDGET`, deal scores 61/54/49    | Pass        | Pass      |
| BEST markers: Price $139.50, Return 90 days, Rating 4.8, Reviews 12,840                                                        | Pass        | —         |
| Notices for stale / duplicate / over-4 ids; unknown ids don't use slots                                                        | Pass        | —         |
| Empty state for `/compare` (0 search calls) and duplicate-only links                                                           | Pass        | Pass      |
| No horizontal page scroll (the table scrolls in its own box)                                                                   | 1440 = 1440 | 375 ≤ 390 |
| Target sizes: toggle 116×44, remove button 44×44                                                                               | Pass        | —         |

Bugs found in the browser and fixed:

1. Fast toggles overwrote each other, so 4 keyboard toggles left 2 ids. Next applies `replaceState` asynchronously. Fixed test-first in `6aec344` → `8edcbd1`.
2. `/compare` at 390 px was 522 px wide: absolutely positioned sr-only text escaped the scroll box. Fixed in `b3280e1`.
3. `/results` with the tray at 390 px was 503 px wide: chips overflowed beside the heading. Fixed in `141aafd`.

`check-desktop.js` reads state immediately after key presses, so three of its values are read before the re-render; the JSON note explains which. `check-interactions.js` waits for the re-render and is authoritative. The only console errors are the fixture image host (`serpapi.com`) being blocked by the MCP's allowed origins (`browser/console.log`).

Screenshots (`docs/evidence/19/`): `03-results-four-selected-1440.png`, `04-compare-two-1440.png`, `05-compare-three-direct-1440.png`, `06-compare-notices-1440.png`, `10-results-one-selected-{1440,390}.png`, `11-results-four-selected-{1440,390}.png`, `12-compare-three-{1440,390}.png`, `13-compare-empty-{1440,390}.png`. In full-page captures the sticky tray appears where the viewport bottom was, and a capture-only style override shows off-screen cards (a lesson from #17).

## 8. Independent review (feature-reviewer)

- First review at `210d325`: **REQUEST CHANGES**. Verbatim in `docs/evidence/19/review-1-feature-reviewer.md`. Findings: 1 major (format:check red), 5 minor, 4 nits.
- Fixed:
  - finding 1: `74bd1b1`, `d87dc35`, `6a8c9a8`
  - findings 3, 4, 8: `cebcfdd` → `5458939`
  - findings 2, 7: `e16db62`
  - finding 9: duplicate screenshots removed in `6a8c9a8`; this file written
- Not changed (follow-ups / limitations):
  - 5: the header Compare link goes to bare `/compare`. It is shared #17 code, so a follow-up issue.
  - 6: at 390 px the tray takes about a third of the screen with 4 items; a collapsible tray is a follow-up.
  - 10: weights are not carried back to Results; #21 owns saved weights.
- Follow-up review at `6a8c9a8`: **APPROVE WITH NITS**, verbatim in `docs/evidence/19/review-2-feature-reviewer.md`. All earlier findings were fixed or accepted as deferred; no blocker, major or minor findings remain.
  - Nit 1 (unreachable branch) was fixed in `846487f`.
  - Nit 2: the plan's parse rule now mentions unknown ids. The tint fix (finding 7) has no test, because only a CSS class changes and there is no role-level effect to assert. The red `cebcfdd` also failed 12 view tests on the prop rename, as well as on the new behaviour; the reviewer judged the trail acceptable.
- Formal C.L.E.A.R.: **pending**, because the definition is not in the repo.

## 9. Acceptance criteria

| AC                                               | Status                                               | Tests                                                                                                               | Browser            |
| ------------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------ |
| 1 Compare buttons disabled below 2; maximum is 4 | Pass                                                 | `CompareSelection.test.tsx` (US-5 AC1 / #19 AC1, 4-item limit, fast toggles, unknown ids), `compare-params.test.ts` | §7 rows 1, 3       |
| 2 `/compare?ids=` marks the best value per row   | Pass (Deal score row untagged, following the mockup) | `best-values.test.ts`, `CompareView.test.tsx` (#19 AC2, ties and missing data)                                      | §7 BEST row        |
| 3 No ids shows the empty state                   | Pass                                                 | `CompareView.test.tsx` (#19 AC3 ×4)                                                                                 | §7 empty-state row |

## 10. CI

- Pushed with `git push -u origin feat/19-compare` (no force push). Opened draft PR [#31](https://github.com/venuschen999/DealPilot/pull/31): base `feat/17-results-page`, head `feat/19-compare` at `5dc36c7`.
- Checked once after opening: `gh pr checks 31` printed "no checks reported on the 'feat/19-compare' branch", and the app's PR status showed 0 checks.
- This is expected. `ci.yml` triggers on `pull_request` to `main` and `push` to `main`, and `claude-review.yml` on `pull_request` to `main` only, so a PR stacked on `feat/17-results-page` runs nothing.
- To re-run after #30 merges and #31 is retargeted to `main`:
  - `quality` (lint, format:check, typecheck)
  - `test` (coverage against `postgres:16`)
  - `audit`
  - `secrets` (Gitleaks, full history)
  - `claude-review` (skipped until `ANTHROPIC_API_KEY` exists)

## 11. Limitations and pending integration

- Real `/api/search` (#14): response shape, cache hit for the compare request, and id stability are unverified; every check used the fixture.
- Each `/compare` load costs one search until #14's cache exists, and counts toward the rate limit.
- jsdom tests use a stand-in for Next's history sync. Real behaviour is covered only by the Playwright MCP run; the #25 E2E suite should cover it.
- Weights reset to the defaults on Back to results.
- Recommendation summary, pros/cons (#18), Saved heart (#20) and Top picks (#21) are not built.

## 12. Follow-up: toggle accessible name (2026-12-13)

- **Source:** the #25 E2E suite (draft PR #35, stacked on this branch) ran axe on `/results` and reported a _serious_ `label-content-name-mismatch`. A selected toggle showed "Comparing" but its `aria-label` was "Compare {title}" (WCAG 2.5.3). Critical count was 0, so the #25 gate passed.
- **Red `0723112`:** a new test, `US-5 AC1 / #19 AC1: the toggle's accessible name contains its visible label (WCAG 2.5.3)`. The test helper now matches "Compare|Comparing {title}". 1 failed, 11 passed ([red-7](19/logs/red-7.log)).
- **Green `6dab607`:** dropped `aria-label`. The name is now the visible label plus a screen-reader-only title: "Compare {title}" / "Comparing {title}". `aria-pressed` still carries the state. 12 passed ([green-7](19/logs/green-7.log)).
- **Gates at `6dab607`:**
  - lint 0, format:check 0, typecheck 0
  - test 0: 23 files, 396 tests
- **Not run:** coverage, build, Playwright MCP. axe re-verification is left to #35's E2E suite. Its `Compare ${title}` exact-name helper needs the same Compare/Comparing update.

## 13. Integration after #30 merged (2026-12-14)

**Merge.**

- #30 merged into `main` as `a3f31c4`.
- `origin/main` was merged into `feat/19-compare` as `9e336b7`, a normal merge with no force-push. It also brought in #12, #13, #14 (`/api/search`) and #38.
- The only conflict was `docs/project3-rubric.md`. It was resolved with `main`'s version and #19's rows added back. Code merged cleanly.
- PR #31 was retargeted from `feat/17-results-page` to `main`. Its diff holds only #19 files: `src/app/compare/`, `src/lib/compare/`, the compare tray and toggle in `src/app/results/`, `src/components/icons.tsx`, `tests/helpers/next-navigation.ts`, and #19's docs and evidence.

**Setup (what was real and what was not).**

- **Server:** a production build (`next build`, then `next start -p 3000`) of `9e336b7`. The build ran before the server started.
- **Route:** `POST /api/search` was the real merged #14 handler.
- **Database:** a local Docker `postgres:16` (`dealpilot-19-test`, `127.0.0.1:54319/dealpilot_test`), with `prisma migrate deploy` applied there only.
- **Provider:** no live SerpApi call. A Node `--import` preload ([`serpapi-fixture-preload.mjs.txt`](19/browser/serpapi-fixture-preload.mjs.txt), test-only, not app code) answered `serpapi.com` with `tests/fixtures/google-shopping/headphones.json`.
  - Queries starting with `tie` got the same fixture, with AuraSound's rating set to 4.8 to create a tie.
  - The server log shows exactly 2 provider calls, `wireless headphones` and `tie headphones` ([log](19/browser/integration-provider-calls.log)). Every other load came from the Postgres `SearchCache` (2 rows).
- **Credentials:** `SERPAPI_API_KEY` was a dummy and `AUTH_SECRET` a random throwaway. No Anthropic calls were made.
- **Correction:** the first attempt still ran under a `page.route('/api/search')` mock left over from the 2026-12-12 Playwright session, so its ids were the old fixture's. That run was discarded. The routes were removed (`unrouteAll`), the real route was confirmed to answer with `google-shopping:` ids, and the whole script was re-run.
- **Script:** [`check-integration.js.txt`](19/browser/check-integration.js.txt).

**Results (Playwright MCP, real route).**

| Check                                                                                       | 1440 px                                                                                                                                                                                                                                | 390 px                                 |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Results renders the route's listings; 1 `POST /api/search` on load                          | Pass: 6 cards with `google-shopping:` ids                                                                                                                                                                                              | Pass                                   |
| 0 and 1 selected: header and tray compare buttons disabled                                  | Pass                                                                                                                                                                                                                                   | —                                      |
| 4 selected: the other 2 toggles disabled; ids in the URL                                    | Pass: `ids=google-shopping%3A1001,…1004,…1003,…1002`                                                                                                                                                                                   | Pass: the URL reloads with 4 pressed   |
| Selecting makes no extra search                                                             | Pass: still 1                                                                                                                                                                                                                          | —                                      |
| Tray → `/compare`: "Compare 4 products", 1 search                                           | Pass: scores 80/77/67/42; BEST on Price $128, Return 60 days, Rating 4.8, Reviews 12,840                                                                                                                                               | Pass: the table scrolls inside its box |
| Refresh `/compare`                                                                          | Pass: 1 search, identical table                                                                                                                                                                                                        | —                                      |
| Direct URL with a stale id (`…:9999`), a duplicate, and a listing without rating or reviews | Pass: "Compare 2 products"; notices "1 selected listing is no longer in these results." and "1 duplicate was ignored."; "No rating"/"Not listed" shown; the missing value never wins, and with only 1 present value there is no marker | —                                      |
| Tie (derived fixture)                                                                       | Pass: 2 columns at 4.8/4.8 have no marker (all equal); 3 columns at 4.8/4.8/4.4 mark both 4.8 BEST                                                                                                                                     | —                                      |
| `/compare` with no ids                                                                      | Pass: empty state, 0 searches                                                                                                                                                                                                          | —                                      |
| Page width                                                                                  | 1425 ≤ 1440                                                                                                                                                                                                                            | Results 375, Compare 375 ≤ 390         |

Screenshots:

- `20-real-route-results-four-1440.png`
- `21-real-route-compare-four-1440.png`
- `22-real-route-compare-stale-missing-1440.png`
- `23-real-route-results-four-390.png`
- `24-real-route-compare-four-390.png`
- `25-real-route-compare-tie-1440.png`

**Gates at `9e336b7` (logs `19/logs/int-*.log`, `gate-build-integration.log`).**

- With `DATABASE_URL` set to the local test DB: lint 0, format:check 0, typecheck 0.
- `test:coverage` 0: 34 files, 480 tests, no skips. Coverage is 97.1% statements and 95.34% branches; `src/lib/compare` is 100% statements; the ranking ≥ 90% threshold is enforced and passed.
- `npm audit --audit-level=high` 0 (0 vulnerabilities). `npm run build` 0.

**Still pending.**

- **#16 homepage → Results → Compare:** #16 has no PR yet.
- **Partial source failure:** the real route can't return one, since there is one source and one query. #19 only passes the Results notice through, and #17's evidence covers it.
- **Header "Compare" nav link:** it drops the selection. This is shared #17 code, recorded in §11.
