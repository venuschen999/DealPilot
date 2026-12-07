---
name: deploy
description: Check that a DealPilot branch is ready to deploy to Vercel (env names, quality gates, migration safety on a throwaway database), verify a preview deployment, and record evidence. Never deploys to production. Use for "/deploy check", "/deploy preview <url>" or "/deploy evidence <issue#>".
argument-hint: "check | preview <url> | evidence <issue#>"
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(npm run lint), Bash(npm run format:check), Bash(npm run typecheck), Bash(npm test), Bash(npm run test:coverage), Bash(npm audit:*), Bash(npm run build), Bash(npx prisma validate:*), Bash(npx prisma migrate status:*), Bash(npx --no-install prisma migrate deploy:*), Bash(docker run:*), Bash(docker exec:*), Bash(docker stop:*), Bash(node scripts/vercel-build.mjs:*), Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git rev-parse:*), Bash(gh pr view:*), Bash(gh pr checks:*), Bash(gh run view:*), Bash(date -u:*)
---

# /deploy

Mode and arguments: **$ARGUMENTS** (default `check`).

Sources of truth: `docs/plans/11-deployment.md` (strategy), `README.md` → Deployment (setup), `scripts/vercel-build.mjs` and `src/lib/deploy/build-plan.mts` (what a build may do). If this skill and those files disagree, the files win; say so in the report.

## Hard rules

- **Never deploy to production.** Production deploys happen only when Vercel builds a reviewed merge to `main`. Do not run `vercel --prod`, `vercel deploy`, `vercel promote`, push to `main`, or merge a PR.
- **Never touch a hosted database.** Migrations in this skill run only against a throwaway `postgres:16` container on `localhost`. The `guard-hosted-db` PreToolUse hook blocks Prisma commands that point anywhere else; if it blocks you, stop and tell the human, don't work around it.
- **Never print secret values.** Report variable *names* and whether they are set, never values. Don't read `.env`. Redact hosts other than `localhost` to their first label (`ep-abc…`) in evidence.
- Never weaken a gate (thresholds, `--audit-level`, Gitleaks, the build planner) to get a green result. A red gate is the result.
- Run one command per Bash call from the repository root (no `cd`, `&&` or pipes), so permission rules match.

## Mode `check` — deployment readiness of the current branch

1. **Context.** `git rev-parse --abbrev-ref HEAD`, `git rev-parse --short HEAD`, `git status --short`. Note the PR base: `gh pr view --json number,baseRefName,url` (no PR is fine).
2. **Configuration.** Read `vercel.json` (expect `buildCommand: node scripts/vercel-build.mjs`), `package.json` (`engines.node` matches `.nvmrc`; `postinstall: prisma generate`), `prisma/schema.prisma` (datasource `url = env("DATABASE_URL")`). Grep the diff for `vercel --prod`, `migrate dev`, `db push`, `migrate reset` in scripts or workflows: any hit is a blocker.
3. **Environment names.** Grep `src/` and `scripts/` for `process.env.`. Every name found must appear in the README environment table with its scope; list any that don't. Never resolve values.
4. **Quality gates.** Run, in this order, and record exit code and key numbers: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:coverage` (files, tests, the four global percentages, ranking percentages; ≥ 70% / ≥ 90%), `npm audit --audit-level=high`.
5. **Migration safety on a throwaway database.**
   - Start: `docker run -d --rm --name deploy-check-db -e POSTGRES_USER=dealpilot -e POSTGRES_PASSWORD=dealpilot -e POSTGRES_DB=dealpilot -p 55440:5432 postgres:16`, then poll `docker exec deploy-check-db pg_isready -U dealpilot` until it reports accepting connections.
   - Apply: `DATABASE_URL=postgresql://dealpilot:dealpilot@localhost:55440/dealpilot npx --no-install prisma migrate deploy` (write the URL literally: the hook blocks URLs it can't read). Run it twice; the second run must say `No pending migrations to apply.`
   - Status: same URL with `npx prisma migrate status` → `Database schema is up to date!`
   - List new migration folders on this branch (`git diff --name-only <base>...HEAD -- prisma/migrations`). For each, read the SQL and flag destructive statements (`DROP TABLE`, `DROP COLUMN`, `ALTER COLUMN … TYPE`, `NOT NULL` without a default on an existing table, `TRUNCATE`, `DELETE`). These need an expand/contract plan because the old deployment keeps serving while the new one builds.
   - Stop the container: `docker stop deploy-check-db`.
6. **Build planner.** `node scripts/vercel-build.mjs` with `VERCEL_ENV=preview` and the production host marker equal to the preview host must exit 1 with "configured with the production database". With `VERCEL_ENV=production VERCEL_GIT_COMMIT_REF=feat/x` it must exit 1 with "only from main". Use literal `localhost` URLs.
7. **Build.** `npm run build` with a placeholder `AUTH_SECRET`; record exit code and the route table summary.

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
