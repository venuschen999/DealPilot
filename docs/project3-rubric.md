# Project 3 rubric tracker

Status of DealPilot against the CS6983 Project 3 rubric. Update it in the PR that changes a status, and link evidence that is in the repository or on GitHub. Status values: **Complete**, **Partial**, **Missing**, **Blocked**.

Last updated: 2026-12-07 UTC, on `feat/11-deployment` (Issue #11, PR #29 targeting `main` after PR #28 merged). Statuses reflect what was verified on that date, not plans.

## Summary

| Category               | Points | Status  | Main gaps                                                                                           |
| ---------------------- | -----: | ------- | --------------------------------------------------------------------------------------------------- |
| Application Quality    |     40 | Partial | Search, results, compare, wishlist and admin UI not built (#13–#24)                                 |
| Claude Code Mastery    |     55 | Partial | C.L.E.A.R. definition not in repo; AI PR review needs `ANTHROPIC_API_KEY`                           |
| Testing and TDD        |     30 | Partial | Property-based (#12), mutation (#26), E2E (#25), DB integration tests                               |
| CI/CD and Production   |     35 | Partial | Stage 4 (#25); stages 7–8 need a Vercel project + Neon (owner); AI review needs `ANTHROPIC_API_KEY` |
| Pair Process           |     25 | Partial | No GitHub PR reviews recorded on #1–#5; PRs merged by their authors                                 |
| Documentation and Demo |     15 | Partial | Demo not recorded                                                                                   |

## 1. Application Quality (40)

| Requirement                                            | Status   | Evidence                               | Issue   |
| ------------------------------------------------------ | -------- | -------------------------------------- | ------- |
| Sign in / sign up, roles, protected routes             | Complete | PR #4, `src/lib/auth/`, `src/proxy.ts` | #8      |
| Listing schema, source adapter                         | Complete | PR #2, `src/lib/sources/`              | #7      |
| Ranking engine (score, budget, badges)                 | Complete | PR #5, `src/lib/ranking/`              | #9      |
| Presets, search, results, compare, wishlist, admin, AI | Missing  | —                                      | #12–#24 |
| Security headers, account deletion                     | Missing  | —                                      | #27     |

## 2. Claude Code Mastery (55)

| Requirement                      | Status   | Evidence                                                                                                                                                                                                                                                                                        | Issue    |
| -------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| CLAUDE.md with iteration history | Complete | `CLAUDE.md` maintainer notes v1–v3; `docs/claude-code-setup.md` iterations 1–3                                                                                                                                                                                                                  | #6, #10  |
| Permissions (allow/ask/deny)     | Complete | `.claude/settings.json`                                                                                                                                                                                                                                                                         | #6       |
| Plans before implementation      | Complete | `docs/plans/` (2, 3, 8, 10, 11)                                                                                                                                                                                                                                                                 | all      |
| Custom reviewer agent            | Complete | `.claude/agents/ci-reviewer.md`; review output in `docs/evidence/10-ci.md`                                                                                                                                                                                                                      | #10      |
| Writer/reviewer pattern          | Complete | `docs/evidence/10-ci.md`, `docs/evidence/11-deployment.md` (independent review, fixes, follow-up review)                                                                                                                                                                                        | #10, #11 |
| C.L.E.A.R. review                | Blocked  | Course definition not available in the repository; requested from the team before claiming it                                                                                                                                                                                                   | —        |
| Custom skills (with v1 → v2)     | Complete | `.claude/skills/deploy/SKILL.md`: v1 `fc82689` → v2 `92ecbe2` (first run found 7 defects) → v3 `b00e847` (first native `/deploy check` in a session opened in the repo: `Launching skill: deploy`, READY WITH WARNINGS, 2 defects fixed). `docs/evidence/11-deployment.md` §6, §13              | #11      |
| Hooks                            | Complete | Claude Code PreToolUse hook `guard-hosted-db` (`.claude/settings.json`): observed live blocking `migrate deploy` to a non-local host and allowing localhost (`docs/evidence/11-deployment.md` §13); hardened after 2 reviews. The Git pre-commit Gitleaks hook is a git hook and is not counted | #10, #11 |
| AI PR review in CI               | Blocked  | `.github/workflows/claude-review.yml`; needs `ANTHROPIC_API_KEY` secret from the repo owner                                                                                                                                                                                                     | #10      |
| Memory                           | Partial  | Per-user Claude Code project memory used in #10 and #11 (not committed: machine-specific); durable rules in CLAUDE.md v4 (Deployment section)                                                                                                                                                   | #10, #11 |
| Worktrees                        | Partial  | #11 built in a real `git worktree` (`../DealPilot-11-deployment`) beside the #10 checkout; commands in `docs/evidence/11-deployment.md`. No overlapping parallel development recorded                                                                                                           | #11      |

## 3. Testing and TDD (30)

| Requirement                       | Status   | Evidence                                                                                                                                                         | Issue |
| --------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Red → green → refactor commits    | Complete | PR #5: 12 `[red]` commits on `main`, each followed by `[green]`                                                                                                  | #9    |
| Unit tests                        | Complete | 13 files, 261 tests (Vitest)                                                                                                                                     | —     |
| Coverage ≥ 70% overall, enforced  | Complete | `vitest.config.ts`; CI `test` job; 94.87% statements on 2026-12-06                                                                                               | #10   |
| Coverage ≥ 90% ranking, enforced  | Complete | `vitest.config.ts` glob threshold; 100% on 2026-12-06; failure demo in `docs/evidence/10-ci.md`                                                                  | #10   |
| Integration tests with a database | Partial  | Postgres service and migrations ready in CI; no DB tests exist yet                                                                                               | #13+  |
| Property-based tests (fast-check) | Missing  | —                                                                                                                                                                | #12   |
| Mutation testing (Stryker)        | Partial  | On feature branch `feat/26-ranking-mutation`, not merged: `npm run test:mutation`, 97.56% (120/123) on `src/lib/ranking`; `docs/evidence/26-ranking-mutation.md` | #26   |
| E2E (Playwright) + axe            | Missing  | —                                                                                                                                                                | #25   |

## 4. CI/CD and Production (35)

| #   | Stage                      | Status   | Evidence                                                                                                                                                             | Issue |
| --- | -------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| 1   | ESLint and Prettier        | Complete | `ci.yml` job `quality` (`npm run lint`, `npm run format:check`)                                                                                                      | #10   |
| 2   | Type checking              | Complete | `ci.yml` job `quality` (`npm run typecheck`)                                                                                                                         | #10   |
| 3   | Unit and integration tests | Complete | `ci.yml` job `test` (Postgres service, `prisma migrate deploy`, coverage gates)                                                                                      | #10   |
| 4   | Playwright E2E tests       | Missing  | —                                                                                                                                                                    | #25   |
| 5   | Security scanning          | Complete | `ci.yml` jobs `audit` (`npm audit --audit-level=high`) and `secrets` (Gitleaks)                                                                                      | #10   |
| 6   | AI PR review               | Blocked  | `claude-review.yml` runs on PR #29 but skips with "ANTHROPIC_API_KEY is not available" (run 47754780658); needs the secret                                           | #10   |
| 7   | Vercel preview deployment  | Blocked  | Config in `vercel.json` + `scripts/vercel-build.mjs` (preview isolation tested locally); needs the repo owner to create the Vercel project and Neon `preview` branch | #11   |
| 8   | Production deploy on merge | Blocked  | Production path (`migrate deploy` then build, `main` only) verified against a local database; no production deployment exists yet                                    | #11   |
| —   | Hosted PostgreSQL          | Blocked  | Neon setup documented in README; not provisioned (needs Vercel/Neon account of the owner)                                                                            | #11   |

"Complete" for stages 1–3 and 5 means the workflow is committed and passed on GitHub Actions (PR #28: `docs/evidence/10-ci.md`; PR #29 run 47754780582: `docs/evidence/11-deployment.md` §12). Branch protection (required checks) needs a repository admin.

## 5. Pair Process (25)

| Requirement                            | Status   | Evidence                                                                   |
| -------------------------------------- | -------- | -------------------------------------------------------------------------- |
| Issues with owners and sprints         | Complete | Issues #6–#27 list owner and sprint                                        |
| Branch per issue, Conventional Commits | Complete | `git log`; branches `feat/<issue#>-…`                                      |
| Both members commit                    | Complete | `main`: 39 commits venuschen999, 15 Collins Cao (2026-12-06)               |
| Cross-review of PRs on GitHub          | Missing  | PRs #1–#5 have no recorded GitHub reviews and were merged by their authors |

## 6. Documentation and Demo (15)

| Requirement               | Status   | Evidence                                              |
| ------------------------- | -------- | ----------------------------------------------------- |
| README with setup and CI  | Complete | `README.md`                                           |
| PRD, architecture, design | Complete | `docs/PRD.md`, `docs/architecture.md`, `docs/design/` |
| Demo video / walkthrough  | Missing  | —                                                     |
