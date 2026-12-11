# Evidence: Issue #11 — Vercel preview and production deploys with hosted Postgres

Collected on 2026-12-06 (US Pacific; commit times are UTC 2026-12-07) during the Claude Code session that implemented #11. Everything below was produced by commands that were actually run. Machine paths are shortened to `<scratchpad>`. All database URLs in tests and logs are placeholders or throwaway `localhost` containers; no real credentials exist for this project yet.

**Status in one line:** the deployment configuration, migration script and safety rules are implemented and verified locally; **no Vercel project or hosted database exists yet**, so no preview or production deployment has been made or verified.

## 1. Starting point

| Item                  | Finding                                                                                                                                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR #28 (`feat/10-ci`) | Open, not merged; head `a28dd56`; all CI jobs green (`gh pr view 28`)                                                                                                              |
| Competing #11 work    | None: no other branch or PR for #11 (`gh pr list --state all`, `git branch -a`)                                                                                                    |
| Vercel                | No `vercel.json`, no `.vercel/`; `gh api repos/venuschen999/DealPilot/deployments` and `/environments` empty; no Vercel checks on `main`; Vercel CLI not installed                 |
| Hosted PostgreSQL     | None; no Neon CLI; only `docker-compose.yml` for local dev                                                                                                                         |
| Permissions           | CollinsCao: push, not admin (`gh api repos/venuschen999/DealPilot --jq .permissions`)                                                                                              |
| Versions              | Node 24.14.0, npm 11.9.0, Prisma 6.19.3 (`npx prisma -v`), Next 16.4.6, next-auth 5 beta                                                                                           |
| Auth.js               | `@auth/core/lib/utils/env.js:40-42` sets `trustHost` when `VERCEL` is set; `next-auth/lib/env.js:6` rewrites request URLs from `AUTH_URL`, so `AUTH_URL` must not be set on Vercel |

Docs consulted (2026-12-06): Vercel project configuration, system environment variables, Git integration, environments, Deployment Checks, Deployment Protection, Hobby plan, Node.js versions, Neon Marketplace integration; Prisma deploy-to-Vercel, Neon, migrate deploy / patching / down migrations, connection management. Notable: Vercel's default Node is now 26.x (so `engines` pins 24.x); Prisma's Vercel guide warns that a `migrate deploy` build step migrates whatever `DATABASE_URL` Preview has; Deployment Checks availability on Hobby is not stated in the docs.

## 2. Worktree

```
$ git fetch origin && git rev-parse origin/feat/10-ci
a28dd566f3cd9a6e2dcb21e6de56d857199766f1
$ git worktree add -b feat/11-deployment "../DealPilot-11-deployment" origin/feat/10-ci
Preparing worktree (new branch 'feat/11-deployment')
HEAD is now at a28dd56 docs(evidence): record GitHub Actions results for PR #28
$ git worktree list
.../project3/DealPilot                a28dd56 [feat/10-ci]
.../project3/DealPilot-11-deployment  a28dd56 [feat/11-deployment]
```

The `feat/10-ci` checkout was left untouched. The two worktrees were not used for overlapping parallel development; this records isolation of one issue's work, not parallel feature work. The Gitleaks pre-commit hook ran on every commit from the worktree (`no leaks found`), confirming the #10 worktree fix.

Baseline in the worktree after `npm ci`: lint 0, format:check 0, typecheck 0, 12 files / 242 tests, coverage 94.87 / 95.12 / 97.43 / 95.62, `npm audit` 0 vulnerabilities.

## 3. TDD for the build planner

- `[red]` `2d47c59`: `src/lib/deploy/build-plan.test.ts` committed alone; `npx vitest run src/lib/deploy` → `Test Files 1 failed`, module missing.
- First implementation run: `Tests 3 failed | 16 passed (19)`. Two real design flaws surfaced: the "runtime and direct URL differ" check ran before the production-host check, and a non-URL value (e.g. a mis-pasted secret) was accepted as a bare host name and echoed in the error. Fixed by checking the production host first and requiring a `postgres(ql)://` scheme for connection strings.
- `[green]` `f37537d`: 19 / 19 pass. Renamed to `.mts` so Node 24 loads it from `scripts/vercel-build.mjs` without the `MODULE_TYPELESS_PACKAGE_JSON` warning that the first run printed.

## 4. Build script against isolated databases

Two throwaway `postgres:16` containers (`dp11-prod` on `localhost:55433`, `dp11-prev` on `127.0.0.1:55434`), removed afterwards. Literal local URLs; `DEALPILOT_PRODUCTION_DB_HOST=localhost`.

| #   | Scenario                                        | Exit | Key output                                                                                                                                                                                                       |
| --- | ----------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Preview whose URLs point at the production host | 1    | `Refusing to build: Preview is configured with the production database (localhost)`                                                                                                                              |
| 2   | Production, unreachable database                | 1    | `P1001: Can't reach database server` → `prisma migrate deploy failed (exit 1); not building`                                                                                                                     |
| 3   | Production from `feat/x`                        | 1    | `Production deploys are allowed only from main (got "feat/x")`                                                                                                                                                   |
| 4   | Preview with marker unset                       | 1    | `DEALPILOT_PRODUCTION_DB_HOST is not set for Preview, so isolation ... cannot be checked`                                                                                                                        |
| 5   | Preview on its own database                     | 0    | `target=preview`, `All migrations have been successfully applied.`, `Compiled successfully`; preview tables `Account,Session,User,VerificationToken,_prisma_migrations`; **production container still 0 tables** |
| 6   | Production from `main`                          | 0    | `target=production ref=main`, migration applied, build OK                                                                                                                                                        |
| 7   | Production rerun                                | 0    | `No pending migrations to apply.`                                                                                                                                                                                |
| 8   | Data preserved                                  | 0    | Inserted a `User`, ran `migrate deploy` again: row still present; `migrate status` → `Database schema is up to date!`                                                                                            |

`grep -c "dealpilot:dealpilot"` over all three build logs: 0 (no credentials printed). `prisma validate` → `The schema at prisma/schema.prisma is valid` (needs any `DATABASE_URL`, as before this change).

Local smoke test of the production build (`next start` against `dp11-prod`): `/` 200, `/sign-in` 200, `/wishlist` 307 → `/sign-in?callbackUrl=%2Fwishlist`, `/admin` 307 → `/sign-in?callbackUrl=%2Fadmin`, `/api/auth/providers` 200 (Resend only; Google hidden without credentials), `/api/auth/session` 200 `null` (database reachable), `/api/auth/csrf` 200. No response contained `DATABASE_URL`, `AUTH_SECRET` or the connection string. This is a **local** check, not a Vercel preview.

## 5. Final local verification (HEAD before docs-only commits: `92ecbe2`; re-run after `a08cfd6` below)

| Check                                                      | Result                                                                                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                                             | exit 0                                                                                                                    |
| `npm run format:check`                                     | exit 0, `All matched files use Prettier code style!`                                                                      |
| `npm run typecheck`                                        | exit 0                                                                                                                    |
| `npm test`                                                 | 13 files, 261 tests passed                                                                                                |
| `npm run test:coverage`                                    | exit 0; All files 94.81 / 94.88 / 97.82 / 96.23; `build-plan.mts` 94.64 / 94.33 / 100 / 97.95                             |
| Ranking coverage (`--coverage.include=src/lib/ranking/**`) | 100% (44/44, 34/34, 16/16, 36/36)                                                                                         |
| `npm audit --audit-level=high`                             | `found 0 vulnerabilities`                                                                                                 |
| `AUTH_SECRET=placeholder npm run build`                    | exit 0; routes `/`, `/admin`, `/sign-in`, `/wishlist` partial prerender, `/api/auth/[...nextauth]` dynamic, Proxy present |
| Gitleaks v8.30.1 (Docker), full history                    | `71 commits scanned`, `no leaks found`                                                                                    |

Re-run at `a08cfd6` (final code): lint 0, format:check 0, typecheck 0, 261 tests, coverage unchanged (94.81 / 94.88 / 97.82 / 96.23), audit 0 vulnerabilities, build 0. Thresholds unchanged (70% global, 90% ranking).

## 6. `/deploy` skill: v1 → v2

The skill could not be invoked natively: this Claude Code session was opened in the parent folder `project3/`, so the repository's `.claude/skills/` was not loaded (`Skill deploy` → `Unknown skill: deploy`). A fresh general-purpose subagent was told to read `.claude/skills/deploy/SKILL.md` and follow it exactly for `check`, and to report problems with the skill separately.

- v1 `fc82689`. Run result: **READY WITH WARNINGS**; every gate and both planner refusals behaved as specified; migration applied then `No pending migrations` on a throwaway container.
- Real defects the run reported (quoted from the run, condensed):
  1. No base branch when there is no PR (`gh pr view` exits 1) but step 5 needs `<base>`.
  2. The `process.env.` grep misses `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `DEALPILOT_PRODUCTION_DB_HOST`, read by the planner via `env.X`; it also finds platform variables with no rule for them.
  3. Ranking percentages can't be recorded: the text report hides fully covered files.
  4. "One command per call, no pipes" contradicts "grep the diff".
  5. Env-prefixed commands don't match the skill's `allowed-tools`.
  6. The planner step doesn't name `DEALPILOT_PRODUCTION_DB_HOST` or say `DATABASE_URL_UNPOOLED` is needed.
  7. `pg_isready` over the unix socket can succeed during Postgres's temporary init server.
- v2 `92ecbe2` fixes 1–7 (base = PR base or `origin/main`; Grep for `process.env.X` and `env.X` plus implicit names, platform names excluded; separate ranking-only coverage command, verified to print 100%; pipes replaced by Grep tool; approval prompts for env-prefixed commands documented as intended; literal planner commands; `pg_isready -h 127.0.0.1`). One reported item (skipping steps that write files) came from the run's instructions, not the skill, and was not changed.
- The review later narrowed `Bash(docker run:*)` to `Bash(docker run -d --rm --name deploy-check-db:*)` (`d92aa0b`).
- v2 has not yet been re-run end to end, and a native `/deploy` invocation (session opened in the repo folder) is still to be recorded.

## 7. Claude Code hook `guard-hosted-db`

Need found during this task: it ran `prisma migrate deploy` many times. Permission rules match command text only and can't see whether `DATABASE_URL` points at a hosted database. The hook (`.claude/hooks/guard-hosted-db.mjs`, registered as a `PreToolUse` `Bash` hook in `.claude/settings.json`) blocks Prisma commands that write to a database, and the build script, unless every URL it can find is local.

- First harness (piped JSON, as Claude Code sends it): 8 cases, all as expected.
- **Not observed live**: the session's settings came from the parent folder, so the hook was not active (a test `migrate deploy` to an `.invalid` host was not blocked and failed harmlessly with P1001). The `claude` CLI is not on PATH, so a headless test in the repo wasn't possible.
- The review (below) found 5 bypasses; `dc8b3ae` and `a08cfd6` closed them. The reviewer's re-run: 28 cases, all as expected except one residual bypass, which was then also fixed and re-tested.
- Documented as a best-effort guardrail, not a security boundary.

## 8. Independent review

Reviewer: `.claude/agents/ci-reviewer.md`, run in a fresh general-purpose subagent that adopted the file verbatim (the agent type can't load in this session). It received the branch, the stacked base `origin/feat/10-ci`, the issue's acceptance criteria and the task's deployment requirements, not the writer's conclusions. C.L.E.A.R.: the course definition is not in the repository or available to the session, so this is **not** claimed as a formal C.L.E.A.R. review.

### Review 1 — `feat/11-deployment` @ `92ecbe2` — APPROVE WITH NITS (fix 1 and 2 before merge)

| #   | Severity | Finding                                                                                                                                                                            | Outcome                                                                                               |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | Medium   | Hook bypasses: `db execute --url`, `source env && …`, `prisma --schema … migrate deploy`, `npm exec prisma --`, `prisma@6`; `prisma/.env` and `studio` ignored; docs overstated it | Fixed `dc8b3ae`; docs say "best-effort"                                                               |
| 2   | Medium   | Neon per-preview branches are copy-on-write clones of production: previews would hold production emails and live sessions                                                          | Fixed `d92aa0b`: empty `preview` branch recommended, per-preview branching from `main` warned against |
| 3   | Low      | One shared preview DB accumulates unmerged/edited migrations                                                                                                                       | Fixed `d92aa0b` (recreate guidance) and `a08cfd6` (never "reset from" `main`)                         |
| 4   | Low      | Planner runs from the PR's tree: defense in depth, not the boundary                                                                                                                | Fixed `d92aa0b`: docs say so; fork protection in setup                                                |
| 5   | Low      | "Including a CLI upload" unverified: a CLI deploy from local `main` reports `main`                                                                                                 | Fixed `d92aa0b`: claim softened, test renamed                                                         |
| 6   | Low      | Marker typo only in Preview scope; Neon-only host assumption                                                                                                                       | Documented `d92aa0b`                                                                                  |
| 7   | Nit      | Plan drift (`.ts` vs `.mts`, `.env.example`, marker scope)                                                                                                                         | Fixed `d92aa0b`                                                                                       |
| 8   | Nit      | Skill allowed `docker run:*`                                                                                                                                                       | Narrowed `d92aa0b`                                                                                    |

Verified correct by the reviewer: single deploy mechanism; `migrate deploy` only; direct URL passed only to the migrate child process; failed migration stops before `next build` (also P3005 on a broken `_prisma_migrations`); no secrets printed; Node 24 match; Auth.js `trustHost` / `AUTH_URL` behaviour; schema and migrations unchanged for #13. Reviewer commands: lint 0, format:check 0, typecheck 0, test:coverage 0 (261 tests), audit 0, 9 build-script runs on a throwaway container, 20-case hook harness.

### Review 2 — @ `d92aa0b` — APPROVE WITH NITS

All 8 findings Fixed (3 Partially, see B). New Low findings: (A) flag between `migrate` and `deploy` bypassed the hook; (B) "Reset from parent" could re-copy production data. Both fixed in `a08cfd6` and re-tested (`migrate --schema x deploy` and `db --schema x push` with a hosted URL → exit 2; `migrate status` → 0; localhost → 0). Reviewer commands: lint 0, format:check 0, typecheck 0, `vitest run src/lib/deploy` 19 / 19, 28-case hook harness.

Acceptance criteria per the reviewer: AC1 not verifiable locally (no Vercel project); AC2 verified locally, not on Vercel; AC3 Pass.

## 9. Commits (stacked on `feat/10-ci` @ `a28dd56`)

```
ec4a79d docs(plan): add issue #11 Vercel and hosted Postgres deployment plan
2d47c59 test(deploy): Vercel build planner isolates preview and production databases [red]
f37537d feat(deploy): plan Vercel builds so previews never migrate production [green]
4a802d3 chore(deploy): run prisma migrate deploy in the Vercel build and pin Node 24
a21283a chore(claude): add PreToolUse hook that blocks Prisma migrations against hosted databases
fc82689 feat(claude): add /deploy readiness skill v1
6e29d8c docs: document Vercel/Neon deployment, env vars, migrations and rollback
92ecbe2 feat(claude): /deploy skill v2 from its first real run
dc8b3ae fix(claude): close guard-hosted-db bypasses found in review
d92aa0b docs(deploy): address review on preview data, shared preview DB and guard scope
a08cfd6 fix(claude): guard flags between migrate and its subcommand; never reset preview from main
```

## 10. CI and deployments

- PR: https://github.com/venuschen999/DealPilot/pull/29 (base `feat/10-ci`, head `feat/11-deployment` @ `4d10e6b`, 12 commits). Right after opening: `statusCheckRollup: []`, as expected below.

- GitHub Actions: `ci.yml` runs on PRs **to `main`** only, so this stacked PR (base `feat/10-ci`) gets no CI run until it is retargeted to `main` after PR #28 merges. The workflow was not widened in this issue.
- Vercel preview: **none** (no Vercel project). Production: **none**. URLs will be added here once they exist.
- Not verified: Vercel env scoping, preview/production builds on Vercel, Deployment Protection, Deployment Checks on Hobby, Neon, branch protection.

## 11. Sync with `main` after PR #28 merged (2026-12-07 UTC)

- PR #28 merged by CollinsCao at 2026-12-07T05:09:28Z as merge commit `99f64ee` (parents `1e6ea72`, `a28dd56`), so `feat/10-ci` @ `a28dd56` is an ancestor of `main` and no rebase or force-push was needed.
- `git merge-base HEAD origin/main` → `a28dd56`. `git merge --no-edit origin/main` → "Merge made by the 'ort' strategy", no conflicts, merge commit `e6d8e2d`. Normal push.
- `gh pr edit 29 --base main` → base `main`. `git diff --name-only origin/main...HEAD` and the PR's file list: the same 13 Issue #11 files, no Issue #10 changes.
- Retargeting fired no CI: the sync push happened while the base was `feat/10-ci`, and changing the base is not an `opened`/`synchronize`/`reopened` event. `gh pr checks 29` → "no checks reported". The next push (this commit) triggers CI.
- Vercel: `gh api repos/venuschen999/DealPilot/deployments` → 0; no commit statuses on `e6d8e2d`. Vercel is still not connected to the repository.

## 12. CI on PR #29 after retargeting

Run on push `9706dd5` (merge ref with `main`): https://github.com/venuschen999/DealPilot/actions/runs/47754780582 — **success**.

| Job                           | Result  | Key log lines                                                                                                                                                                                                          |
| ----------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint, format and typecheck    | success | `All matched files use Prettier code style!`                                                                                                                                                                           |
| Tests and coverage            | success | `All migrations have been successfully applied.`; 13 files, 261 tests passed (`build-plan.test.ts` 19); All files 94.81 / 94.88 / 97.82 / 96.23; `ranking` 100 / 100 / 100 / 100; `deploy` 94.64 / 94.33 / 100 / 97.95 |
| npm audit (high and critical) | success | `found 0 vulnerabilities`                                                                                                                                                                                              |
| Secrets scan (Gitleaks)       | success | `77 commits scanned.` / `no leaks found`                                                                                                                                                                               |

Claude PR review: https://github.com/venuschen999/DealPilot/actions/runs/47754780658 — conclusion success, but **skipped**: annotation `Claude review skipped: ANTHROPIC_API_KEY is not available to this run (not configured, or a PR from a fork), so no AI review ran.` The secret is still missing; AI PR review is not operational.

Vercel: no deployment, status or check on any PR #29 commit; `gh api repos/venuschen999/DealPilot/deployments` → 0. Not configured.

## 13. Native Claude Code evidence (session opened in the worktree)

This implementing session was started in the parent folder, so project settings, skills and agents never loaded in it (`CLAUDE_PROJECT_DIR` unset; a `migrate deploy` to an `.invalid` host was not blocked here). A **fresh Claude Code session** was started with its working directory set to the worktree (`…/DealPilot-11-deployment`), with the initial prompt `/deploy check`.

### `/deploy check` (skill v2, `feat/11-deployment` @ `e6d8e2d`)

- Loaded natively: the session called the Skill tool with `deploy` / `check`, and the harness answered `Launching skill: deploy` with base directory `.claude/skills/deploy`. The session noted `deploy` was not in its listed skills (expected: `disable-model-invocation: true` hides it from model-initiated listing) but loaded by name. The `ci-reviewer` agent type was listed in that session.
- Verdict: **READY WITH WARNINGS**. All gates passed: lint, format:check and typecheck 0; 13 files / 261 tests, 94.81 / 94.88 / 97.82 / 96.23; ranking 100%; audit 0 vulnerabilities; throwaway DB on `localhost:55440`: `pg_isready -h 127.0.0.1` accepting, first `migrate deploy` applied `20261126022453_init_auth`, second `No pending migrations to apply.`, `Database schema is up to date!`; no new migrations vs `origin/main`; both planner refusals exit 1 with the expected messages; build 0. Working tree clean afterwards; container removed.
- Skill defects it reported: (1) the skill said to use the Grep tool, which that Claude Code build doesn't provide; (2) zsh expanded the unquoted `src/lib/ranking/**` glob, so the ranking coverage command failed until quoted. Both fixed in **v3** `b00e847` (quote the glob; use `grep`/`git grep` through Bash, added to `allowed-tools`). (3) Vitest config warnings are pre-existing and non-blocking.

Skill history: v1 `fc82689` → v2 `92ecbe2` (first run, via subagent following the file) → v3 `b00e847` (first native run).

### `guard-hosted-db` hook, live

In the same native session:

1. `DATABASE_URL=postgresql://ep-hook-live-test.invalid/db npx prisma migrate deploy` → **blocked, command never ran**:
   `PreToolUse:Bash hook error: [node "$CLAUDE_PROJECT_DIR/.claude/hooks/guard-hosted-db.mjs"]: guard-hosted-db: blocked. DATABASE_URL points at ep-hook-live-test.invalid, which is not a local database. …`
2. `DATABASE_URL=postgresql://localhost:55499/db npx prisma migrate deploy` → **allowed**; Prisma ran and failed with `P1001: Can't reach database server at localhost:55499` (nothing listening there).
3. An earlier attempt used a URL whose `@` had been turned into a fullwidth `＠` in transit; the hook blocked it as `DATABASE_URL is not a URL the hook can read` (fails closed). `npx prisma migrate status` without a prefix is allowed (read-only by design).

The `.invalid` host is reserved and can't resolve, so these tests were harmless even if the hook had not loaded.

## 14. Final local regression (`b00e847`)

lint 0, format:check 0, typecheck 0, `npm test` 13 files / 261 tests, `npm run test:coverage` 0 (94.81 / 94.88 / 97.82 / 96.23), ranking-only 100% (44/44, 34/34, 16/16, 36/36), `npm audit --audit-level=high` 0 vulnerabilities, `npm run build` 0. Thresholds unchanged (70% / 90%).
