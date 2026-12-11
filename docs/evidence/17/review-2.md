<!-- feature-reviewer subagent (subagent_type "feature-reviewer"), follow-up review launched 2026-12-11 ~23:2x UTC from the session rooted at the worktree, on git diff 2384ca5..HEAD (HEAD 51f6083), told not to run npm run build. Output below is verbatim (the harness's 2-space indent removed). It did not run a build. -->

## Follow-up feature review — feat/17-results-page @ 51f6083 (range 2384ca5..HEAD)

Scope: 6d5d42f [red], 14ea3c0 [green], 6ac29f9, 161f202, 51f6083. Read-only; no build run. Formal C.L.E.A.R. not applied (definition not in repo).

### Prior findings — verification

| #                 | Claimed resolution                                      | Status                      | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------- | ------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1                 | Evidence file being written                             | **Not verified (open)**     | `docs/evidence/17-results-page.md` still does not exist; still referenced at `src/lib/ranking/rank.perf.test.ts:8` and `docs/plans/17-results-page.md:137`. Untracked `docs/evidence/17/` holds only 8 PNGs. More important now: the 51f6083 commit message states browser p95 was **97–108 ms before the fix** (over the PRD's 100 ms), and the post-fix number it says is "re-measured in the evidence" is not visible. |
| 2                 | Only the four PRD presets, no "Default" chip            | **Verified**                | `src/lib/ranking/presets.ts:3-7` (Default entry and `DEFAULT_WEIGHTS` import gone); `presets.test.ts` asserts the exact four and `presetFor(DEFAULT_WEIGHTS) === null`; `ResultsView.test.tsx` "DESIGN §6: shows the four PRD presets and none is pressed" asserts labels + all `aria-pressed="false"`. Plan never mentioned a Default chip.                                                                              |
| 3                 | `aria-live` on count; source notice stays `role=status` | **Verified**                | `src/app/results/ResultsView.tsx:96` `aria-live="polite"`; `SourceFailureNotice.tsx:8` unchanged `role="status"` (as stated). Test "US-4 AC2: the within/over-budget count is announced politely". Weight-slider moves don't change the count text, so no announcement spam.                                                                                                                                              |
| 4                 | `aria-valuetext` on budget slider                       | **Verified**                | `src/app/results/PrioritiesPanel.tsx:195`; test "the budget slider speaks dollars, or 'No limit' when unset" (asserts both "No limit" and "$150.00").                                                                                                                                                                                                                                                                     |
| 5                 | 44 px over-budget links                                 | **Verified**                | `src/app/results/OverBudgetList.tsx:28` `inline-flex min-h-11 items-center` (6ac29f9). No test — acceptable for a CSS-only change.                                                                                                                                                                                                                                                                                        |
| 7                 | Strict decimal `parseBudget`                            | **Verified**                | `src/app/results/results-params.ts:13-21`, regex `/^\d*\.?\d+$\|^\d+\.$/` then `Number.isFinite`. Traced: accepts "150", "1.5", ".5", "5."; rejects "0x10", "0b11", "1e3", "-5", "Infinity", "1e400"; a 400-digit string → Infinity → rejected. New `it.each` cases in `results-params.test.ts`. See N2 for a side effect.                                                                                                |
| 6                 | Flag for #14 in PR                                      | **Not verifiable yet**      | No PR exists. Code unchanged at `src/lib/search/response.ts:9`.                                                                                                                                                                                                                                                                                                                                                           |
| 8                 | Acknowledged                                            | Verified (no action needed) | History only.                                                                                                                                                                                                                                                                                                                                                                                                             |
| 10                | Declined — `text-white` is the repo convention          | **Verified**                | `git show origin/main:<file>` finds `text-white` in `src/components/Header.tsx`, `src/components/SubmitButton.tsx`, `src/app/sign-in/SignInCard.tsx`, `src/app/forbidden.tsx` — predates this branch. The branch uses it consistently (`styles.ts:5`, `ListingCard.tsx:71`, `PrioritiesPanel.tsx:70`). Declining is reasonable; a repo-wide `on-primary` token would be a separate chore.                                 |
| 9, 11, 12, 13, 14 | Nits, left as is                                        | Verified unchanged          | Accepted.                                                                                                                                                                                                                                                                                                                                                                                                                 |

### New findings (ranked)

**Critical / High / Medium:** none.

1. **[Low] N1 — AC2 timing rests on evidence that hasn't landed** — `src/app/results/ResultsView.tsx:103-112`
   - By the author's own numbers the pre-51f6083 browser p95 (97–108 ms) missed the PRD ≤ 100 ms budget. The fix is plausible, but its effect is unmeasured in anything I can read.
   - Fix: the evidence file must report the post-fix p95 with method (fixture size, viewport, prod build, sample count, what "following frame" means) and ideally a 390 px measurement too (cards are tallest there). Don't merge AC2 as "Pass" until it's there.

2. **[Nit] N2 — Typed budget input now rejects browser-valid number syntax** — `results-params.ts:13`, used by `ResultsView.tsx:66`
   - The field is `type="number"`, so a browser accepts "1e3"; it now shows "Enter an amount of $0 or more." (wrong reason). Safe (error, not a wrong budget) and rare.
   - Optional fix: reword the error to "Enter a dollar amount, e.g. 150".

3. **[Nit] N3 — `content-visibility` review (51f6083)**
   - Conventions: OK — arbitrary Tailwind properties, no hex, no inline styles.
   - A11y/find-in-page: `auto` (unlike `hidden`) keeps off-screen content in the accessibility tree, findable via find-in-page and focusable by Tab; the commit message says the same.
   - Clipping: paint containment clips overflow outside the `<li>`. Safe here: the card has no shadow, the border is inside the `li`, and the only focus outline (the "View on" link, offset 2 px) sits inside the article's `p-5` padding.
   - `contain-intrinsic-size`: present (`auto 220px`), and the `auto` keyword remembers real sizes after first render. But 220 px is right for desktop and too small at 390 px, where cards stack to roughly ≥ 450 px. Before cards are rendered, the scrollbar thumb resizes and jumps (End key, fast scroll) can land in the wrong place; scroll anchoring hides most of this when scrolling down.
   - Optional: a breakpoint-specific size, e.g. `max-sm:[contain-intrinsic-size:auto_460px]`. No test covers this — acceptable for CSS in jsdom.

4. **[Nit]** The comment at `ResultsView.tsx:103-104` explains _why_ (good per CLAUDE.md). 161f202 (`.playwright-mcp/` in `.gitignore`) is fine.

### TDD hygiene (new pair)

- 6d5d42f is test-only: `git show --stat` touches only `ResultsView.test.tsx`, `results-params.test.ts`, `presets.test.ts`.
- I could not replay the red commit (`git archive` into the scratchpad was denied by the permission system). By static reading against the 2384ca5 code, each new assertion fails for a **behavioural** reason, not a missing module: exactly four presets (there were five); `presetFor(DEFAULT_WEIGHTS)` null (was `"default"`); four-chip `aria-pressed` (an extra pressed "Default"); `aria-valuetext`/`aria-live` (null); `parseBudget` "0x10"/"1e3"/"0b11" (returned 16/1000/3). A stronger red than round 1's module-missing reds (old finding 13).
- The edited deterministic test (clicking Balanced first) and the "Balanced not pressed" assertion would also pass on the old code — fine, they are re-pointed regressions, not new claims.
- 14ea3c0 changes only implementation files.

### Commands run

- `git log --oneline --stat 2384ca5..HEAD`, `git diff 2384ca5..HEAD`, `git show` (messages/stats), `git show origin/main:<file> | grep -c text-white` → all 0
- `npm run lint` → 0
- `npm run format:check` → 0
- `npm run typecheck` → 0
- `npm test` → 0 (18 files, **330 tests** passed; was 324)
- Red-commit replay via `git archive` to the scratchpad → denied by permission system (not run)
- Not run, by instruction: `npm run build`. Also not run: browser checks, coverage, `npm audit` (no dependency changes in range).

### Decision: **APPROVE WITH NITS**

Findings 2, 3, 4, 5 and 7 are fixed as claimed, and the decline of 10 is justified. The only thing blocking an AC2 "Pass" is the missing evidence file (old 1 / N1), because the author's own pre-fix measurement missed 100 ms. Merge once `docs/evidence/17-results-page.md` is committed with a post-fix p95 ≤ 100 ms and the PR body flags finding 6 for #14.

Relevant files:

- <project>/DealPilot-17-results-page/src/app/results/ResultsView.tsx
- <project>/DealPilot-17-results-page/src/app/results/PrioritiesPanel.tsx
- <project>/DealPilot-17-results-page/src/app/results/OverBudgetList.tsx
- <project>/DealPilot-17-results-page/src/app/results/results-params.ts
- <project>/DealPilot-17-results-page/src/lib/ranking/presets.ts
- <project>/DealPilot-17-results-page/src/lib/ranking/rank.perf.test.ts
- <project>/DealPilot-17-results-page/docs/plans/17-results-page.md
