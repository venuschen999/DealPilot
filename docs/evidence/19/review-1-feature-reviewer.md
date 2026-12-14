# feature-reviewer — first review (verbatim)

Subagent type `feature-reviewer` (`.claude/agents/feature-reviewer.md`), run 2026-12-12 on `git diff origin/feat/17-results-page...HEAD` at `210d325`. Output copied verbatim below.

---

## Feature review: feat/19-compare @ 210d325 (diff `origin/feat/17-results-page...HEAD`, 15 commits)

I did not apply formal C.L.E.A.R. scoring because its definition is not in the repo. As you asked, I did not run `npm run build`.

### Findings (most severe first)

1. **[Major] `npm run format:check` fails at HEAD, so CI will be red** — `docs/evidence/19/browser/check-desktop.js`, `docs/evidence/19/browser/check-interactions.js`
   - Problem: the last commit, 210d325 "docs(evidence): … Playwright MCP scripts", added two `.js` files that are not Prettier-formatted. CI's format step checks `**/*.{ts,tsx,js,…}`. The committed `docs/evidence/19/logs/gate-format.log` says "All matched files use Prettier code style!", but that log was written in b42d9a8, before these files existed, so it does not cover HEAD.
   - Reproduction: `npm run format:check` exits 1 with `[warn] docs/evidence/19/browser/check-desktop.js` and `[warn] …/check-interactions.js`.
   - Fix: run `npx prettier --write docs/evidence/19/browser/*.js`, or save the scripts with a non-checked extension (e.g. `.js.txt`). Then re-run the gate and refresh the log. Do not lower the CI check.

2. **[Minor] `<h2>` inside `<th>` is invalid HTML** — `src/app/compare/CompareTable.tsx:114`
   - Problem: the HTML content model for `th` forbids heading descendants. Assistive tech may handle it, but it breaks the document outline and HTML validators flag it.
   - Fix: use a `<span className="block mt-2 text-[17px] font-semibold">` or a `<p>`. The `th scope="col"` already names the column. Update `columnTitles()` in `CompareView.test.tsx:45-50`, which finds titles via `getByRole("heading", { level: 2 })`; it can match the title text inside each `columnheader` instead.

3. **[Minor] Focus is lost after "Clear"** — `src/app/results/ResultsView.tsx:203` (and `CompareControls.tsx:123`)
   - Problem: `remove` sets `pendingFocus` so focus moves to the tray heading or the deals heading (lines 194/205). `clear` does not. Clear unmounts the tray along with the focused Clear button, so keyboard focus drops to `<body>`. The Clear test (`CompareSelection.test.tsx:161`) does not check focus.
   - Fix: `clear: () => { pendingFocus.current = true; selection.clear(); }`. With the tray gone, `focusAfterRemove` falls back to `dealsHeadingRef`. Add an assertion that `document.activeElement` is the "Best deals for you" heading.

4. **[Minor] Unknown ids use up the 4 slots before they are matched against listings** — `src/app/results/use-compare-selection.ts:16`, `src/lib/compare/compare-params.ts:40-47`
   - Problem: `parseCompareIds` caps the list at 4 and only then filters against known listings. On Results, `?ids=gone1,gone2,gone3,gone4,aura-q45-amazon` selects nothing. On `/compare`, the test at `CompareView.test.tsx:271` shows a stale `gone` id taking a slot, so only 3 columns render although 4 valid ids were in the link. The behaviour is deterministic and documented, and Results never writes unknown ids, so only hand-edited or stale links are affected.
   - Fix (optional): in `knownIds`/`selectForCompare`, filter against available ids before applying `MAX_COMPARE`, and count `overLimit` after that filter. Otherwise, state the rule in the plan's parse rules.

5. **[Minor] The header "Compare" nav link drops the selection** — `src/components/NavLinks.tsx:9` (existing code, now visible)
   - Problem: with 2–4 items selected on Results, clicking the header Compare goes to bare `/compare` and shows the empty state. This does not break US-5, but the selection now exists, so the empty state looks wrong here.
   - Fix: a follow-up issue, or build the nav href from the current URL when on Results.

6. **[Minor] At 390 px the tray takes about a third of the screen** — `src/app/results/CompareControls.tsx:105-121`
   - Problem: in `docs/evidence/19/11-results-four-selected-390.png`, four full-width chip rows plus the buttons fill about 300 px of an 844 px viewport. The sticky tray can then cover the focused card or toggle while tabbing.
   - Fix: on small screens, collapse the chips (e.g. show only the count plus a disclosure), or add `scroll-padding-bottom` matching the tray height.

7. **[Nit] The first column gets the top-pick tint even when it is over budget** — `CompareTable.tsx:76`
   - Problem: `tint(i)` is index-based. If every selected listing is over budget, column 0 is tinted `primary-tint` while tagged OVER BUDGET.
   - Fix: tint when `c.rank !== null && i === 0`.

8. **[Nit] Duplicate/invalid/over-4 notices are dropped on the empty-state path** — `src/app/compare/CompareView.tsx:36-47`
   - Problem: `?q=x&ids=a,a` shows the empty state and never says a duplicate was ignored.
   - Fix: pass `notesFor(selection, 0)` into `CompareEmpty` as well.

9. **[Nit] Repo bloat and an evidence mismatch**
   - `01-compare-empty-1440.png` is byte-identical to `13-…`, and `02-results-one-selected-1440.png` to `10-…`.
   - `red-3-results-selection.log` is 11,478 lines, mostly a DOM dump.
   - The plan names `docs/evidence/19-compare.md`, which does not exist on the branch.

10. **[Nit] "Back to results" resets the weights to 30/45/25** — the plan records this as a known limitation (the weight param `w` is not carried back; #21 owns saved weights). I am noting it only so it gets tracked.

There are no Blocker findings.

### Acceptance criteria

| Criterion | Status | Evidence |
|---|---|---|
| AC1 Compare buttons disabled below 2 | Pass | `CompareControls.tsx:63-75` renders a real `<button disabled>` reading "Select at least 2" / "Select at least 2 to compare". Tests at `CompareSelection.test.tsx:63` (0 and 1 selected, both buttons) and `:93` (links at 2). Red log 3 failed on missing buttons, which is the right reason. |
| AC1 Maximum is 4 | Pass | `use-compare-selection.ts:46` checks the live URL. `ResultsView.tsx` disables unselected toggles when full and points `aria-describedby` at the hint. Test `:113` covers the 5th toggle disabled with hint and the swap, `:207` covers rapid toggles. On `/compare`, `parseCompareIds` caps at 4 with a notice (`compare-params.test.ts:37`, `CompareView.test.tsx:271`). |
| AC2 `/compare?ids=` marks best value per row | Pass (with the recorded human decision that Deal score is untagged, following the mockup) | `best-values.ts` and `CompareTable.tsx:144-170`. Tests: `best-values.test.ts` (8 cases: ties, all-tied, missing, zero) and `CompareView.test.tsx:162` (Price, Return, Rating and Reviews checked against the fixture), `:185` (ties and missing). These would fail without the feature (red log 4). |
| AC3 No ids shows the empty state | Pass | `CompareView.tsx:36`. Tests `CompareView.test.tsx:76` (no ids, no fetch, copy, 3 steps, both actions), `:105` (1 id), `:114` (no q), `:131` (all ids stale). The copy matches DESIGN §4.4. "Top picks…" is deferred to #21 as the plan records. |

### Design and accessibility observations
- **Design:** the copy matches DESIGN §4.2–4.4 and `03-compare.png`: H1 "Compare {n} products", the weights/budget line, "BEST OVERALL · #1" / "#2" / "OVER BUDGET" tags, the BEST tag as text in `text-deal`, and the footer line. Battery/Weight/Pros/Cons/Saved and the summary are omitted with comments citing #18/#20, which is justified because `Listing` has no spec fields.
- **Code rules:** there are no inline styles and no hex values. Arbitrary sizes (`text-[34px]`, `max-w-[1200px]`) follow the #17 pattern.
- **Controls and roles:** toggles use `aria-pressed` and keep a stable name, "Compare {title}". Icon-only remove buttons have `aria-label`, and every target is `min-h-11` or `size-11`. The tray is a labelled region and the table has an sr-only caption with `scope` on headers. Notices use `role="status"`. "View on" links carry sr-only titles and `rel="noopener noreferrer"`. Focus moves after removing a chip and is tested at `:136`, but not after Clear (finding 3).
- **Not verified:** I did not check the 390 px compare and Results layouts live, because I could not run the server. I only reviewed the committed screenshots.

### Architecture, ranking and state
- **URL is the only store:** no `localStorage`, `sessionStorage`, context or global store anywhere in the diff (grep clean). Selection is read with `useSearchParams` and written with `history.replaceState`. Handlers read `window.location`, which fixes the rapid-click race.
- **UI computes no scores:** `select.ts` calls `rankListings` and only filters and reorders; the table formats values and calls `bestIndexes`.
- **Client boundary:** `page.tsx` is a server component that parses params in Suspense. `"use client"` is only on `CompareView`, `CompareControls` and the hook.
- **Ranking rules:** over-budget columns use `price > budget`, so `price === budget` stays in, inherited from `rankListings`. Zero weights are handled by `weightShares` and `dealScore`.
- **Scope:** the only creep is evidence bloat; there is no unrelated code.
- **Re-run search dependency:** `/compare` re-runs the search on the provisional #14 contract, as the plan records. Each visit costs one rate-limited search until #14's cache exists. The plan flags this; I list it as a known integration dependency.

### Testing observations
- **Test style:** names cite US-5/#19 ACs and use roles and labels. There are no snapshot tests and fetch is stubbed with the fixture.
- **Red commits:** five `[red]` commits each precede their `[green]`. Red 1, 2 and 4 failed on a missing module, an acceptable but weak red. Red 3 and 5 failed on behaviour.
- **Navigation shim:** `tests/helpers/next-navigation.ts` simulates Next's `replaceState` → `useSearchParams` sync. Real Next behaviour is backed only by the Playwright MCP evidence, so that coupling should be re-checked by the #25 E2E suite.
- **Coverage gaps:** `select.ts` has no direct unit test (it is covered through `CompareView`). Coverage overall is 96.47% statements; `src/lib/compare` is 100% statements and 97.5% branches.

### Security observations
- Ids from the URL are untrusted. They are length-capped (512), control characters are rejected, and they are used only for `Set` lookups and React text, never as markup or a URL target.
- Hrefs are built with `URLSearchParams`/`encodeURIComponent` and always start with `/compare` or `/results`, so there is no open redirect.
- Listing URLs are https-only through the Zod `Listing` schema (`src/lib/sources/types.ts:29`).
- No `dangerouslySetInnerHTML` and no secrets. The evidence scripts contain only fixture data.

### Commands run
- `npm run lint` → exit 0
- `npm run format:check` → **exit 1** (2 files, finding 1)
- `npm run typecheck` → exit 0
- `npm test` → exit 0, 23 files, 392 tests passed
- `npm run test:coverage` → passed; All files 96.47% statements, 95.78% branches; `compare` 100% / 97.5%
- `git log` / `git show --stat` on the red commits, a grep for forbidden patterns, and `cmp` on the evidence PNGs
- Not run: `npm run build` (excluded by your instruction) and a live browser check

### Decision: REQUEST CHANGES
The only blocking item is finding 1: format:check is red at HEAD, so CI fails, and the evidence log claims otherwise. After fixing it, refresh `gate-format.log`. I would also fix findings 2 and 3 (small a11y and validity fixes) in the same pass; the rest are optional.
