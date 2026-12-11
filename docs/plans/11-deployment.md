# Plan: Issue #11 — Vercel preview and production deploys with hosted Postgres

Branch `feat/11-deployment`, stacked on `feat/10-ci` @ `a28dd56` (PR #28, open and green, not merged). Worktree: `../DealPilot-11-deployment` (the `feat/10-ci` checkout at `../DealPilot` is untouched). This plan is committed before any implementation.

## Issue

[#11](https://github.com/venuschen999/DealPilot/issues/11) — "chore: Vercel preview and production deploys with hosted Postgres". Blocked by #10 (PR #28).

### Acceptance criteria (from the issue)

1. Preview deployments are created for pull requests.
2. Production deploys from `main` and runs `prisma migrate deploy`.
3. Environment variable names are documented in the README (values never committed).

### Additional requirements for this task

Previews never touch the production database; production is gated by verification; failures are visible; one deployment mechanism only; free tier only; a `/deploy` skill, a Claude Code hook if a real need shows up, an independent review, and rubric/evidence updates.

## Current state (verified 2026-12-06)

| Item | Finding |
| --- | --- |
| Vercel project / Git integration | None. No `vercel.json`, no `.vercel/`, no GitHub deployments, environments or Vercel check runs on the repo. Vercel CLI not installed. |
| Hosted PostgreSQL | None. No Neon CLI; no hosted URL anywhere in the repo. Local dev uses `docker-compose.yml` (`postgres:16`). |
| Repository permissions | CollinsCao has push, not admin. The repo is owned by the personal account `venuschen999`. |
| Prisma | `prisma` and `@prisma/client` 6.19.3, `prisma-client-js`, `url = env("DATABASE_URL")`, no `directUrl`. One migration: `20261126022453_init_auth`. `postinstall: prisma generate`. |
| Auth.js | `next-auth` 5 beta, database sessions, Google (only when both `AUTH_GOOGLE_*` are set) and Resend magic link (`AUTH_RESEND_KEY`, `EMAIL_FROM` required when `NODE_ENV=production`). `@auth/core` sets `trustHost` automatically when `VERCEL` is set, so `AUTH_URL` is not needed on Vercel. |
| CI | `ci.yml` runs on PRs to `main` and pushes to `main`. A PR based on `feat/10-ci` gets no CI run until it is retargeted to `main`. |
| Baseline (worktree) | lint 0, format:check 0, typecheck 0, 12 files / 242 tests, coverage 94.87 / 95.12 / 97.43 / 95.62, ranking 100%, `npm audit` 0 vulnerabilities. |

## Deployment strategy

**One mechanism: the Vercel GitHub integration.** No deploy workflow in GitHub Actions and no Vercel token in GitHub, so there is nothing to duplicate or leak.

- Production branch: `main` (Vercel's default for new projects; confirm in Project Settings → Environments → Production → Branch Tracking).
- Every PR branch push gets a preview deployment and a Vercel status check/comment on the PR.
- `vercel.json` sets `$schema` and `buildCommand: "node scripts/vercel-build.mjs"`.
- `package.json` `engines.node: "24.x"` so Vercel matches `.nvmrc` and CI (Vercel's default is now 26.x).
- `scripts/vercel-build.mjs` decides what to run from `VERCEL_ENV`, using a pure, unit-tested planner in `src/lib/deploy/build-plan.mts`:
  - `production`: refuse unless the commit ref is `main`; require `DATABASE_URL` and `DATABASE_URL_UNPOOLED`; run `prisma migrate deploy` over the direct connection; then `next build`.
  - `preview`: require its own `DATABASE_URL_UNPOOLED` and `DEALPILOT_PRODUCTION_DB_HOST`; refuse if the preview database host equals the production host; then migrate the preview database and build.
  - anything else (`vercel dev`, local): `next build` only, no migration.
  - Any failure exits non-zero, so Vercel marks the deployment failed and the previous production deployment keeps serving.

### Gating production

1. Required verification before merge: branch protection on `main` requiring the four CI jobs (repository admin action).
2. Vercel Deployment Checks on the production environment requiring the same GitHub Actions checks, so a `main` build is not promoted until CI on that commit passes (availability on Hobby is not stated in the docs; check in the dashboard).
3. The build itself fails on a migration error, a missing variable or a non-`main` production ref.

Limitation: the migration runs in the build, before Deployment Checks complete. Branch protection is therefore the gate that keeps unverified migrations off production; migrations must be backwards compatible (expand, then contract) because the old deployment keeps serving while the new one builds.

## Database strategy

Hosted provider: **Neon** (free plan) through the Vercel Marketplace integration, preferred over a second provider because it injects both connection strings and can branch the database per preview.

| Environment | Database | Connection at runtime | Connection for migrations |
| --- | --- | --- | --- |
| Production | Neon default branch (`main`) | `DATABASE_URL` (pooled, `-pooler` host) | `DATABASE_URL_UNPOOLED` (direct) |
| Preview | One empty Neon branch `preview`, values scoped to Preview only (per-preview branching from `main` would copy production data; see review 1, finding 2) | same names, Preview-scoped values | same |
| Local | Docker `postgres:16` | `DATABASE_URL` | `DATABASE_URL` |
| CI | job-local `postgres:16` | `DATABASE_URL` | `DATABASE_URL` |

- Migrations go through the direct host: Neon's pooler runs PgBouncer in transaction mode and Prisma Migrate needs a single session (advisory lock, prepared statements). The build script sets `DATABASE_URL` to the unpooled URL for the `prisma migrate deploy` child process only. This avoids adding `directUrl` to `schema.prisma`, which would make a new variable mandatory for local, CI and every teammate.
- No `pgbouncer=true`: Prisma recommends not setting it for PgBouncer ≥ 1.21; revisit only if prepared-statement errors appear at runtime.
- Existing `src/lib/db/prisma.ts` singleton is kept; one client per serverless instance.

## Environment variable inventory (names only)

| Name | Status | Scope | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | Required now | all | Runtime connection (pooled on Vercel) |
| `DATABASE_URL_UNPOOLED` | Required now on Vercel | Production, Preview | Direct connection for `prisma migrate deploy` |
| `DEALPILOT_PRODUCTION_DB_HOST` | Required now on Vercel | Production and Preview, same value (production also checks it) | Host name of the production database, not a secret; the preview build refuses to migrate a database on this host |
| `AUTH_SECRET` | Required now | all, different value per environment | Auth.js cookie and token encryption |
| `AUTH_RESEND_KEY`, `EMAIL_FROM` | Required for email sign-in on any deployment (`NODE_ENV=production`) | Production; Preview optional | Magic-link delivery |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Optional | Production only | Google sign-in; Google OAuth has no wildcard redirect URIs, so previews hide the button |
| `AUTH_URL` | Do not set on Vercel | — | Would pin every preview to one host; Auth.js trusts the Vercel host automatically |
| Anthropic API key, shopping API key | Future (#14, #15) | Production, Preview | Not read by code yet; names are chosen in those issues |

## Security considerations

- No values in the repo: the README `.env` template has placeholders only (`.env.example` could not be created: the project denies `Edit(.env*)` for Claude); `.gitignore` already ignores `.env*` and `.vercel`. Gitleaks runs in CI and pre-commit.
- Preview isolation: Vercel environment scoping is the boundary; the build-time host check is defense in depth (it runs from the PR's own tree, so a PR could change it). Fork protection stays on.
- Previews are behind Vercel Authentication (Standard Protection, on by default for new projects).
- The build script prints database hosts only, never URLs, users or passwords.
- Production deploys only through a merge to `main`; `vercel --prod` stays denied in `.claude/settings.json`.

## Testing strategy

- TDD for the planner (`build-plan.test.ts`, `[red]` then `[green]` commits), test names cite the issue's ACs.
- Run the real build script against an isolated throwaway `postgres:16` container: production-like run applies migrations; second run is a no-op; failure run (unreachable DB) exits non-zero and never reaches `next build`; preview run with the production host refuses.
- Full gate: lint, format:check, typecheck, test, test:coverage (≥ 70% / ≥ 90% ranking), `npm audit --audit-level=high`, `npm run build`, Gitleaks, `prisma validate`.
- Remote preview smoke checks only if a Vercel project exists; otherwise recorded as blocked.

## Rollback and migration strategy

- Only committed migrations are applied (`prisma migrate deploy`); never `migrate dev`, `db push` or `migrate reset` against a hosted database.
- Code rollback: Vercel Instant Rollback / promote a previous deployment. It does **not** roll back the schema.
- Schema rollback: Prisma has no automatic down migrations. Fix forward with a new migration; for a failed migration use `prisma migrate resolve --rolled-back <name>` (or `--applied` after a manual fix) over the direct URL, then redeploy. Neon point-in-time restore / branch restore is the last resort for data.
- Issue #13 adds tables as new migrations; nothing here changes `schema.prisma` or existing migrations.

## Claude Code work

- `.claude/skills/deploy/SKILL.md`: `/deploy` readiness workflow (env names, gates, migration safety, preview verification, production restrictions, evidence). Used on this issue; iterated only if the run shows a real problem.
- Hook: a PreToolUse guard is added only if a real need appears (permissions cannot inspect where a Prisma command points).
- Independent review with `.claude/agents/ci-reviewer.md` (deployment checklist given as input), fix, follow-up review. C.L.E.A.R. stays "pending": the definition is not in the repo.

## Project 3 rubric mapping

| Rubric item | Delivered here |
| --- | --- |
| CI/CD stage 7: Vercel preview | Configuration; Blocked on a Vercel project linked by the repo owner |
| CI/CD stage 8: production deploy on merge | Configuration and migration script; production verified only after merge |
| Custom skill (v1 → v2) | `/deploy` skill |
| Hooks | Claude Code hook if justified |
| Worktrees | Real worktree for this issue |
| Writer/reviewer | Independent review in `docs/evidence/11-deployment.md` |
| CLAUDE.md / memory | Deployment section and maintainer note v4 |

## Remaining external dependencies (human)

1. Repo owner (`venuschen999`) creates the Vercel project from this GitHub repo (Hobby), production branch `main`.
2. Add Neon through the Vercel Marketplace; create an empty `preview` branch scoped to Preview only (no per-preview branching from production data); confirm `DATABASE_URL` / `DATABASE_URL_UNPOOLED` scopes.
3. Set `AUTH_SECRET` (per environment), `DEALPILOT_PRODUCTION_DB_HOST`, and for production email `AUTH_RESEND_KEY` / `EMAIL_FROM`; optional Google with redirect URI `https://<production-domain>/api/auth/callback/google`.
4. Branch protection on `main` requiring the CI jobs; Deployment Checks in Vercel if available.
5. Merge PR #28, retarget this PR to `main`, review, merge; then verify the first production deployment.
