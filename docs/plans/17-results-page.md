# Plan: Issue #17 — Results page with listing cards, weight sliders and budget

Branch `feat/17-results-page` in worktree `../DealPilot-17-results-page`, created from `origin/main` @ `99f64ee` (PR #28 merged) on 2026-12-07T05:26Z. This plan is committed before any test or implementation code.

## Issue

[#17](https://github.com/venuschen999/DealPilot/issues/17) — "Build `/results` from DESIGN.md; ranking runs in the browser." Stories US-3 (Rank) and US-4 (Customize); the card fields come from US-2.

### Acceptance criteria (verbatim from the issue)

1. Each card shows title, platform, price, rating, reviews, shipping/returns, match type, deal score and badges
2. Sliders and presets re-rank instantly with no new API call (≤ 100 ms)
3. Over-budget listings appear under "Over your budget"
4. A notice names any source that failed

Done = `npm run lint && npm run typecheck && npm test` pass and the PR is merged (merging is the team's step, not this session's).

## Dependency status (checked 2026-12-07)

| Issue                       | State  | Branch / PR          | Consequence for #17                                                                                                                     |
| --------------------------- | ------ | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| #9 Ranking engine           | Closed | PR #5 merged         | Use `rankListings`, `DEFAULT_WEIGHTS`, badges as they are. No scoring logic in React.                                                   |
| #12 Presets + property      | Open   | none                 | Human decision: add only the `PRESETS` constant (+ unit tests) to `src/lib/ranking/`; fast-check property tests stay with #12.          |
| #14 `POST /api/search`      | Open   | none                 | No route exists. #17 defines a provisional, Zod-validated client contract (below); tests use fixtures; production shows an error state. |
| #16 Search page             | Open   | none                 | `/` is a placeholder. #17 documents the navigation contract `/results?q=…&budget=…`.                                                    |
| #11 Deploy (PR #29)         | Open   | `feat/11-deployment` | No technical dependency; not branched from, nothing copied.                                                                             |
| #18 Explanations            | Open   | none                 | "Why this rank" text is #18; the card has no explanation box yet (no fake text).                                                        |
| #19/#20/#21/#22 Compare etc | Open   | none                 | No compare, heart, report or save-weights controls are rendered (no dead buttons); the card layout leaves an actions row for them.      |

## Human decisions (asked 2026-12-07)

| Topic             | Decision                                                                                                       |
| ----------------- | -------------------------------------------------------------------------------------------------------------- |
| Test dependencies | Approved dev deps: `@testing-library/react`, `@testing-library/user-event`, `jsdom`                            |
| Presets           | `PRESETS` constant in `src/lib/ranking/presets.ts`; property tests remain #12                                  |
| C.L.E.A.R.        | Definition still not in the repo: formal C.L.E.A.R. compliance is recorded as **pending**; no invented version |

## Existing architecture (explore findings)

- `rankListings(listings, { weights, budget })` (`src/lib/ranking/rank.ts`) returns `{ ranked, overBudget }`; `ranked` carries `rank`, `badge`, `dealScore`, `factors`, `limitedData`. Price min/max is taken over **all** listings, so moving the budget never rescores. `budget: undefined` = no budget; `price === budget` stays in budget (`price > budget` is excluded).
- `dealScore` uses a total of 1 when all weights are 0 (every score 0, order falls to the tie-breaks: lower price, then more reviews, then input order).
- `Listing` (`src/lib/sources/types.ts`) is Zod-validated: `rating`, `reviewCount`, `shipping`, `returnDays`, `imageUrl` are nullable; `url`/`imageUrl` are https only; `matchType` EXACT | SIMILAR.
- Next.js 16.4.6 with `cacheComponents`: `searchParams` is a promise and request-time data, so it is read inside a `<Suspense>` boundary (docs: `01-app/03-api-reference/03-file-conventions/page.md`, `01-getting-started/08-caching.md` "Maximizing the static shell").
- Tokens already in `src/app/globals.css` `@theme`; `Header`/`NavLinks` already link `/results`.
- Coverage is measured on `src/lib/**` only (70% global, 90% ranking).

## UI design references

`docs/design/DESIGN.md` §2 (tokens), §3 (pills, View on {Platform}), §4.2 (Results), §6 (ranking), §7 (a11y); screenshot `docs/design/screens/02-results.png`; mockup `docs/design/source/Results.dc.html` (read-only reference; PRD wins on formula).

## Component hierarchy

```
app/results/page.tsx                (Server) shell + <Suspense>; awaits searchParams inside the boundary
└─ ResultsParams (Server, async)    parseResultsParams(searchParams) -> { query, budget }
   └─ ResultsView.tsx               ("use client") fetches once per query, holds weights + budget, ranks with useMemo
      ├─ QuerySummary               query, listings found, exact matches, Refine search link
      ├─ PrioritiesPanel            presets (aria-pressed), 3 weight sliders (0–100 step 5, "% of score"), budget
      ├─ SourceFailureNotice        role="status", names failed sources
      ├─ ListingCard × n            article, rank, image/placeholder, badge, pills, price, rating, reviews,
      │                             shipping/returns, Limited data, deal score + factor bars, View on {Platform}
      └─ OverBudgetList             dashed box "Over your ${budget} budget"
```

## Server / client boundary

- Server: route shell, reading and validating `searchParams` (`q`, `budget`).
- Client: the fetch to `POST /api/search` (one per query and per explicit retry), weights, budget, ranking. The browser receives only normalized `Listing` JSON; no keys, no shopping/Anthropic calls from the client.
- Why the client fetches: the route handler owns caching and the per-shopper rate limit (#14); a client request keeps one search contract for direct navigation and refresh. Re-ranking never fetches.

## State management

Local React state in `ResultsView` only (`useState` + `useMemo`); no global store, no `localStorage` (CLAUDE.md). Weights and budget start from defaults / the URL `budget`; saving weights is #21.

- `status`: `loading` | `error` | `ready`; `retry` counter re-runs the effect.
- `weights`: sanitized (`clampWeight`: finite, 0–100, step 5). Presets set all three; a preset shows pressed when the weights equal it exactly (DESIGN §6).
- `budget`: `number | undefined`; invalid input (empty, negative, non-finite) = no budget.

## Ranking integration

`useMemo(() => rankListings(listings, { weights, budget }), [listings, weights, budget])`. The component reads `rank`, `badge`, `dealScore`, `factors`, `limitedData`; it never computes scores. New pure helpers in `src/lib/ranking/`: `PRESETS`, `presetFor(weights)`, `clampWeight`, `weightShares(weights)` (percent of score, total 1 when all 0).

## Search API contract (provisional until #14; checked against PR #37 on 2026-12-13)

Request: `POST /api/search`, body `{ "queries": [q] }` (architecture: "Queries → normalized listings").

Response 200 (validated with Zod in `src/lib/search/response.ts`):

```json
{
  "listings": [Listing],
  "failedSources": [{ "source": "google-shopping", "reason": "timeout" | "error" }],
  "cached": false
}
```

`cached` was added by #14 (PR #37); the client schema accepts and drops it.

Errors: `{ "error": string }` with 400 / 429 / 5xx (CLAUDE.md convention). Client mapping: 429 → "Too many searches…", other non-OK, network error or invalid JSON → "Search is unavailable right now" with **Try again**. A 404 (route not built yet) is an error state, never fake listings. `listings: []` with failed sources = "No source responded"; `listings: []` without failures = empty state. Partial success = listings shown + notice.

**Checked against #14 (PR #37, `2bfb3bd`, still open):** the request (`{ queries: [q] }`, 1–3 trimmed strings ≤ 200 chars, which `/results` already caps at 200), the 200 body, `failedSources` ids/reasons and the error statuses (400 `{error}` for bad JSON or input, 429 `{error}` + `Retry-After`, 503 `{error}` when no provider key is configured) all match this client. Differences, none breaking: the extra `cached` flag; the client ignores the error message and `Retry-After` and shows its own copy; with one configured source and one query, a _partial_ failure cannot come back from the real route (#14 names a source as failed if any of its query calls fails, so partial needs a second source or a second query) — the Results partial-failure notice is exercised by component tests and a mocked browser check. Verified in a temporary integration worktree (`tmp/17-37-integration`, never pushed) with a contract test that wires `searchListings` to the real `handleSearch`; that test lands in #30 once #37 is merged. Fixtures live only in `src/**/*.test.tsx` and `tests/fixtures/search/`; browser checks mock `/api/search` at the network layer (Playwright `page.route`), never in app code.

Navigation contract for #16: `/results?q=<text>&budget=<dollars>`; no `q` → "Start a search" state linking to `/`. Refresh / direct navigation repeat the search (served from the 30-minute cache once #14 lands).

## Accessibility

Semantic `main`/`aside`/`section`/`article`, `h1`/`h2`; `<label>` + `<input type="range">` with `aria-valuetext`; presets are `<button aria-pressed>`; notice `role="status"`; error `role="alert"`; card `article aria-labelledby` title; links name platform and product and say they open a new tab; decorative SVG `aria-hidden`; visible `focus-visible` rings; targets ≥ 44 px; `muted` text colour only. 390 px: sidebar stacks above the list, no horizontal overflow.

## Performance

Requirement: re-rank ≤ 100 ms after a slider change (PRD NFR). Measure (a) `rankListings` in Node on 50 / 200 / 1,000-listing synthetic workloads (median of repeated runs, `performance.now`), and (b) in a real browser on the production build: time from a slider `input` event to the next painted frame with a 200-listing fixture. Report fixture size, method, browser and limitations. No claim without numbers.

## TDD plan

Each cycle: `test(results): … [red]` (run, record the real failure) → `feat(results): … [green]` → `refactor(results): … [refactor]` only when there is a real improvement.

1. `src/lib/ranking/presets.test.ts` — PRESETS values, `presetFor`, `clampWeight`, `weightShares` (incl. all-zero).
2. `src/lib/search/response.test.ts` + `client.test.ts` — schema accepts partial success; rejects bad listings; client maps 200/429/404/network/invalid JSON.
3. `src/app/results/results-params.test.ts` — `q` trimming/length, `budget` parsing (missing, negative, NaN, decimal).
4. `src/app/results/format.test.ts` — price, reviews, platform label, shipping/returns text with missing values (no fabricated data).
5. `src/app/results/ResultsView.test.tsx` (jsdom, Testing Library) — card fields incl. missing optional data and Limited data; slider re-rank; preset weights and `aria-pressed`; budget boundary (= budget stays); over-budget section; deterministic order; failure notice; empty, error, partial states; `fetch` called once across slider/preset/budget changes.
6. `src/lib/ranking/rank.perf.test.ts` — documented workload stays well under 100 ms (generous bound to avoid CI flakiness; real numbers recorded in evidence).

## Testing strategy

Unit for pure helpers; component interaction tests with Testing Library through user events (roles and labels, not implementation details); Playwright MCP browser checks (render, sliders, presets, budget, empty, partial failure, desktop, 390 px) with `/api/search` mocked by fixture at the network layer. Automated Playwright E2E in CI remains #25.

## Claude Code workflow additions (same PR)

- Skill `.claude/skills/implement-issue/SKILL.md` (`/implement-issue <n>`), invoked natively from a session rooted in this worktree; v1 → v2 only if real use shows weaknesses.
- Stop hook `.claude/hooks/quality-gate.sh` in `.claude/settings.json`: when code files changed, run lint, format check, typecheck and tests; block with a clear message on failure; `stop_hook_active` prevents loops. PR #29's database hook is not copied; merge order is coordinated.
- `.mcp.json` with `@playwright/mcp@0.0.86` (pinned, `--isolated`, localhost only).
- Read-only reviewer agent for feature/UI changes (the existing `ci-reviewer` is CI-specific).

## Project 3 rubric mapping

| Rubric item              | Evidence from #17                                                         |
| ------------------------ | ------------------------------------------------------------------------- |
| Application Quality      | `/results` with AC 1–4                                                    |
| TDD (≥ 3 features)       | `[red]`/`[green]`/`[refactor]` SHAs in `docs/evidence/17-results-page.md` |
| Custom skills (≥ 2)      | `implement-issue` (+ `/deploy` on PR #29, not in `main`)                  |
| Hooks (≥ 2, one quality) | Stop quality gate (+ DB-protection hook on PR #29, not in `main`)         |
| MCP                      | `.mcp.json` Playwright, native tool calls on `/results`                   |
| Agents / writer-reviewer | Independent review, fixes, follow-up review                               |
| Worktrees                | Commands, paths, base commit above                                        |
| C.L.E.A.R.               | Pending (definition unavailable)                                          |

## Risks

| Risk                                                        | Mitigation                                                                                         |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| #14 ships a different response shape                        | One Zod schema + client module to change; flagged in PR; PR stays draft                            |
| Remote listing images on arbitrary hosts                    | Plain `<img>` via `next/image` `unoptimized`, `referrerPolicy="no-referrer"`, placeholder on error |
| React StrictMode double effect in dev                       | AbortController cleanup; production fetches once; test asserts one call                            |
| Perf test flakiness in CI                                   | Loose bound in test, real measurements in evidence                                                 |
| Native skill/hook/MCP need a session rooted in the worktree | Fresh session with `cwd` = worktree (memory lesson from #11)                                       |

## Definition of Done

- AC 1–4 have automated tests and pass; ranking only via `src/lib/ranking`.
- lint, format:check, typecheck, test, coverage (≥ 70% / ranking ≥ 90%), audit, build, Gitleaks pass.
- Browser verification at desktop and 390 px with screenshots; measured re-rank latency.
- Independent review findings addressed and re-reviewed.
- Evidence file and rubric updated; draft PR to `main` (draft while #14 is unmerged) with AI disclosure; CI green. Not merged by this session.
