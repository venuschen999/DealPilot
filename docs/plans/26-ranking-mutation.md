# Plan: #26 Stryker mutation testing for `src/lib/ranking`

Branch `feat/26-ranking-mutation`, from `origin/main` @ `847d728` (#12 merged in PR #32). This plan is committed before any config, test or code.

## Context

Issue #26 acceptance criteria:

- AC1: `npm run test:mutation` runs Stryker on `src/lib/ranking`.
- AC2: surviving mutants are killed with new tests or documented.

CLAUDE.md already lists `npm run test:mutation` ("Stryker on `src/lib/ranking`") under commands added with the feature that needs them.

## Explore findings

- **Issue status:** #26 is open, assigned to CollinsCao, blocked by #12. #12 merged on 2026-12-13 (PR #32). No branch, PR or code for #26 existed (`git ls-remote`, `gh pr list --search mutation|Stryker`).
- **Ranking production code** (4 files, no I/O): `score.ts` (norm, factor scores, `dealScore`, `factorScores`), `rank.ts` (budget split, `compareRank`, ranks), `badges.ts` (`badgesFor`), `presets.ts` (`WEIGHT_PRESETS`, `activePresetId`).
- **Ranking tests:** `score.test.ts`, `rank.test.ts`, `presets.test.ts`, `properties.test.ts` (fast-check, no fixed seed). Badges are tested through `rankListings` in `rank.test.ts`.
- **Baseline** at `847d728`: `npx vitest run` → 16 files, 284 tests pass.
- **Compatibility:** Node 24.14.0, npm 11.9.0, Vitest 4.1.12. `@stryker-mutator/core` 10.1.1 and `@stryker-mutator/vitest-runner` 10.1.1 are the latest; engines `node >=22`, runner peer `vitest >=2.0.0`, core peer pinned to 10.1.1. Compatible.
- **Tooling interactions:** ESLint's flat config and `tsconfig.json` (`**/*.ts`) do not ignore Stryker's sandbox (`.stryker-tmp/`) or HTML report (`reports/`); Prettier 3 already skips `.gitignore`d paths.

## Human decisions

| Date       | Decision                                                                                                                                                                                                                     |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-13 | The user approved adding `@stryker-mutator/core@10.1.1` and `@stryker-mutator/vitest-runner@10.1.1` as exact-pinned devDependencies (asked per CLAUDE.md "Ask before adding a new dependency"). TypeScript checker not added |

## Decisions

| Topic               | Decision                                                                                                                                                                                                                                                                         |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Config              | `stryker.config.json` (checked by `format:check`), with `$schema`                                                                                                                                                                                                                |
| Mutation targets    | `src/lib/ranking/**/*.ts` minus `**/*.test.ts`. Nothing outside `src/lib/ranking` is mutated                                                                                                                                                                                     |
| Runner              | `testRunner: "vitest"` with the existing `vitest.config.ts`; `coverageAnalysis: "perTest"` (runner default) so each mutant runs only the tests that cover it                                                                                                                     |
| Reporters           | `clear-text`, `progress`, `html` → `reports/mutation/mutation.html`                                                                                                                                                                                                              |
| Ignored output      | `.stryker-tmp/` and `reports/` added to `.gitignore`, ESLint `globalIgnores` and `tsconfig.json` `exclude`; `.next` and `coverage` kept out of the sandbox via `ignorePatterns`                                                                                                  |
| Thresholds          | `high: 90`, `low: 80`. `break` is set after the final run to a value below the final score, so a later regression fails `npm run test:mutation` locally. Recorded in evidence                                                                                                    |
| CI                  | Not changed. Issue #26 does not require CI; mutation testing stays on demand (`npm run test:mutation`)                                                                                                                                                                           |
| Existing gates      | Unit tests, fast-check properties and both coverage thresholds in `vitest.config.ts` stay unchanged                                                                                                                                                                              |
| Flaky properties    | The fast-check properties use random seeds, so a mutant killed only by a property may vary between runs. Survivor analysis prefers deterministic example tests for each killed mutant                                                                                            |
| Tests for survivors | New tests describe existing behavior, so they pass first time (same convention as #12 properties). Each is verified to kill its mutant by re-running Stryker; commits are `test(ranking): …` with no `[red]` tag. A survivor that reveals a real bug is a true red: stop and ask |
| Survivor triage     | Each remaining survivor is listed with file, line, mutation and one of: **equivalent** (no observable behavior change), **untested behavior** (accepted, with reason), **timeout**                                                                                               |

## Steps

1. Commit this plan: `docs(plans): plan Stryker mutation testing for ranking (#26)`.
2. `npm install -D -E @stryker-mutator/core@10.1.1 @stryker-mutator/vitest-runner@10.1.1`; `npm audit --audit-level=high`. Commit `chore(deps): add Stryker with the Vitest runner (#26)`.
3. Add `stryker.config.json`, `test:mutation` script, ignore entries. Commit `test(ranking): add npm run test:mutation scoped to src/lib/ranking`.
4. Run `npm run test:mutation` (background); record the baseline score and survivors.
5. For each meaningful survivor, add a behavior-focused test whose name cites the PRD AC/invariant; re-run Stryker to confirm it is killed. Commit per group.
6. Set `thresholds.break`; document remaining survivors.
7. Gates: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run test:coverage`, `npm audit --audit-level=high`, `npm run test:mutation`.
8. Evidence `docs/evidence/26-ranking-mutation.md`; rubric row "Mutation testing (Stryker)" → on the feature branch, not merged. Update CLAUDE.md command list (move `test:mutation` out of "not in package.json yet").
9. Push, open PR to `main` with `Closes #26`.

## Done checklist

- [x] Plan committed before implementation
- [x] Dependencies approved and recorded
- [x] `npm run test:mutation` runs Stryker on `src/lib/ranking` only (AC1)
- [x] Survivors killed or documented (AC2)
- [x] All gates pass
- [x] Evidence and rubric row updated
- [ ] PR open against `main`

## Outcome

Baseline 92.68% (114 killed, 9 survived). Three new tests kill 6 survivors; the 3 left are equivalent. Final 97.56% (120/123), `break: 90`. Details in `docs/evidence/26-ranking-mutation.md`.
