# `/tdd-issue` v1 → v2

v1 is kept as `.claude/skills/tdd-issue/v1.md`. v2 is the live `.claude/skills/tdd-issue/SKILL.md`. Only `SKILL.md` registers the slash command, so keeping v1 in the same folder doesn't add a second command.

Every change below comes from something that happened in run 1 (`/tdd-issue 12`, logged in `skill-run-1.md`). Nothing was added "just in case".

## Changes

| #   | What happened in run 1 (v1)                                                                                                                                                                                                           | Change in v2                                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The issue was assigned to a teammate. v1 said "ask whether to proceed", so Claude asked with no facts. The user rejected the question and asked instead: _"is it currently being worked on or done? if not, please assign it to me."_ | Explore 1.3: check branches, PRs, code, project status and the issue timeline first. Report what you found, then offer to reassign with `gh issue edit`. Flag a stale "Owner" line in the issue body                      |
| 2   | Asking about the dependency worked, but only once fast-check came up in the issue                                                                                                                                                     | Explore 1.4: list every missing package up front and ask about them all at once                                                                                                                                           |
| 3   | The five property tests described code that already worked, so they passed straight away. v1's red → green cycle had no honest red, and Claude made up mutation checks on the spot                                                    | New section **Tests of behavior that already exists**: a passing test isn't a red; prove it with a mutation check, restore with `git checkout`, and commit as an untagged `test(...)` that names the mutations it catches |
| 4   | A mutation check **survived**: removing the all-zero-weights guard went unnoticed, because a uniform 0–100 draw almost never makes three zeros                                                                                        | Same section, step 2: a surviving mutation means the test is weak; fix the generator. The property-test rules require edge values (zeros, ties, nulls, boundaries)                                                        |
| 5   | 100 fast-check runs passed. A one-off 20,000-run probe found a real `dealScore` bug: weights 78/2/0 gave 59, but the same percentages ×7 gave 58                                                                                      | **Property tests**: run 20,000 cases once locally before committing. A failing property is a real red: stop, show the counterexample worked out by hand, agree on the fix, then red unit test → green fix → property      |
| 6   | The bug fix's green commit had to be `fix(...)`, but v1 says green is always `feat(...)`                                                                                                                                              | Step 3.2: `fix(<scope>): … [green]` when the red exposed a bug                                                                                                                                                            |
| 7   | `npm audit` showed a critical issue after installing fast-check. Claude had to work out, unprompted, that it was already on `main` (`cross-spawn` via eslint)                                                                         | Constraint: after adding a dependency, run `npm audit` and compare with `main`'s lockfile; report pre-existing issues separately                                                                                          |
| 8   | A probe file was written into `src/` and its removal was blocked by a Claude Code safety check, so the probe never ran                                                                                                                | Constraint: experiments and probes live in the scratchpad, never as temporary files in the repo                                                                                                                           |
| 9   | Prettier reformatted files before almost every commit, and one `prettier --check` failed                                                                                                                                              | Constraint: run `npx prettier --write` on changed files before every commit                                                                                                                                               |
| 10  | The rounding bug, the weak generator and the audit issue weren't in the plan. Claude added a Findings section to the plan on its own                                                                                                  | Done 4.2: add **Findings during implementation** to the plan before ticking the checklist; the final report names any bug and its fix                                                                                     |
| 11  | The plan only covered what to do if a property found a bug because Claude happened to think of it, and that pre-agreed decision made the stop quick                                                                                   | Plan 2.2: Decisions must say what to do if a test finds a bug in existing code                                                                                                                                            |

## What stayed the same

These worked in run 1, so v2 keeps them unchanged:

- the blocker check;
- a plan committed alone and approved before any test;
- one red/green/refactor cycle per criterion, with no empty refactor commits;
- the done gate (lint, typecheck, tests, coverage);
- the final report that maps each criterion to its tests.

## How run 2 will test v2

Run 2 uses a different issue with v2. It should show:

- the assignee or dependency step reporting facts before asking;
- any test of existing behavior being mutation-checked instead of tagged `[red]`;
- any experiment going to the scratchpad;
- the plan's Findings section being filled in.
