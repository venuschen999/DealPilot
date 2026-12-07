---
name: tdd-issue
description: Implement one DealPilot GitHub issue end to end with the project's workflow - branch, saved plan, strict red/green/refactor TDD commits, and the lint/typecheck/test gate. Use when the user says "/tdd-issue <number>" or asks to implement, build or work on a numbered issue.
argument-hint: <issue-number>
disable-model-invocation: true
---

# /tdd-issue — implement an issue with strict TDD (v2)

Issue: **#$ARGUMENTS**

## 1. Explore

1. `gh issue view $ARGUMENTS`: read the summary, acceptance criteria, dependencies and notes.
2. **Blockers:** if a "Blocked by" issue is still open, stop and tell the user.
3. **Assignee:** if the issue is assigned to someone other than the current user (`gh api user -q .login`), first find out whether anyone has started. Check for:
   - branches whose name contains the issue number (`git fetch`, then `git branch -a`);
   - PRs that mention the issue;
   - code for the feature in `src/`;
   - the project status;
   - the issue timeline (`gh api repos/{owner}/{repo}/issues/$ARGUMENTS/timeline`).

   Report what you found. Then offer to reassign it to the user (`gh issue edit $ARGUMENTS --remove-assignee <them> --add-assignee @me`) and note any "Owner" line in the issue body that would then be stale. Don't reassign without a yes, and don't start work if someone has.

4. **Dependencies:** list every package the issue needs that isn't in `package.json`, and ask about them now, not halfway through.
5. Read the matching user story (US-n) acceptance criteria in `docs/PRD.md` and any section of `docs/architecture.md` the issue touches. For UI work, also read `docs/design/DESIGN.md` and the matching screenshot.
6. Read the existing code and tests in the folders the issue touches. Run `npm test` once to record a baseline. If the issue has a coverage target, record coverage for that folder too.

## 2. Plan

1. Create the branch from an up-to-date `main`: `feat/<issue#>-<short-name>` (or `fix/` / `chore/` to match the issue title prefix).
2. Write `docs/plans/<issue#>-<short-name>.md` with: Context, Explore findings, Decisions, one TDD cycle per acceptance criterion, and the done checklist. Under Decisions, say what you will do **if a test finds a bug in existing code**.
3. Commit it alone: `docs(plans): add plan for <issue title>`.
4. Show the plan to the user and wait for approval before writing tests.

## 3. Implement — one cycle per acceptance criterion

For each criterion, in order:

1. **Red:** write the failing test(s) next to the code. Test names cite the criterion, e.g. `it('US-4 AC1: …')`. Run the test and confirm it fails for the right reason. Commit: `test(<scope>): <what> [red]`.
2. **Green:** write the minimum code to pass. Run the test file, then `npm test`. Commit: `feat(<scope>): <what> [green]`, or `fix(<scope>): … [green]` when the red exposed a bug.
3. **Refactor:** look for a real behavior-preserving improvement. If there is one, make it, rerun tests, and commit `refactor(<scope>): <what> [refactor]`. If not, say so; do not make an empty commit.

### Tests of behavior that already exists

Property tests, characterization tests and regression tests for working code usually pass on the first run. A test that passes straight away is **not** a red, so don't tag it `[red]`. Prove it can fail instead:

1. **Mutation check:** break the code under test on purpose in one or two plausible ways, such as flipping a comparison, dropping a guard or skipping rounding. Confirm the test fails, then restore the file with `git checkout -- <file>`. Never commit a mutation.
2. If a mutation **survives**, the test is too weak. Fix the test or its generator (for example, make edge values such as 0 or all-zero inputs frequent) and check again.
3. Commit it as `test(<scope>): <what>`, with no tag. Name the mutations it catches in the commit message.

### Property tests (fast-check)

- Before committing a property, run it once locally with `fc.configureGlobal({ numRuns: 20_000 })` added to the test file, then remove that line. Commit it with the default number of runs.
- Generators must reach the domain's edges: boundaries, zeros, ties and nulls, not only uniform random values.
- If a property fails on existing code, that is a **real red**. Stop and show the user the shrunk counterexample, worked out by hand. Agree on the fix. Commit the counterexample as a plain unit test `[red]`, then the fix `[green]`, then the property.

## Constraints

- Never write a test and its implementation in the same step or commit.
- Never commit failing tests except a deliberate `[red]` commit.
- Ask before adding any dependency or editing a file in the "ask" list of `.claude/settings.json`. After adding a dependency:
  - run `npm audit`;
  - if it reports high or critical issues, audit `main`'s lockfile (`git show main:package-lock.json` into the scratchpad, then `npm audit --package-lock-only`) to tell whether the new package caused them;
  - report any already on `main` as a separate problem, not as part of this issue.
- Experiments and probes live in the session scratchpad, never as temporary files in the repo.
- Run `npx prettier --write` on the files you changed before every commit.
- Follow every rule in `CLAUDE.md` (no `any`, Zod at boundaries, ranking stays pure, no live API calls in tests).
- Do not push, open a PR or merge unless the user asks.

## 4. Done

1. Run `npm run lint && npm run typecheck && npm test` (and `npm run test:coverage` when the issue states a coverage target). All must pass.
2. Add a **Findings during implementation** section to the plan for anything that differed from it, such as bugs found, weak tests, or pre-existing problems. Then tick off the done checklist and commit.
3. Report to the user:
   - the commits made (`git log --oneline main..HEAD`);
   - each acceptance criterion with the test that covers it;
   - any bug found and how it was fixed;
   - anything left open.
