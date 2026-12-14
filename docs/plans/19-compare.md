# Plan: Issue #19 — Compare tray and `/compare` page

Branch `feat/19-compare` in worktree `../DealPilot-19-compare`, created by the parent session on 2026-12-11T23:29:23Z with
`git worktree add -b feat/19-compare "../DealPilot-19-compare" origin/feat/17-results-page` (then `git branch --unset-upstream`).
Base `7434460` = head of draft PR #30 (#17 Results page), which is still open, so this branch is stacked on #17 and its draft PR targets `feat/17-results-page`.
This plan is committed before any test or implementation code.

## Issue

[#19](https://github.com/venuschen999/DealPilot/issues/19) — "Select 2–4 listings and compare them side by side; selection lives in the URL." Story US-5 (Compare); US-6 (Explain) only where it touches the compare page.

### Acceptance criteria (verbatim from the issue)

1. Compare buttons are disabled below 2 selections; the maximum is 4
2. `/compare?ids=` marks the best value per row
3. No ids shows the empty state

PRD US-5: "2–4 listings can be selected; compare buttons are disabled below 2." / "`/compare?ids=` shows the selected listings with the best value per row marked; no ids shows the empty state."

## Dependency status (checked 2026-12-12)

| Issue                           | State              | Consequence for #19                                                                                                                                                                                   |
| ------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #17 Results page (draft PR #30) | Open, CI green     | Base of this branch. Reuse `ResultsView`, `ListingCard`, `useSearch`, `searchListings`, format helpers. #19's PR is stacked on #30.                                                                   |
| #9 Ranking engine               | Closed             | `rankListings` computes every score, rank and badge. The compare UI computes no score.                                                                                                                |
| #14 `POST /api/search`          | Open, no branch/PR | No route and no lookup-by-id. `/compare` re-runs the search through #17's provisional client contract (below). Integration with the real route is **pending**; tests and browser checks use fixtures. |
| #18 Explanations                | Open               | The 3-bullet "Recommendation summary" and the Pros/Cons rows are #18's (AI + template fallback). Not rendered; a comment marks the slot.                                                              |
| #20 Wishlist                    | Open               | "Saved ♥" in the compare table is #20's. Not rendered.                                                                                                                                                |
| #21 Saved weights + history     | Open               | "Top picks from your last search" on the empty state needs search history (#21). Not rendered.                                                                                                        |
| #25 E2E                         | Open               | Full Playwright suite is #25. #19 does a Playwright **MCP** browser check only.                                                                                                                       |

### Missing contract (named exactly)

There is no way to fetch a listing by id: listings are not persisted (architecture: "Listings themselves are not stored, except as snapshots in wishlist items and cached search payloads") and #14 defines only `POST /api/search { queries }` → `{ listings, failedSources }`. #19 therefore depends on two properties of #14 that are documented but not yet implemented:

1. `POST /api/search` with the same query within 30 minutes returns the cached payload (US-2 AC3), so the ids seen on Results are found again.
2. `Listing.id` is stable for the same provider result (today `google-shopping:<product_id ?? url>` in `normalize.ts`).

If #14 changes either, `/compare` shows the "no longer available" notice rather than wrong data. Integration checks pending until #14 merges: real route response parsed by `searchResponseSchema`; cache hit for the compare request; ids from a live result resolve on `/compare`.

## Human decisions (asked 2026-12-12 via AskUserQuestion)

| Topic                    | Decision                                                                                                                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How `/compare` gets data | **Re-run the search.** The compare URL also carries `q`; the page calls the same `POST /api/search`, ranks the full set with `rankListings`, and picks the ids. Stale ids get a notice.      |
| Weights and budget       | **In the URL.** The compare link adds `budget` and `w=price-quality-popularity` (e.g. `w=30-45-25`); missing or invalid values fall back to 30/45/25 and no budget.                          |
| BEST ties                | **Mark all tied; need 2 values.** Every listing sharing the best value gets BEST, except when all compared listings tie (no marker). Missing never wins; fewer than 2 present values → none. |
| Dependencies             | None added. Testing Library, jsdom and fast-check are already in `package.json`.                                                                                                             |
| C.L.E.A.R.               | Definition not in the repo: formal C.L.E.A.R. stays **pending**.                                                                                                                             |

## URL contract (the only selection state)

- Results: `/results?q=<text>&budget=<dollars>&ids=<id>,<id>…` — `ids` is new and optional.
- Compare: `/compare?q=<text>&ids=<id>,<id>…&budget=<dollars>&w=<p>-<q>-<pop>`.
- Each id is escaped (`%` → `%25`, `,` → `%2C`) and joined with `,`, then the value is URL-encoded as a whole. Ids from the URL are untrusted: split on `,`, unescaped, trimmed.
- Parse rules (deterministic, URL order kept): empty, over-512-character or control-character ids are **invalid** and dropped; **duplicates** keep the first occurrence; ids that are not in the current listings count as **missing** and use no slot (added after review finding 4); after that, only the **first 4** are kept. Each kind of drop is counted so the page can say so.
- `w`: three integers 0–100 joined by `-`; anything else → `DEFAULT_WEIGHTS`. `budget`: `parseBudget` from #17.
- No `localStorage`/`sessionStorage`, no context or global store: Results reads `ids` with `useSearchParams()` and writes with `window.history.replaceState` (Next 16 docs, "Linking and navigating → Native History API": Next integrates `replaceState` with `useSearchParams`, no server round-trip). Refresh and Back to results therefore restore the selection.

## Behaviour

### Results (tray + toggles)

- Each ranked card gets a **+ Compare / ✓ Comparing** toggle (`<button aria-pressed>`, ≥ 44 px, accessible name includes the title).
- Selection = URL ids ∩ current listing ids, in URL order. Unknown ids in the Results URL are ignored and dropped on the next write.
- With 4 selected, unselected toggles are disabled and described by "You can compare up to 4 products."
- List header: **Compare selected (n)**; sticky bottom tray (`tray` colour, shown when ≥ 1 selected): "{n} selected for comparison", one chip per item with an icon-only × button (`aria-label="Remove {title} from comparison"`), **Clear**, **Compare side by side**.
- Below 2: both compare buttons are real `<button disabled>` reading "Select at least 2" / "Select at least 2 to compare". At 2–4 they are links to `/compare?…` with the current q, budget, weights and ids.
- Over-budget listings have no toggle (they are not ranked cards); a selected listing that moves over budget stays selected and is tagged OVER BUDGET on `/compare`.

### `/compare`

- Server `page.tsx` reads `searchParams` inside `<Suspense>` (as `/results` does) and parses them; the client `CompareView` fetches with `useSearch(q)`.
- **Empty state** (DESIGN §4.4, `03b-compare-empty.png`) when there are fewer than 2 valid ids, or no `q`: "No products selected yet", the explainer, the three steps, **Choose from results** (to `/results?q=…` when `q` is known) and **Start a new search** (`/`). "Top picks from your last search" is omitted (#21).
- Loading → status line; search error → #17's error panel with Try again.
- Resolved ids < 2 → empty state plus a notice that the selected listings are no longer in the results (e.g. cache expired).
- Resolved ≥ 2 → H1 "Compare {n} products", "Scored with your weights: Price p% · Quality q% · Popularity pop%" (+ "· Budget $b"), Back to results link (keeps q, budget, ids), notices for missing/duplicate/invalid/over-4 ids, and the table.
- **Table** (`<table>` in an `overflow-x-auto` box): first column = attribute names (`<th scope="row">`); one column per listing, in-budget ones by rank, then over-budget ones in URL order; the first column is the top pick (tinted `primary-tint`). Header tag: `{badge} · #{rank}` or `#{rank}`, `OVER BUDGET` for over-budget.
- Rows and BEST direction: Deal score (higher, shown in `primary`), Price (lower), Shipping (text, not compared: free-text provider data), Return window (higher; 0 = "No returns" is a real value), Rating (higher), Reviews (higher), Image match (not compared), actions row (View on {Platform}). Battery/Weight rows from the mockup are omitted: `Listing` has no spec attributes (DESIGN: "render whatever attributes the listings share").
- The winning value is bold with an orange **BEST** tag (text, so the meaning is not colour-only). Missing values read "Not listed"/"No rating" and never win.
- No "Sample listings for illustration" tag and no sample data in production.

## Module structure

| File                                       | Kind                    | Purpose                                                                                |
| ------------------------------------------ | ----------------------- | -------------------------------------------------------------------------------------- |
| `src/lib/compare/compare-params.ts`        | pure                    | `MAX_COMPARE`, parse/serialise ids, parse/format weights, `compareHref`, `resultsHref` |
| `src/lib/compare/best-values.ts`           | pure                    | `bestIndexes(values, "higher" \| "lower")` with the tie/missing rules                  |
| `src/app/results/use-compare-selection.ts` | client hook             | URL-backed selection (`useSearchParams` + `replaceState`)                              |
| `src/app/results/CompareToggle.tsx`        | client                  | + Compare / ✓ Comparing                                                                |
| `src/app/results/CompareTray.tsx`          | client                  | sticky tray + `CompareButton` (disabled `<button>` / enabled `<Link>`)                 |
| `src/app/compare/page.tsx`                 | server                  | parse `searchParams` in Suspense                                                       |
| `src/app/compare/CompareView.tsx`          | client                  | fetch, rank, resolve, notices                                                          |
| `src/app/compare/CompareTable.tsx`         | client (presentational) | table + BEST tags                                                                      |
| `src/app/compare/CompareEmpty.tsx`         | server-safe             | empty state                                                                            |

Server/client boundary: page parses params on the server; all listing data stays in the browser after `POST /api/search` (no API keys involved; ranking client-side as CLAUDE.md requires).

## Accessibility

Real buttons/links; `aria-pressed` on toggles; `aria-label` on icon-only remove buttons; disabled compare buttons are real `disabled` buttons with visible text; min-h-11 (44 px) targets; table with `<caption>` (sr-only), `scope` on headers; BEST is text; notices in `role="status"`; tray is a labelled `<section>`; focus stays on the toggle after toggling; after removing a chip, focus moves to the tray heading so it is not lost.

## TDD cycles (one `[red]` → `[green]` each; `[refactor]` only if it improves the code)

1. `compare-params`: parse (duplicates, invalid, > 4, commas in ids, round trip), weights param, hrefs.
2. `best-values`: higher/lower, ties, all-tied → none, missing never wins, < 2 values → none.
3. Results selection (Testing Library, `next/navigation` shimmed in the test to Next's documented `replaceState` ↔ `useSearchParams` sync): toggles + `aria-pressed`, disabled below 2 with copy, 4-item limit, keyboard selection and removal, Clear, URL `ids` written, selection restored from the URL, compare href.
4. `/compare` view: empty state (no ids / 1 id / no q), table + BEST per row from the fixture, ties and missing data, over-budget tag, notices for missing/duplicate/invalid/over-4 ids, all-stale → empty + notice, search error, Back to results href.

Test names cite `US-5 AC1/AC2` and `#19 AC1–AC3`.

## Test strategy

- Unit (Vitest) for the two pure modules, plus a fast-check property: `parseCompareIds(serialize(ids))` returns the unique valid ids (fast-check is already a dev dependency).
- Component tests (jsdom, Testing Library) through roles and labels; `fetch` stubbed with `tests/fixtures/search/headphones-results.json`; extra fixture listings built in the test where ties/missing values are needed.
- Browser (Playwright MCP, production build on :3000, only `/api/search` mocked with `page.route` and the fixture): 1440 px and 390 px; keyboard selection/removal, 4-item limit, URL, BEST markers, refresh, direct navigation, empty state. Screenshots to `docs/evidence/19/`.

## Rubric mapping

TDD commit trail, component tests, worktree + stacked branch, skill/agent/MCP usage, AI disclosure in PR, evidence file `docs/evidence/19-compare.md`; rubric rows marked "on `feat/19-compare`, not merged".

## Risks

- #14 may change the response shape or ids → compare shows the stale notice; pending integration checks listed above.
- Each `/compare` load counts against the 20-searches-per-10-minutes limit (#14); the rate-limited error panel covers it.
- Weights are not restored on Back to results (Results has no `w` param; #21 owns saved weights) — documented limitation.

## Definition of done

All three AC covered by named tests and verified in a browser; `npm run lint`, `format:check`, `typecheck`, `test`, `test:coverage` (70 % / 90 % ranking), `npm audit --audit-level=high`, `npm run build` pass; feature-reviewer findings addressed with a follow-up review; evidence and rubric updated; draft PR to `feat/17-results-page` open. Merging is the team's step.
