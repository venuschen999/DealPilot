---
name: deploy
description: Check that a DealPilot branch is ready to deploy to Vercel (env names, quality gates, migration safety on a throwaway database), verify a preview deployment, and record evidence. Never deploys to production. Use for "/deploy check", "/deploy preview <url>" or "/deploy evidence <issue#>".
argument-hint: "check | preview <url> | evidence <issue#>"
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(npm run lint), Bash(npm run format:check), Bash(npm run typecheck), Bash(npm test), Bash(npm run test:coverage), Bash(npm audit:*), Bash(npm run build), Bash(npx prisma validate:*), Bash(npx prisma migrate status:*), Bash(npx --no-install prisma migrate deploy:*), Bash(docker run -d --rm --name deploy-check-db:*), Bash(docker exec:*), Bash(docker stop:*), Bash(node scripts/vercel-build.mjs:*), Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git rev-parse:*), Bash(git grep:*), Bash(grep -rn:*), Bash(grep -rnE:*), Bash(grep -n:*), Bash(gh pr view:*), Bash(gh pr checks:*), Bash(gh run view:*), Bash(date -u:*)
---

# /deploy

Mode and arguments: **$ARGUMENTS** (default `check`).

Sources of truth: `docs/plans/11-deployment.md` (strategy), `README.md` → Deployment (setup), `scripts/vercel-build.mjs` and `src/lib/deploy/build-plan.mts` (what a build may do). If this skill and those files disagree, the files win; say so in the report.

## Hard rules

- **Never deploy to production.** Production deploys happen only when Vercel builds a reviewed merge to `main`. Do not run `vercel --prod`, `vercel deploy`, `vercel promote`, push to `main`, or merge a PR.
- **Never touch a hosted database.** Migrations in this skill run only against a throwaway `postgres:16` container on `localhost`. The `guard-hosted-db` PreToolUse hook blocks Prisma commands that point anywhere else; if it blocks you, stop and tell the human, don't work around it.
- **Never print secret values.** Report variable *names* and whether they are set, never values. Don't read `.env`. Redact hosts other than `localhost` to their first label (`ep-abc…`) in evidence.
- Never weaken a gate (thresholds, `--audit-level`, Gitleaks, the build planner) to get a green result. A red gate is the result.
- Run each **gate and migration command** as its own Bash call from the repository root (no `cd`, `&&` or pipes around it), so its exit code is the result and permission rules can match it. For searching, use `grep -rn` (or `git grep -n`) through Bash on its own, with the pattern in single quotes; don't pipe a gate command. A dedicated Grep tool is not available in every Claude Code build.
- Commands that start with an environment assignment (`DATABASE_URL=… npx …`, `VERCEL_ENV=… node …`, `AUTH_SECRET=… npm run build`) don't match the `allowed-tools` patterns and will ask for approval. That is intended for anything that migrates; approve only literal `localhost` URLs.
- Gates write gitignored artifacts (`.next/`, `coverage/`); that's expected. `check` and `preview` modes edit no tracked files.

## Mode `check` — deployment readiness of the current branch

1. **Context.** `git rev-parse --abbrev-ref HEAD`, `git rev-parse --short HEAD`, `git status --short`. Find the base:
   - `gh pr view --json number,baseRefName,url`. If it exits 1 with "no pull requests found", there is no PR yet: that's fine.
   - Base = `origin/<baseRefName>` when a PR exists (stacked PRs have a base other than `main`), else `origin/main`. Use this `<base>` everywhere below and state it in the report.
2. **Configuration.** Read `vercel.json` (expect `buildCommand: node scripts/vercel-build.mjs`), `package.json` (`engines.node` matches `.nvmrc`; `postinstall: prisma generate`), `prisma/schema.prisma` (datasource `url = env("DATABASE_URL")`). List changed files with `git diff --name-only <base>...HEAD`, then `grep -n` the changed files under `scripts/`, `.github/`, `package.json` and `vercel.json` for `vercel --prod`, `vercel deploy`, `migrate dev`, `db push`, `migrate reset`: any hit is a blocker.
3. **Environment names.** `grep -rnE` for both `process\.env\.[A-Z_]+` and `\benv\.[A-Z_]+` / `env\[[A-Z_"]+` in `src/` and `scripts/` (the build planner receives `process.env` as `env`). Add names libraries read implicitly: `AUTH_SECRET` (Auth.js) and `DATABASE_URL` (`prisma/schema.prisma`). Ignore platform-provided names (`NODE_ENV`, `VERCEL`, `VERCEL_ENV`, `VERCEL_GIT_*`, `VERCEL_URL`), which nobody sets. Every remaining name must appear in the README "Environment variables" table with its scope; list any that don't. Never resolve values.
4. **Quality gates.** Run, in this order, and record exit code and key numbers: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:coverage` (files, tests, the four global percentages; its exit code enforces ≥ 70% overall and ≥ 90% ranking), `npm audit --audit-level=high`.
   - The text report hides fully covered files, so print the ranking numbers separately (report only; the gate is the exit code above): `npx vitest run --coverage --coverage.include='src/lib/ranking/**' --coverage.reporter=text-summary` (quote the glob: zsh expands it otherwise and Vitest never starts).
5. **Migration safety on a throwaway database.**
   - Start: `docker run -d --rm --name deploy-check-db -e POSTGRES_USER=dealpilot -e POSTGRES_PASSWORD=dealpilot -e POSTGRES_DB=dealpilot -p 55440:5432 postgres:16`, then poll `docker exec deploy-check-db pg_isready -h 127.0.0.1 -U dealpilot` until it reports accepting connections (`-h 127.0.0.1` checks TCP: during first-time init Postgres runs a temporary server on the unix socket only, so a socket check can pass too early).
   - Apply: `DATABASE_URL=postgresql://dealpilot:dealpilot@localhost:55440/dealpilot npx --no-install prisma migrate deploy` (write the URL literally: the hook blocks URLs it can't read). Run it twice; the second run must say `No pending migrations to apply.`
   - Status: same URL with `npx prisma migrate status` → `Database schema is up to date!`
   - List new migration folders on this branch (`git diff --name-only <base>...HEAD -- prisma/migrations`); none is a valid result. For each, read the SQL and flag destructive statements (`DROP TABLE`, `DROP COLUMN`, `ALTER COLUMN … TYPE`, `NOT NULL` without a default on an existing table, `TRUNCATE`, `DELETE`). These need an expand/contract plan because the old deployment keeps serving while the new one builds.
   - Stop the container: `docker stop deploy-check-db`.
6. **Build planner.** Two refusals, each must exit 1 before any migration or build:
   - `VERCEL_ENV=preview DEALPILOT_PRODUCTION_DB_HOST=localhost DATABASE_URL=postgresql://dealpilot:dealpilot@localhost:55440/dealpilot DATABASE_URL_UNPOOLED=postgresql://dealpilot:dealpilot@localhost:55440/dealpilot node scripts/vercel-build.mjs` → "Preview is configured with the production database (localhost)".
   - `VERCEL_ENV=production VERCEL_GIT_COMMIT_REF=feat/x node scripts/vercel-build.mjs` → "only from main".
   A different message means the planner changed: read `src/lib/deploy/build-plan.mts` and its tests before reporting.
7. **Build.** `AUTH_SECRET=deploy-check-placeholder npm run build`; record exit code and the route table summary.

Report a table: check, command, result, evidence. End with **READY**, **READY WITH WARNINGS** (list them) or **NOT READY** (list blockers). Also list what this check could not verify (anything on Vercel, Neon, branch protection).

## Mode `preview <url>` — verify a preview deployment

The URL must be a `*.vercel.app` preview of this project, given by the human or read from the Vercel bot on the PR (`gh pr view --comments`). Previews are behind Vercel Authentication: if requests get 401/403 or a Vercel login page, stop and ask the human for a Shareable Link (Project → Deployment → Share); never try to bypass protection.

Check with the browser tools or `fetch` from `node -e` (no `curl`):

| Path | Expect |
| --- | --- |
| `/` | 200, page renders the DealPilot header |
| `/sign-in` | 200, email field; Google button only if Google is configured for Preview (normally not) |
| `/wishlist` | 307 to `/sign-in?callbackUrl=%2Fwishlist` |
| `/admin` | 307 to `/sign-in?callbackUrl=%2Fadmin` |
| `/api/auth/providers` | 200 JSON; callback URLs use the preview host, not production |
| `/api/auth/session` | 200 `null` (database reachable: Auth.js reads sessions from PostgreSQL) |

Also confirm the page source and responses contain no `DATABASE_URL`, `AUTH_SECRET`, `postgresql://` or API keys. Read the deployment's build log in Vercel (human) or ask for it: it must show `target=preview`, a host that is **not** the production host, and `All migrations have been successfully applied` or `No pending migrations`. Do not claim features that are not built yet (search, results, compare, wishlist data).

## Mode `evidence <issue#>`

Append what this run actually produced to `docs/evidence/<issue#>-*.md`: date (`date -u`), branch and SHA, each command with exit code and key output lines, preview URL and checks if any, and anything not verified. Never paste secrets, full connection strings or `.env` contents. Do not mark production deployment complete unless the human confirms a successful production deployment of a `main` commit and you have its URL.

## Production (human only)

After the PR is approved and merged to `main`, Vercel builds production. The human confirms in Vercel: build log shows `target=production ref=main`, migrations applied, deployment promoted (Deployment Checks green if enabled). Then run `/deploy preview <production-url>` against the production URL for the same smoke checks, and `/deploy evidence <issue#>`.
