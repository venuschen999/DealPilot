<!-- feature-reviewer subagent (subagent_type "feature-reviewer"), launched from session rooted at the worktree on 2026-12-11 ~23:01 UTC, on git diff origin/main...HEAD (HEAD 2384ca5) with the 4 #17 AC. Output below is verbatim (the harness's 2-space indent removed). Note: the reviewer ran `npm run build`, which replaced .next under the running production server at ~15:02 local / 23:02 UTC. -->

## Feature review — feat/17-results-page @ 2384ca5

Scope reviewed: the 13 feature commits fe832d1..7e16004 (src/, tests/, docs/plans/17-results-page.md, package.json). Tooling commits touching only `.claude/` and `.mcp.json` excluded. Formal C.L.E.A.R. not applied (definition not in repo).

**Verdict: APPROVE WITH NITS** — no Critical/High/Medium findings. All four AC pass; ranking is used only through `rankListings`, server/client boundary is clean, Zod guards the response, TDD commits are genuine. Before merge: add the missing evidence file + browser measurement (Finding 1) and decide the extra "Default" preset (Finding 2). 390 px rendering and real-browser timing remain unverified.

### Findings (ranked)

**Critical / High / Medium:** none found. I could not identify a reproducible functional defect.

1. **[Low] Referenced ≤ 100 ms evidence does not exist** — `src/lib/ranking/rank.perf.test.ts:6`, `docs/plans/17-results-page.md` (Performance + DoD)
   - Wrong: The perf test comment and the plan both point to `docs/evidence/17-results-page.md` for recorded numbers, but that file does not exist (`docs/evidence/` contains only `10-ci.md`). The only numbers are in commit 558bfdb's message (Node medians for `rankListings`, 0.21 ms @ 1,000). The plan also promised a browser measurement (slider input → next paint, 200 listings, production build) — not recorded.
   - Why: AC 2 is "≤ 100 ms"; the pure-function benchmark is convincing for ranking cost but says nothing about the React re-render of the card list.
   - Fix: add the evidence file with Node + browser numbers (method, fixture size) or drop the dangling reference.

2. **[Low] Extra "Default" preset not in PRD/DESIGN** — `src/lib/ranking/presets.ts:6`, `src/app/results/PrioritiesPanel.tsx:62`
   - Wrong: PRD §Ranking and DESIGN §4.2/§6 list four presets (Balanced, Lowest price, Best quality, Most popular). The code adds a fifth "Default" chip that renders pressed on first load; the screenshot shows no preset pressed at 30/45/25. The plan's human decision approved "the `PRESETS` constant", not an extra preset.
   - Why: copy/structure deviation from the spec; also sets the shape #12 (property tests) inherits.
   - Fix: either drop it (and change `presets.test.ts` "Default" cases to "DEFAULT_WEIGHTS presses nothing") or record it as a human decision in the plan/DESIGN.

3. **[Low] Async change announcements are weak for screen readers** — `src/app/results/SourceFailureNotice.tsx:7-8`, `src/app/results/ResultsView.tsx:96-100`
   - The failure notice is a `role="status"` region that is mounted already populated when the ranked view appears; many SRs don't announce live regions inserted with content. The "{n} within budget · {m} over budget" line, which changes on every slider/budget move, is not a live region.
   - Fix: `aria-live="polite"` on the count paragraph; for the notice, either render the status container empty then fill it, or accept a heading-level notice.

4. **[Low] Budget range slider has no meaningful spoken value** — `src/app/results/PrioritiesPanel.tsx:188-196`
   - With no budget the thumb sits at `max` and SRs announce e.g. "230", implying a $230 limit when the state is "No limit"; values are unformatted dollars.
   - Fix: `aria-valuetext={value === undefined ? "No limit" : formatPrice(value)}`.

5. **[Low] Over-budget links are below the 44 px touch-target rule** — `src/app/results/OverBudgetList.tsx:24-28`
   - Inline `text-sm` links in a list; CLAUDE.md requires ≥ 44 px touch targets.
   - Fix: `inline-flex min-h-11 items-center` on the link.

6. **[Low] One bad listing fails the whole search** — `src/lib/search/response.ts:9`
   - `z.array(listingSchema)` rejects the entire response if any single listing fails validation → "Search is unavailable right now". Safe, but brittle against real provider data once #14 lands.
   - Fix: flag in the PR for #14 — either #14 guarantees normalized listings or the client drops invalid entries per item.

7. **[Low] URL params parsed by hand, not Zod** — `src/app/results/results-params.ts:18-27`
   - CLAUDE.md: "Zod for every external boundary". The hand-rolled parser is correct and tested (trim, 200-char cap, NaN/Infinity/negative), but e.g. `budget=0x10` is accepted as 16.
   - Fix (optional): wrap in a small `z.object` with `z.coerce`; not blocking.

8. **[Low] `[refactor]` commit changed UI** — 5ccf403
   - The message says "Behaviour unchanged", but it added `focus-visible` outline classes (green commit 1088ca1 had none: grep returned 0). Visible a11y change smuggled into a refactor.
   - Fix: future — separate `fix(results):`/`feat` commit. No action needed on the branch.

9. **[Nit] Copy deviations from the screenshot:**
   - `QuerySummary.tsx:27` "N platforms · …" vs design "5 platforms searched" (code counts platforms present in results — defensible, but the wording differs).
   - `ListingCard.tsx:43-49` "4.6 · 12,840 reviews" vs design "★ 4.6 (12,840 reviews)".
   - `OverBudgetList.tsx:19` "Over your $200.00 budget" vs design "$200".

10. **[Nit]** `text-white` is Tailwind's default palette, not a DESIGN token (`styles.ts:5`, `ListingCard.tsx:71`, `PrioritiesPanel.tsx:70`). Use `surface` or add an `on-primary` token to stay strictly token-only. (No hex, no inline styles — good.)

11. **[Nit]** Functions well over the ~40-line guideline: `PrioritiesPanel` (~66), `ListingCard` (~60), `RankedResults` (~63).

12. **[Nit]** Image `alt={l.title}` (`ListingCard.tsx:91`) duplicates the card title that already names the article; `alt=""` would be cleaner, but the AC1 test relies on the img name.

13. **[Nit]** `[red]` commits fail only because the module doesn't exist yet (verified via `git ls-tree`: implementation files absent at 8798322, 2b4f8f7, 2f317aa, 708e231). Valid but weak red — proves "module missing", not "behavior unmet".

14. **[Nit]** `key={f.source}` for `failedSources` (`SourceFailureNotice.tsx:17`) — duplicate source names would collide.

### AC verification

| #   | AC                                                                                                   | Status                                     | Evidence                                                                                                                                                                                                                                                                                                                                 |
| --- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Card shows title, platform, price, rating, reviews, shipping/returns, match type, deal score, badges | Pass                                       | `ListingCard.tsx:19-80`; `ResultsView.test.tsx:56-78` (all fields on AuraSound, score 61 — I re-derived: 0.3·0.288+0.45·0.6+0.25·1 = 60.65 → 61), `:80-95` (missing data/Limited data, no invented values), `:97-102` (LOWEST PRICE), `:243-252` (TOP RATED). "Why this rank" deferred to #18 (not in this AC).                          |
| 2   | Sliders + presets re-rank instantly, no new API call (≤ 100 ms)                                      | Pass (behavior); timing partially verified | `ResultsView.tsx:67-70` `useMemo` over local state; `use-search.ts:18-30` fetches only per query/retry. Tests `:132-208` (re-rank, presets w/ aria-pressed, ties, all-zero), `:269-281` (fetch called exactly once across slider/preset/budget). Perf test (1,000 listings < 100 ms) passes; browser timing evidence absent (Finding 1). |
| 3   | Over-budget listings under "Over your budget"                                                        | Pass                                       | `OverBudgetList.tsx`, `ResultsView.tsx:109-111`; tests `:212-241` incl. boundary ($179.99 at $179.99 stays in, $179.98 moves out) and region name.                                                                                                                                                                                       |
| 4   | Notice names any failed source                                                                       | Pass                                       | `SourceFailureNotice.tsx`, `StatusPanels.tsx:67-104`; tests `:285-316` (partial success with notice + 6 listings; all-failed case). Source model provisional pending #14.                                                                                                                                                                |

### Ranking correctness

- UI computes no scores; reads `rank/badge/dealScore/factors/limitedData` from `rankListings`. Presets match PRD values exactly. `clampWeight` 0–100 step 5, NaN/Infinity→0; all-zero weights shows a note and falls to the engine's price tie-break. Budget boundary `price > budget` (equal stays in); 0 budget is a real limit.
- `weightShares`/`presetFor` are display-only helpers in `src/lib/ranking` with no I/O.

### Architecture / contracts

- `page.tsx` is a Server Component awaiting `searchParams` inside `<Suspense>` (required by `cacheComponents`); `"use client"` only on `ResultsView`, `PrioritiesPanel`, `ListingCard` (image fallback state), `use-search`. Client-side fetch justified in the plan (route handler owns caching/rate-limit). No global store, no `localStorage`.
- `/api/search` contract clearly marked provisional (`response.ts:1-2`, plan); Zod-validated; invalid JSON/404/429/network mapped to error states. Fixture lives only in `tests/fixtures/` and is imported only by the test — production shows the "unavailable" error without #14, never fake listings.
- No dead controls: compare/heart/report not rendered (test asserts absence). Only scope addition is the "Default" preset (Finding 2).

### Design / a11y

- One `main` per state; `aside` for priorities; `section`s; each card an `article` named by its title; heading order h1 (query) → h2 (priorities, deals) → h3 (cards). Presets are `<button aria-pressed>`; weight sliders labelled with `aria-valuetext` + hint; budget input labelled with `aria-invalid` + error message; decorative SVGs `aria-hidden`; focus rings present; controls `min-h-11` except over-budget links (Finding 5). Tokens used throughout except `text-white` (Finding 10). Arbitrary px values (1240, 300, 260, 30, 28) match DESIGN dimensions.
- 390 px not verified (no browser); the card's `flex-wrap` should stack correctly by arithmetic.

### Tests

- Component tests use roles/labels via Testing Library + userEvent, deterministic, no snapshots; expected values were hand-derived and agree with the PRD formula. The "no buttons rendered" test (`ResultsView.test.tsx:104`) is a guard, not a feature claim — fine.
- Coverage gate measures only `src/lib/**`, so the `src/app/results` UI is not coverage-gated (pre-existing config; acknowledged in the plan).
- TDD order: plan → deps → red/green ×4 (presets, client, params/format, view) → refactor; red commits are test-only.
- I could not replay the red commits (archive into a temp dir was denied by the permission system).

### Security

- Listing `url`/`imageUrl` must be https (Zod rejects `javascript:`; tested). External links `target="_blank" rel="noopener noreferrer"` with SR "(opens in a new tab)". Images `referrerPolicy="no-referrer"` + `unoptimized` (no image-proxy SSRF surface). No `dangerouslySetInnerHTML`, no secrets client-side; "Refine search" uses an encoded relative path.
- `npm audit`: 0 vulnerabilities after the three dev deps (recorded as human-approved in the commit message).

### Commands run (exit codes)

- `npm run lint` → 0; `npm run format:check` → 0; `npm run typecheck` → 0
- `npm run test:coverage` → 0 (18 files, 324 tests; Statements 95.62%, Branches 95.83%, Functions 97.82%, Lines 96.25%; ranking gate ≥ 90% intact)
- `npm audit --audit-level=high` → 0 (found 0 vulnerabilities)
- `npm run build` → 0 (`/results` built as partial prerender)
- `git log`, `git show --stat`, `git ls-tree` for TDD hygiene
- Not run: Playwright/browser at desktop + 390 px; red-commit replay (denied).

Relevant files:

- <project>/DealPilot-17-results-page/src/app/results/ResultsView.tsx
- <project>/DealPilot-17-results-page/src/app/results/PrioritiesPanel.tsx
- <project>/DealPilot-17-results-page/src/app/results/ListingCard.tsx
- <project>/DealPilot-17-results-page/src/app/results/OverBudgetList.tsx
- <project>/DealPilot-17-results-page/src/app/results/SourceFailureNotice.tsx
- <project>/DealPilot-17-results-page/src/app/results/results-params.ts
- <project>/DealPilot-17-results-page/src/lib/ranking/presets.ts
- <project>/DealPilot-17-results-page/src/lib/ranking/rank.perf.test.ts
- <project>/DealPilot-17-results-page/src/lib/search/response.ts
- <project>/DealPilot-17-results-page/docs/plans/17-results-page.md

### Decision: APPROVE WITH NITS
