# Issue #17 evidence: Results page with listing cards, weight sliders and budget

Branch `feat/17-results-page` · owner CollinsCao (Team Member B) · written 2026-12-11 · tool: Claude Code (Opus 5.5)

Every number, SHA and quote below comes from a command or tool call run on this branch. Supporting files are in [`docs/evidence/17/`](17/). "Not run" or "pending" means exactly that.

## 1. Dependency status (checked 2026-12-11 with `gh issue view`)

| Issue                        | State                                                            | Effect on #17                                                                                                                                                                                                                                           |
| ---------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #9 Ranking engine            | Closed (merged)                                                  | Used as is: `rankListings`, `DEFAULT_WEIGHTS`, badges. No scoring code in the UI.                                                                                                                                                                       |
| #12 Presets + property tests | Merged (PR #32), merged into this branch 2026-12-13 at `fbfaa38` | `presets.ts` conflict resolved to main's `WEIGHT_PRESETS` / `activePresetId`; #17 keeps `clampWeight` / `weightShares` and renamed its call sites (same resolution as #22's `e78d5bc`).                                                                 |
| #14 `POST /api/search`       | PR #37 open (checked 2026-12-13)                                 | Contract checked against #37 in a temporary integration worktree: compatible, no breaking mismatch ([`17/integration-37.md`](17/integration-37.md)). Without #14 on `main`, production shows "Search is unavailable right now", never fixture listings. |
| #16 Search page              | Open, no PR (checked 2026-12-13)                                 | `/` is still a placeholder. #17 documents the navigation contract `/results?q=…&budget=…`.                                                                                                                                                              |
| #11 Deployment (PR #29)      | Merged into `main` during this work                              | Not branched from it. `origin/main` was merged into this branch at `2d9f61b`. The only conflict was `.claude/settings.json`: both hooks kept (#29's PreToolUse `guard-hosted-db`, #17's Stop `quality-gate`).                                           |

## 2. Worktree

```
git fetch origin
git worktree add -b feat/17-results-page "../DealPilot-17-results-page" origin/main
git branch --unset-upstream
```

Created 2026-12-07T05:26:28Z from `origin/main` @ `99f64ee7342e0a40159fce28c8dce695de82d893`, not from PR #29's branch.

Baseline on `99f64ee` before any change: lint, format:check, typecheck, test:coverage, audit and build all exit 0. 12 files, 242 tests. Statements 94.87%, ranking 100%, 0 vulnerabilities.

## 3. Human decisions

Asked in the session on 2026-12-07 and recorded in `docs/plans/17-results-page.md`:

- add the dev deps `@testing-library/react`, `@testing-library/user-event` and `jsdom`;
- add the `PRESETS` constant only;
- mark C.L.E.A.R. as pending.

## 4. Commits and TDD

The plan was committed first (`fe832d1`), before any code. Every `[red]` commit touches only `*.test.*` or `tests/fixtures/`.

| Cycle                        | `[red]`   | `[green]` | Red failure                                                                              |
| ---------------------------- | --------- | --------- | ---------------------------------------------------------------------------------------- |
| 1 Presets, clamping, shares  | `8798322` | `8dee0f8` | `Cannot find module './presets'`                                                         |
| 2 Search response + client   | `2b4f8f7` | `eadef0f` | `Cannot find module './client'`                                                          |
| 3 URL params + card text     | `2f317aa` | `9326b28` | `Cannot find module './format'`, `'./results-params'`                                    |
| 4 `/results` view            | `708e231` | `1088ca1` | `Failed to resolve import "./ResultsView"`                                               |
| 5 Review findings 2, 3, 4, 7 | `6d5d42f` | `14ea3c0` | 8 behavioural assertion failures (quoted in the commit body)                             |
| 6 Budget error copy          | `04f220f` | `b0f74c3` | `Unable to find an element with the text: Enter a dollar amount of 0 or more, like 150.` |

- **Refactor:** `5ccf403` split the view into components and a `useSearch` hook. The reviewer noted it also added `focus-visible` outlines, a visible change inside a `[refactor]` commit (review-1 finding 8).
- **Commits outside the TDD cycles:**
  - `b2a39c2` chore(deps), approved;
  - `558bfdb` characterization test, a performance guard that passed when written;
  - `7e16004` fix found in a browser check: factor bars rendered green in Chromium;
  - `6ac29f9`, `51f6083`, `4f8880c` fixes from review and browser measurement;
  - `addd575`, `526cb58`, `a795958`, `5490670`, `2384ca5`, `161f202` tooling chores.
- **Red output for cycles 1–4:** the original logs were in a session scratchpad that was cleared before this file was written. Each red and green commit was re-run in a throwaway worktree, and the outputs are in [`17/replays.md`](17/replays.md): every red fails, every green passes (16, 13, 30, 22 tests).
- **Weak reds:** cycles 1–4 fail because the module is missing, not because behaviour is unmet (review-1 nit 13). Cycles 5–6 fail on behaviour.

## 5. Quality gates

At `51f6083`, before the merge:

| Gate                           | Result                                                                                                                                                            |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                 | exit 0                                                                                                                                                            |
| `npm run format:check`         | exit 0                                                                                                                                                            |
| `npm run typecheck`            | exit 0                                                                                                                                                            |
| `npm run test:coverage`        | exit 0 · 18 files, 330 tests · statements 95.62%, branches 95.83%, functions 97.82%, lines 96.25% · every `src/lib/ranking/*` file and `src/lib/search/*` at 100% |
| `npm audit --audit-level=high` | exit 0, 0 vulnerabilities                                                                                                                                         |
| `npm run build`                | exit 0 · `/results` is a partial prerender (◐)                                                                                                                    |
| Gitleaks                       | pre-commit hook (Docker) on every commit: "no leaks found"                                                                                                        |

- **Final, at `754fef8` (after merging `origin/main` at `2d9f61b`):** every gate above was re-run and exits 0.
  - test:coverage: 19 files, 350 tests; statements 95.39%, branches 95.43%, functions 98.11%, lines 96.65%; ranking and search still 100%.
  - audit: 0 vulnerabilities.
  - build: `/results` ◐. The compiled CSS contains `@media print{… content-visibility:visible}`.
- **2026-12-13, at `9f4e773` (after merging `origin/main` with #12/#13 at `fbfaa38`):** lint, format:check, typecheck exit 0; test:coverage (with `DATABASE_URL` on a local Docker `dealpilot_test`) exit 0, 21 files, 371 tests, statements 95.41%, branches 95.43%, functions 98.11%, lines 96.66%, every `src/lib/ranking` file 100%; `npm audit --audit-level=high` 0 vulnerabilities; `npm run build` exit 0, `/results` ◐ (no server running). Integration worktree (#17 + #37): 29 files, 430 tests, build exit 0 with `ƒ /api/search`.
- **Coverage scope:** the gate measures only `src/lib/**`, so `src/app/results` UI code is covered by 26 component tests but is not coverage-gated (pre-existing config).

## 6. Acceptance criteria

| AC                                                                      | Status                              | Evidence                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Card fields                                                           | Pass                                | Card shows title, platform, price, rating, reviews, shipping/returns, match type, deal score and badges. Missing values show "not listed" text, never invented data. Tests: `ResultsView.test.tsx` "US-2 AC1 / #17 AC1", Limited data, LOWEST PRICE / TOP RATED. Browser: `17/desktop-partial-failure.png`. |
| 2 Sliders and presets re-rank instantly with no new API call (≤ 100 ms) | Pass on the measured data (§7)      | A test asserts `fetch` is called once across slider, preset and budget changes. In the browser, `/api/search` was requested once per page load, including 80+ slider changes. The Node benchmark and the browser timing are in §7.                                                                          |
| 3 Over-budget listings go under "Over your budget"                      | Pass                                | The boundary is tested: $179.99 stays in at a $179.99 budget, and $179.98 moves it out. Browser: `17/budget-150.png` (the $149.00 Open Box stays in at $150).                                                                                                                                               |
| 4 Notice names any failed source                                        | Pass against #37's route (unmerged) | Real route (local DB, recorded provider fixture): all-failed alert names Google Shopping for both error and timeout; partial notice checked on the real body with an injected failed source (one source + one query cannot produce a partial). [`17/integration-37.md`](17/integration-37.md).              |

## 7. Performance (PRD: re-ranking ≤ 100 ms after a slider change)

- **Ranking function alone** (`PERF_REPORT=1 npx vitest run src/lib/ranking/rank.perf.test.ts`, Node v24.14.0, Apple M4): median `rankListings` time is 0.014 ms for 50 listings, 0.054 ms for 200, and 0.204 ms for 1,000. The test fails above 100 ms for 1,000.
- **In the browser:** Playwright MCP (`@playwright/mcp@0.0.86`, headed Chrome, 1440×900, visible and focused) against a production `next start` build. Setup:
  - 200 synthetic listings (LCG seed 17), all 200 cards rendered, `/api/search` mocked with `page.route`.
  - The Price range is set with the native value setter plus an `input` event.
  - "Next rAF" is the next `requestAnimationFrame`. "2nd rAF" is the frame after it, which includes style, layout and paint of the update.
  - 2 batches of 40 runs. Raw values are in [`17/browser-checks.md`](17/browser-checks.md).

| Build                    | 2nd rAF median   | p95                 | max              | runs > 100 ms |
| ------------------------ | ---------------- | ------------------- | ---------------- | ------------- |
| Before `51f6083` (run 2) | 40.65 / 40.35 ms | **108.0** / 97.1 ms | 116.8 / 114.1 ms | ≥ 2 / 1 of 40 |
| After `51f6083` (run 3)  | 29.45 / 27.20 ms | 81.7 / 77.5 ms      | 103.0 / 81.0 ms  | 1 / 0 of 40   |

- **The fix:** run 2 missed the budget at p95 in one batch. The fix, `51f6083`, sets `content-visibility: auto` on ranked cards so off-screen cards skip layout and paint; it keeps them in the accessibility tree and find-in-page. `4f8880c` gives cards a taller placeholder height at < 640 px.
- **The one remaining run over 100 ms** was the first input after page load (103.0 ms).
- **Invalid attempt:** an earlier measurement in the Claude desktop app's built-in browser is not reported. The pane was not in front, so Chromium throttled frames to about 1 per second.
- **Trade-off of the fix** (Playwright MCP run 4 at `2d9f61b`, [`17/browser-checks.md`](17/browser-checks.md)):
  - **Normal scrolling:** 400 px steps at 390 px (7 listings) and at 1440 px (200 listings, 120 steps) left 0 blank in-view cards at every check.
  - **Long jumps** (`scrollTo` bottom or middle; scrollbar drag, End key): the cards that land in view stay unrendered for 2 frames and render 30–49 ms after the jump.
  - **Page height:** the page grows as cards first render at 390 px (4,086 → 4,408 px), so the scrollbar thumb resizes.
  - **Full-page captures:** cards below the first screen stay unpainted. `754fef8` adds `print:[content-visibility:visible]` so printing always renders every card.
  - **Decision:** accepted for the latency gain. Reviewers may prefer list virtualization or fewer rendered cards instead.
- **Recheck 2026-12-13** (production build of #17 + #37, headed Chrome 159, [`17/integration-37.md`](17/integration-37.md)): input → next paint (Event Timing, trusted `keydown`) with the real route's 6 listings: first 24, median 24, p95 32, max 32 ms (n = 50); with 200 synthetic listings: first 32, median 48, p95 72, max 72 ms (n = 40), 0 runs over 100 ms. The §7 "2nd rAF" method at 200 listings: first 29.9, median 29.9, p95 88.8, max 91.5 ms (n = 40), 0 over 100. A stricter post-paint metric (rAF + queued task) hits 100–104.5 ms on 7 of 40 full-range End jumps at 200 cards: a margin warning.
- **Not measured:** a phone-class CPU, and 390 px latency.

## 8. Browser checks (Playwright MCP, production build, `http://localhost:3000` only)

[`17/browser-checks.md`](17/browser-checks.md). `/api/search` is mocked with the test fixture in every check except the error state. All checks passed: (a) desktop with partial failure, (b) Price-only re-rank, (c) Lowest price preset with `aria-pressed`, (d) budget 150, (e) empty, (f) unmocked → error, (g) 390 × 844 with no horizontal overflow (default and budget), (h) one `/api/search` request per load.

Screenshots:

| File                                                                            | Run           | Notes                                                                                       |
| ------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------- |
| `desktop-partial-failure.png`, `preset-lowest-price.png`                        | 3 (`51f6083`) |                                                                                             |
| `price-only.png`, `budget-150.png`, `empty.png`, `error.png`                    | 2 (`2384ca5`) | The preset row still shows the removed "Default" chip.                                      |
| `mobile-390-raw.png`, `mobile-390-budget-150-raw.png`                           | 4 (`2d9f61b`) | Honest full-page captures: blank after card #2 (see §7).                                    |
| `mobile-390.png`, `mobile-390-budget-150.png`                                   | 4 (`2d9f61b`) | Capture-only style override (`li { content-visibility: visible }`) to show the full layout. |
| `scroll-390-budget150-06.png`, `scroll-1440-bottom.png`, `scroll-1440-jump.png` | 4 (`2d9f61b`) | Viewport captures during scrolling and after a jump (taken 100 ms after it).                |

Known console errors:

- `/compare?_rsc` 404: header prefetch; `/compare` belongs to #19.
- serpapi image blocked by the MCP's `--allowed-origins`: the card shows its placeholder.

**Run 1 was invalid.** The reviewer subagent ran `npm run build` under the live server, which broke CSS. The server was restarted and everything was re-run.

## 9. Claude Code tooling

| Item                             | File                                                                                                           | Native evidence                                                                      |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Skill `/implement-issue` v1 → v2 | `.claude/skills/implement-issue/SKILL.md` (`a795958` → `2384ca5`)                                              | See below                                                                            |
| Stop hook                        | `.claude/hooks/quality-gate.mjs`, `.claude/settings.json` (`addd575`)                                          | [`17/stop-hook-native.md`](17/stop-hook-native.md), [`17/replays.md`](17/replays.md) |
| Reviewer agent                   | `.claude/agents/feature-reviewer.md` (`5490670`)                                                               | [`17/review-1.md`](17/review-1.md), [`17/review-2.md`](17/review-2.md)               |
| Playwright MCP                   | `.mcp.json` (`526cb58`), pinned `@playwright/mcp@0.0.86`, `--isolated`, origins limited to localhost:3000/3017 | [`17/browser-checks.md`](17/browser-checks.md)                                       |

**Skill, honestly:**

- **Run 0** ([`17/status-0-parent-folder-invalid.md`](17/status-0-parent-folder-invalid.md)) was started in the parent folder `project3/`. No project skills, hooks or MCP loaded, so it is **not** a native invocation.
- **Run 1** ([`17/status-1-v1-worktree.md`](17/status-1-v1-worktree.md)) was rooted at the worktree. `feature-reviewer`, the Playwright MCP tools and the Stop hook loaded. The v1 skill did **not** expand: `disable-model-invocation: true` kept it out of the skill list, and the command came from a parent session, not a typed slash command. The session read SKILL.md by hand, so this run is not counted as a native invocation either.
- **v2** (`2384ca5`) fixes the weaknesses that real use exposed:
  - The v1 skill couldn't be invoked from a delegated session. v2 drops `disable-model-invocation`, and its description forbids self-starting.
  - Runs from the wrong root went unnoticed. v2 adds a step-0 session-root check.
  - v1 flagged untagged commits instead of classifying them. v2 classifies them.
  - v1 didn't check for recorded red output or recorded dependency approval. v2 checks both.
  - v1 accepted jsdom-only timing. v2 requires a foreground-browser, paint-inclusive measurement and route-level mocks.
- **Run 2** ([`17/status-2-v2-native.md`](17/status-2-v2-native.md)) invoked the skill through the Skill tool, which reported "Launching skill: implement-issue". The v2 instructions were injected natively. Step 0 confirmed `pwd` equals the repository top level, and the new checks produced their intended findings ("red output not recorded"; dependency approval found in the plan).

**Stop hook:**

- **Live, in the worktree session:**
  - With an uncommitted `src/hook-demo.ts` holding a type error, the stop was blocked with "Quality gate failed: `npm run typecheck` exited 2 … TS2322".
  - After the fix, the gates ran and the stop was allowed.
  - The demo file was deleted and never committed.
- **Replay by hand** at `51f6083`: four cases (clean, pass, fail, fail with `stop_hook_active`), all as designed.

## 10. Independent review (`feature-reviewer`, read-only, run natively in the worktree session)

- **Review 1** (`2384ca5`): APPROVE WITH NITS. No Critical, High or Medium findings, plus 8 Low findings and 6 nits.
- **Review 2** (`2384ca5..51f6083`): APPROVE WITH NITS. Findings 2, 3, 4, 5 and 7 verified fixed, and the decline of 10 accepted. It kept finding 1 (this file) open and added nits N2 and N3, both fixed afterwards in `04f220f`/`b0f74c3` and `4f8880c`.

| Finding                                    | Resolution                                                                  |
| ------------------------------------------ | --------------------------------------------------------------------------- |
| 1 Missing evidence and browser timing      | This file and §7                                                            |
| 2 Extra "Default" preset                   | Removed (`6d5d42f`/`14ea3c0`)                                               |
| 3 Live regions                             | Count line is `aria-live="polite"`; the source notice stays `role="status"` |
| 4 Budget slider value                      | `aria-valuetext` "No limit" or "$150.00"                                    |
| 5 Over-budget touch targets                | `min-h-11` (`6ac29f9`)                                                      |
| 6 One bad listing fails the whole response | Flagged for #14 in the PR                                                   |
| 7 Hex/exponent budgets                     | Plain decimals only                                                         |
| 8 UI change inside a `[refactor]` commit   | Acknowledged; history is not rewritten                                      |
| 10 `text-white`                            | Declined: it is the existing repo convention (4 files on `main`)            |
| 9, 11–14                                   | Nits, accepted as is                                                        |

Formal **C.L.E.A.R.** review is **pending**: the course definition is not in the repository. No human review has happened yet.

## 11. Limitations and pending work

- #14 (PR #37) is still open: its contract was verified against #17 in a temporary integration worktree, but #30 cannot pass the real-route checks on `main` until #37 merges; then move `search-contract.test.ts` into #30 and rerun. #16 (search page) has no PR, so homepage → Results is pending.
- "Why this rank" (#18), compare (#19), wishlist (#20), saved weights (#21) and report (#22) are not rendered: there are no dead buttons.
- Copy differs from the screenshot in small ways (review-1 nit 9). The UI is not coverage-gated.
- Browser timing covers a desktop-class machine only.
- CI result and PR link: recorded in the PR once it exists.
