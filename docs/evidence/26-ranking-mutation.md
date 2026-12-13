# Evidence: Issue #26 — Stryker mutation testing for `src/lib/ranking`

Collected on 2026-12-13 during the Claude Code session that implemented #26 on `feat/26-ranking-mutation` (cut from `origin/main` @ `847d728`, after #12 merged in PR #32). Every number below comes from a command that was actually run on this branch, on macOS, Node 24.14.0, npm 11.9.0. Status: on the feature branch, **not merged**.

## 1. Setup

| Item         | Value                                                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dependencies | `@stryker-mutator/core` 10.1.1, `@stryker-mutator/vitest-runner` 10.1.1 (exact-pinned devDependencies; approved by the user, see plan "Human decisions")     |
| Command      | `npm run test:mutation` → `stryker run` with `stryker.config.json`                                                                                           |
| Targets      | `src/lib/ranking/**/*.ts` minus `**/*.test.ts`: `badges.ts`, `presets.ts`, `rank.ts`, `score.ts`. No other file is mutated                                   |
| Runner       | Vitest 4.1.12 with the existing `vitest.config.ts`; `coverageAnalysis: perTest`                                                                              |
| Thresholds   | high 90, low 80, **break 90** (the script exits 1 below 90%)                                                                                                 |
| Report       | `reports/mutation/mutation.html` and `mutation.json` (gitignored, with `.stryker-tmp/`; also excluded from ESLint and `tsc`)                                 |
| CI           | Unchanged. Mutation testing is on demand                                                                                                                     |
| Lockfile     | npm 11.9 dropped 48 unrelated `libc` fields on install; they were restored so only the Stryker additions and root `engines` metadata changed in the lockfile |

## 2. Baseline (before new tests, commit `433d945`)

| File       | Score      | Killed  | Survived | Timeout | No coverage | Errors |
| ---------- | ---------- | ------- | -------- | ------- | ----------- | ------ |
| badges.ts  | 93.33%     | 28      | 2        | 0       | 0           | 0      |
| presets.ts | 73.33%     | 11      | 4        | 0       | 0           | 0      |
| rank.ts    | 97.22%     | 35      | 1        | 0       | 0           | 0      |
| score.ts   | 95.24%     | 40      | 2        | 0       | 0           | 0      |
| **All**    | **92.68%** | **114** | **9**    | **0**   | **0**       | **0**  |

123 mutants, 12.58 tests per mutant on average. Stryker reported "Done in 5 seconds"; wall clock 6.06 s (`/usr/bin/time -p`).

## 3. Survivors killed by new tests

Each mutant was also applied by hand to the source (not committed) and the new test run alone with `-t`; it failed every time ("1 failed | 125 skipped"). The source was restored afterwards.

| File:line          | Mutation                                 | Behavior it hid                                                                  | Killing test                                                                                  |
| ------------------ | ---------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `presets.ts:42`    | `w.price === weights.price` → `true`     | Preset pressed when only price differs                                           | `US-4 AC1: activePresetId returns null when exactly one weight differs from a preset`         |
| `presets.ts:42-43` | `price === … && quality === …` → `true`  | Preset pressed when only popularity matches                                      | same                                                                                          |
| `presets.ts:42`    | `&&` → `\|\|`                            | Preset pressed when only price matches                                           | same                                                                                          |
| `presets.ts:43`    | `w.quality === weights.quality` → `true` | Preset pressed when only quality differs                                         | same                                                                                          |
| `badges.ts:13`     | `let topRated = -1` → `+1`               | With no ratings at all, rank #2 got TOP RATED when it was not also cheapest      | `US-3 AC2 R13: gives #2 no badge when every rating is missing and #1 is also the cheapest`    |
| `badges.ts:17`     | `listing.rating !== null &&` → `true &&` | A missing rating listed first beat a real 0★ rating (`null > -Infinity` is true) | `US-3 AC2 R13: a 0★ rating still earns TOP RATED over a higher-ranked listing with no rating` |

## 4. Remaining survivors (all equivalent)

Each was applied by hand and the whole ranking suite still passed (126/126), confirming no test can observe it.

| File:line     | Mutation                                                                | Classification | Rationale                                                                                                                                               |
| ------------- | ----------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rank.ts:44`  | `budget !== undefined && e.price > budget` → `true && e.price > budget` | Equivalent     | `number > undefined` is always `false` in JavaScript, so "no budget" still means nothing is over budget. The guard stays for readability and TypeScript |
| `score.ts:58` | `listing.rating === null ? 0 : …` → `false ? 0 : …`                     | Equivalent     | `qualityScore(null)` = `norm(null, 4, 5)` = clamp(−4) = 0, the same 0 the guard returns. `limitedData` is computed separately and is still killed       |
| `score.ts:60` | `listing.reviewCount === null ? 0 : …` → `false ? 0 : …`                | Equivalent     | `popularityScore(null)` = `norm(log10(null) = −Infinity, 3, 4)` = 0, the same 0 the guard returns                                                       |

No survivors are classed as untested behavior, and there were no timeouts.

## 5. Final run (commit with all new tests, `break: 90`)

| File       | Score      | Killed  | Survived | Timeout | No coverage | Errors |
| ---------- | ---------- | ------- | -------- | ------- | ----------- | ------ |
| badges.ts  | 100.00%    | 30      | 0        | 0       | 0           | 0      |
| presets.ts | 100.00%    | 15      | 0        | 0       | 0           | 0      |
| rank.ts    | 97.22%     | 35      | 1        | 0       | 0           | 0      |
| score.ts   | 95.24%     | 40      | 2        | 0       | 0           | 0      |
| **All**    | **97.56%** | **120** | **3**    | **0**   | **0**       | **0**  |

"Final mutation score of 97.56 is greater than or equal to break threshold 90"; exit 0. Stryker "Done in 4 seconds"; wall clock 5.51 s. Excluding the 3 equivalent mutants, every mutant is killed.

Break check: with `break` temporarily set to 99 (not committed), the run ended "Final mutation score 97.56 under breaking threshold 99, setting exit code to 1", exit 1.

## 6. Quality gates (final tree)

| Command                        | Result                                                                                                                                                                                                            |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                 | exit 0                                                                                                                                                                                                            |
| `npm run format:check`         | exit 0, "All matched files use Prettier code style!"                                                                                                                                                              |
| `npm run typecheck`            | exit 0                                                                                                                                                                                                            |
| `npm test`                     | exit 0; 16 files, 287 tests (284 before + 3 new)                                                                                                                                                                  |
| `npm run test:coverage`        | exit 0; all files 94.93% statements (206/217), 95.02% branches (172/181), 97.91% functions (47/48), 96.33% lines (184/191); `src/lib/ranking` 100% on all four (49/49, 39/39, 18/18, 41/41). Thresholds unchanged |
| `npm audit --audit-level=high` | exit 0; 5 **moderate**, 0 high/critical. All are new transitive dependencies of `@stryker-mutator/core` (`minimatch` under it, no fix available; `qs` via `typed-rest-client`). `main` before this branch: 0      |
| `npm run test:mutation`        | exit 0; 97.56% (see §5)                                                                                                                                                                                           |

The moderate advisories are in a dev-only tool that runs locally on demand and never in the deployed app. They do not trip the CI gate (`--audit-level=high`) and nothing was suppressed.
