# feature-reviewer — follow-up review (verbatim)

The same `feature-reviewer` subagent, resumed on 2026-12-12 at `6a8c9a8` (changes since `210d325`). Its output is copied verbatim below.

---

## Follow-up feature review: feat/19-compare @ 6a8c9a8 (changes since 210d325)

The fixes are correct and nothing regressed. All gates pass at HEAD, including `format:check`, which failed last time. Two small Nits remain, and neither blocks.

I did not apply formal C.L.E.A.R. scoring because its definition is not in the repo. I did not run `npm run build`, as instructed.

### Status of previous findings
| # | Finding | Status | Verification |
|---|---|---|---|
| 1 | format:check red | **Fixed** | The scripts are now `.js.txt` (6a8c9a8), outside the Prettier glob. `npm run format:check` exits 0 ("All matched files use Prettier code style!"). |
| 2 | `<h2>` inside `<th>` | **Fixed** | `CompareTable.tsx:116` is now a block `<span>`. The test helper `columnTitles` (`CompareView.test.tsx:43-60`) picks the longest known title in each header. That handles "Vellum H7 …" vs "… (Open Box)", and an unknown title gives `null`, which still fails the `toEqual` checks. |
| 3 | Focus lost after Clear | **Fixed** | `ResultsView.tsx:204-207` sets `pendingFocus`. The test at `CompareSelection.test.tsx:161` checks that focus ends on the "Best deals for you" heading. The red run failed on exactly that (`<body>` vs `<h2 id="deals-heading">`). |
| 4 | Unknown ids use up slots | **Fixed** | `parseCompareIds(raw, isKnown)` (`compare-params.ts:34-62`) checks duplicates against a `seen` set, so a repeated unknown id counts as a duplicate, not as missing twice. Unknown ids are counted as `missing` before the cap. Results (`use-compare-selection.ts:16`) and `/compare` (`CompareView.tsx:91-94`) both use it. Tested at the unit level (`compare-params.test.ts`, "gone1,a,gone2,b,a,c,d,e"), on Results (4 unknown ids + aura → aura selected), and in the view (4 columns plus the reworded notice). The red run failed on behaviour for both the unit and Results tests. |
| 5 | Header Compare link drops the selection | Deferred (follow-up) | Accepted: the header link is shared code from #17. |
| 6 | Tray height on phones | Deferred (limitation) | Accepted. Please record it in the PR or the evidence file. |
| 7 | Tint on an over-budget first column | **Fixed** | `CompareTable.tsx:77-78`: `i === 0 && columns[0]?.rank !== null`. It is not covered by a test (see Nit 2). |
| 8 | Notices missing from the empty state | **Fixed** | `CompareView.tsx:45-55` passes `notesFor(parsed)` to `CompareEmpty`, which renders the new shared `Notices` component. The test at `CompareView.test.tsx:141` checks for "1 duplicate was ignored.". |
| 9 | Evidence bloat | Partly fixed | The duplicate 01/02 PNGs are gone and the raw red log is kept by choice. `docs/evidence/19-compare.md` is still to be written after this review, as you said. |
| 10 | Weights not carried back | Deferred (documented in the plan) | Accepted. |

### Remaining findings
There are no Blocker, Major or Minor findings.

1. **[Nit] A branch that can never run drops the first note** — `src/app/compare/CompareView.tsx:101-106`
   - Problem: when `columns.length < 2` and `selection.missing === 0`, the code renders `rest`, which leaves out the first note.
   - Why it is only a Nit: that path cannot happen today. Every known id becomes a column, and the earlier check requires at least 2 parsed ids, so fewer than 2 columns implies `missing > 0`. A later change to `selectForCompare` could make it reachable.
   - Fix: `notes={selection.missing > 0 ? [`${first} ${again}`, ...rest] : notesFor(selection)}`, or drop the ternary.

2. **[Nit] Test gaps in the review-fix commits**
   - The tint fix (finding 7) has no test. A small view test would cover it: two over-budget selections, then assert column 0 has no `bg-primary-tint`, or better, check a role-level effect if one exists.
   - In red commit cebcfdd, 12 `CompareView` tests failed only because the prop was renamed (`TypeError: Cannot read properties of undefined (reading 'ids')`), not because of the new behaviour. The Results and unit reds did fail for the right reasons, and the green commit proves the view behaviour, so the trail is acceptable.
   - The plan's parse rules (`docs/plans/19-compare.md`, "URL contract") still say "after that, only the **first 4** are kept" with no mention of unknown ids being skipped first. Update that line when you write the evidence file.

### Regression check
- **Architecture and state:** the URL is still the only selection state. `rankListings` is still the only source of scores. `selectForCompare` now returns columns only, and `missing` comes from parsing. `Notices.tsx` has no `"use client"` and is safe to import into both the server-safe and client components.
- **Rendering:** no inline styles or hex values, and the same token classes as before.
- **Accessibility:** the role and label behaviour of toggles, tray and table is unchanged. Column headers keep their accessible names from the span text.
- **Security:** `isKnown` is a membership check on a `Set`, so ids still never reach markup or URLs unescaped.

### Commands run (HEAD 6a8c9a8, clean tree)
- `npm run lint` → exit 0
- `npm run format:check` → exit 0
- `npm run typecheck` → exit 0
- `npm run test:coverage` → exit 0
  - 395 tests passed.
  - All files: 96.51% statements, 95.83% branches.
  - `src/lib/compare`: 100% statements, 97.67% branches.
  - The ranking gate passes.
- `git diff 210d325..HEAD -- src tests`, and a review of `docs/evidence/19/logs/red-6-review-fixes.log` (17 failing tests, reasons checked one by one)
- Not run: `npm run build` (excluded by your instruction) and a live browser check. I did not inspect the updated screenshot `06-compare-notices-1440.png`.

### Decision: APPROVE WITH NITS
The two Nits above are optional. Writing `docs/evidence/19-compare.md`, which should also record limitations 5, 6 and 10 and fix the stale plan line, is the only follow-up I'd want done before merge.
