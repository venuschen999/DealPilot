---
name: tdd-issue
description: Implement one DealPilot GitHub issue end to end with the project's workflow - branch, saved plan, strict red/green/refactor TDD commits, and the lint/typecheck/test gate. Use when the user says "/tdd-issue <number>" or asks to implement, build or work on a numbered issue.
argument-hint: <issue-number>
disable-model-invocation: true
---

# /tdd-issue — implement an issue with strict TDD

Issue: **#$ARGUMENTS**

## 1. Explore

1. `gh issue view $ARGUMENTS` — read the summary, acceptance criteria, dependencies and notes.
2. Stop and tell the user if a "Blocked by" issue is still open, or if the issue is assigned to someone other than the current git user (ask whether to proceed).
3. Read the matching user story (US-n) acceptance criteria in `docs/PRD.md` and any section of `docs/architecture.md` the issue touches. For UI work, also read `docs/design/DESIGN.md` and the matching screenshot.
4. Read the existing code and tests in the folders the issue touches. Run `npm test` once to record a baseline.

## 2. Plan

1. Create the branch from an up-to-date `main`: `feat/<issue#>-<short-name>` (or `fix/` / `chore/` to match the issue title prefix).
2. Write `docs/plans/<issue#>-<short-name>.md` with: Context, Explore findings, Decisions, one TDD cycle per acceptance criterion, and the done checklist.
3. Commit it alone: `docs(plans): add plan for <issue title>`.
4. Show the plan to the user and wait for approval before writing tests.

## 3. Implement — one cycle per acceptance criterion

For each criterion, in order:

1. **Red:** write the failing test(s) next to the code. Test names cite the criterion, e.g. `it('US-4 AC1: …')`. Run the test and confirm it fails for the right reason. Commit: `test(<scope>): <what> [red]`.
2. **Green:** write the minimum code to pass. Run the test file, then `npm test`. Commit: `feat(<scope>): <what> [green]`.
3. **Refactor:** look for a real behavior-preserving improvement. If there is one, make it, rerun tests, and commit `refactor(<scope>): <what> [refactor]`. If not, say so; do not make an empty commit.

## Constraints

- Never write a test and its implementation in the same step or commit.
- Never commit failing tests except a deliberate `[red]` commit.
- Ask before adding any dependency (e.g. fast-check) or editing a file in the "ask" list of `.claude/settings.json`.
- Follow every rule in `CLAUDE.md` (no `any`, Zod at boundaries, ranking stays pure, no live API calls in tests).
- Do not push, open a PR or merge unless the user asks.

## 4. Done

1. Run `npm run lint && npm run typecheck && npm test` (and `npm run test:coverage` when the issue states a coverage target). All must pass.
2. Tick off the plan's done checklist.
3. Report to the user: the commits made (`git log --oneline main..HEAD`), each acceptance criterion with the test that covers it, and anything left open.
