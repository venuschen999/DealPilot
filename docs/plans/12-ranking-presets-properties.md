# Plan: #12 weight presets and property-based ranking invariants

Branch `feat/12-ranking-presets-properties`, from `main` @ `1e6ea72` (#9 ranking merged in PR #5). This plan is committed before any test or code.

## Context

US-4 AC1 says sliders **and presets** re-rank instantly. Plan #3 left presets out of scope and added no fast-check. Issue #12 adds:

- the PRD presets;
- fast-check property tests for the ranking invariants listed in the PRD and DESIGN §6;
- a check that `src/lib/ranking` coverage stays ≥ 90 %.

## Explore findings

- **Issue status:** #12 was assigned to CollinsCao, but it had no branch, no PR and no code, and its project status was Sprint Todo. It was reassigned to venuschen999 at the user's request. Its blocker, #9, is closed.
- **Existing code:** `src/lib/ranking/score.ts` already exports `DEFAULT_WEIGHTS` (30/45/25), and test R6 covers it. There is no preset code anywhere in `src/`.
- **What the specs say:**
  - DESIGN §4.2: the sidebar has four preset buttons: Balanced, Lowest price, Best quality, Most popular. Default is not a button.
  - DESIGN §6: "A preset button shows as pressed when the current weights equal it exactly."
  - DESIGN §6 lists these property-test ideas: deal score always 0–100; dominance; no over-budget listing ranked; scaling all weights leaves the ranking unchanged.
- **Dependencies:** `fast-check` is not installed. The user approved adding it as a dev dependency.
- **Baseline** at `1e6ea72`:
  - 12 test files and 242 tests pass.
  - `src/lib/ranking` coverage is 100 % for statements, branches, functions and lines.

## Decisions

| Topic                                     | Decision                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where presets live                        | New `src/lib/ranking/presets.ts`, pure, no I/O                                                                                                                                                                                                                                                                                                                                                                                   |
| Preset shape                              | `WEIGHT_PRESETS`: an ordered, read-only array of `{ id, label, weights }` in DESIGN button order. Ids: `balanced`, `lowest-price`, `best-quality`, `most-popular`                                                                                                                                                                                                                                                                |
| Default                                   | Stays `DEFAULT_WEIGHTS` in `score.ts` (already tested by R6). It is not a button, so it is not in `WEIGHT_PRESETS`. A new test checks that it matches the PRD and differs from every preset                                                                                                                                                                                                                                      |
| Pressed state                             | `activePresetId(weights)` returns the id of the preset whose weights match exactly, else `null` (DESIGN §6). The UI will use it for `aria-pressed`                                                                                                                                                                                                                                                                               |
| Weight domain in property tests           | Integers 0–100, the slider range. All-zero weights are included, since DESIGN §6 covers them                                                                                                                                                                                                                                                                                                                                     |
| Property tests on code that already works | These describe existing behavior, so they may pass the first time. A passing property test is not a red. For each one, I break the code on purpose (locally, never committed) to confirm the test catches it, then commit it as `test(ranking): … ` with no `[red]` tag. A property that **fails** on the current code is a real red: I stop, show you the counterexample, and agree on the fix before changing scoring behavior |
| Dominance                                 | Defined on raw listing data: A dominates B when A's price is ≤ B's, A's rating is ≥ B's and A's review count is ≥ B's, with null counting as the lowest. Then A's deal score is ≥ B's under any weights, and A ranks below B only if both have the same deal score, price and review count (a complete tie keeps input order)                                                                                                    |
| Determinism                               | Repeated calls on the same input give deep-equal results and leave the input unchanged                                                                                                                                                                                                                                                                                                                                           |
| fast-check runs                           | Default 100 runs per property. No fixed seed, so each CI run explores new cases; a failure prints its seed so it can be replayed                                                                                                                                                                                                                                                                                                 |

## TDD cycles

### AC1: presets

1. **Red:** `presets.test.ts`:
   - `US-4 AC1: offers Balanced 35/35/30, Lowest price 70/20/10, Best quality 15/65/20, Most popular 15/25/60, in that order`
   - `US-4 AC1: default weights are 30/45/25 and match no preset`
   - `US-4 AC1: activePresetId returns the preset whose weights match exactly`
   - `US-4 AC1: activePresetId returns null for weights that match no preset (including the defaults)`
   - `US-4 AC1: every preset re-ranks the recorded fixture without a new call` (`rankListings` with each preset's weights; pure, no fetch)

   Commit: `test(ranking): weight presets [red]`.

2. **Green:** `presets.ts` with `WEIGHT_PRESETS`, the `PresetId` type and `activePresetId`. Commit: `feat(ranking): weight presets [green]`.
3. **Refactor:** review; commit only if there is a real improvement.

### Dependency

`npm install -D fast-check`, then `npm audit --audit-level=high`. Commit: `chore(deps): add fast-check for ranking property tests`.

### AC2: property tests (`src/lib/ranking/properties.test.ts`)

The generators build valid `Listing`s: price ≥ 0 in cents, rating null or 0–5, review count null or 0–1,000,000, and weights as integers 0–100. Each property is one cycle, using the rule in Decisions:

1. `US-3 AC1: every deal score is an integer from 0 to 100`, for both `dealScore` and `rankListings`.
2. `US-3 AC1: scaling all weights by the same positive factor leaves scores and order unchanged`. The factor is an integer from 1 to 10.
3. `US-3 AC1: a listing that dominates another never ranks below it, except in a complete tie`.
4. `US-3 AC1: ranking is deterministic and leaves its input unchanged`.
5. `US-4 AC2: no over-budget listing is ranked; ranked and over-budget lists split the input exactly`.

### AC3: coverage

Run `npm run test:coverage` and check that `src/lib/ranking` is still ≥ 90 % on every metric.

## Out of scope

- The preset buttons and sliders UI (Results page issue).
- Saving weights for signed-in users (US-4 AC3).
- Stryker mutation testing (`npm run test:mutation`).

## Findings during implementation

- **Real bug found by the scale-invariance property.** `dealScore` could round an exact .5 down because of floating-point error. Weights 78/2/0 gave 59, but 546/14/0 (the same percentages) gave 58.49999999999999 → 58. The 100-run test missed it; a local 20,000-run probe found it. With the user's approval: a `[red]` unit test with this exact example in `score.test.ts`, then a `[green]` fix that rounds the raw score to 9 decimals before `Math.round`.
- **Weak generator caught by a mutation check.** Removing the all-zero-weights guard first went undetected, because a uniform 0–100 draw almost never makes all three weights 0. Each weight is now 0 about half the time (`zeroOr`).
- **Test bug, not code bug.** The first dominance run failed because generated listings kept old ids, so two listings shared an id. Fixed by generating raw inputs (`inputsListArb`).
- **`npm audit` was already failing on `main`.** One critical (`cross-spawn`, via eslint) and one low (`minimatch`). Auditing `main`'s lockfile shows the same two; fast-check adds none. Left for a separate `chore(deps)` fix, so this branch doesn't rewrite unrelated parts of the lockfile.
- **Mutation checks** were run locally and never committed. Each commit message names the mutations its property catches.

## Done checklist

- [x] Plan committed
- [x] AC1 presets: red → green → refactor
- [x] fast-check added and adds no vulnerabilities. `npm audit` still reports the high/critical issue already on `main` (see Findings)
- [x] AC2: five property tests, each checked against a deliberately broken implementation, plus a red → green fix for the rounding bug they found
- [x] AC3: `src/lib/ranking` coverage 100 % on every metric
- [x] `npm run lint && npm run typecheck && npm test` pass (14 files, 253 tests)
