# DealPilot

DealPilot is an AI-powered shopping assistant that helps users find products from a photo or text description and compare deals across retailers by price, ratings, and overall value.

Specs live in `docs/`: [PRD](docs/PRD.md), [architecture](docs/architecture.md), [design](docs/design/DESIGN.md) and [plans](docs/plans/).

## Local setup

Requirements: Node 24 (see `.nvmrc`; CI uses it), Docker Desktop.

1. Install dependencies: `npm install`
2. Start PostgreSQL: `npm run db:up` (Docker container `db` on port 5432)
3. Create `.env` in the project root (variable reference: [Environment variables](#environment-variables)):

   ```bash
   DATABASE_URL="postgresql://dealpilot:dealpilot@localhost:5432/dealpilot"
   AUTH_SECRET="<output of: openssl rand -base64 32>"

   # Optional: Google sign-in. The Google button is hidden until both are set.
   # Redirect URI: http://localhost:3000/api/auth/callback/google
   AUTH_GOOGLE_ID=""
   AUTH_GOOGLE_SECRET=""

   # Production only: email delivery for magic links.
   AUTH_RESEND_KEY=""
   EMAIL_FROM="DealPilot <no-reply@dealpilot.app>"
   ```

4. Create the tables: `npx prisma migrate dev`
5. Run the app: `npm run dev`, then open http://localhost:3000

## Sign in (US-8)

Sign-in and sign-up are one step: the first sign-in creates the account. There are no passwords.

- **Email link:** on `/sign-in`, enter an email. In development no email is sent; the sign-in link is printed in the terminal running `npm run dev`. Open it to sign in. Links work once and expire after 24 hours.
- **Google:** works once `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` are set.
- **Admin:** every account starts as SHOPPER. To make one an admin, open `npx prisma studio`, set the user's `role` to `ADMIN`, and reload.

### Manual check

| Step                                    | Expected                                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------------------------- |
| Open `/` signed out                     | Header shows **Sign in**                                                                 |
| Open `/wishlist` signed out             | Redirects to `/sign-in?callbackUrl=%2Fwishlist` with a "return to where you were" banner |
| Submit an email                         | "Check your email"; the link appears in the terminal                                     |
| Open the link                           | Back on `/wishlist`, signed in; header shows Wishlist, initials avatar, Sign out         |
| Open the same link again                | "This link no longer works" with Send a new link                                         |
| Open `/admin` as SHOPPER                | 403 page                                                                                 |
| Set role ADMIN in Prisma Studio, reload | Header shows Admin; `/admin` loads                                                       |
| Sign out                                | Header shows Sign in; the Session row is gone in Prisma Studio                           |

## Commands

| Command                                                                    | Purpose                                           |
| -------------------------------------------------------------------------- | ------------------------------------------------- |
| `npm run dev`                                                              | Dev server                                        |
| `npm run lint` / `npm run format:check` / `npm run typecheck` / `npm test` | Checks run before every commit                    |
| `npm run format:check`                                                     | Prettier check (code and config)                  |
| `npm run test:coverage`                                                    | Coverage (70% overall, 90% for `src/lib/ranking`) |
| `npm run db:up`                                                            | Start local PostgreSQL                            |
| `npx prisma studio`                                                        | Browse the database                               |

## CI

Every pull request to `main` and every push to `main` runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml):

| Job                        | Checks                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| Lint, format and typecheck | `npm run lint`, `npm run format:check`, `npm run typecheck`                                |
| Tests and coverage         | `prisma migrate deploy` on a throwaway `postgres:16` service, then `npm run test:coverage` |
| npm audit                  | `npm audit --audit-level=high`                                                             |
| Secrets scan               | Gitleaks over the full git history                                                         |

[`.github/workflows/claude-review.yml`](.github/workflows/claude-review.yml) asks Claude Code to review each PR against `CLAUDE.md`. It needs the `ANTHROPIC_API_KEY` repository secret (added by a repository admin under Settings → Secrets and variables → Actions); without it the job is skipped with a notice.

Enable the secrets pre-commit hook once per clone (uses a local `gitleaks` or Docker):

```bash
git config core.hooksPath .githooks
```

## Deployment (Vercel + Neon PostgreSQL)

DealPilot deploys with the **Vercel GitHub integration** only (no deploy workflow in GitHub Actions, no Vercel token in GitHub). Strategy and reasoning: [`docs/plans/11-deployment.md`](docs/plans/11-deployment.md).

| Event                                           | Result                                                                                                                                       |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Push to a PR branch                             | Vercel **preview** deployment on the preview database; Vercel posts the URL on the PR                                                        |
| Merge to `main`                                 | Vercel **production** deployment: `prisma migrate deploy` on the production database, then `next build`                                      |
| Build fails (gate, migration, missing variable) | Deployment marked failed; the previous production deployment keeps serving; the PR shows a failing Vercel check with a link to the build log |

`vercel.json` runs [`scripts/vercel-build.mjs`](scripts/vercel-build.mjs), which follows the unit-tested rules in [`src/lib/deploy/build-plan.mts`](src/lib/deploy/build-plan.mts):

- **Production** builds only for the git ref `main` (any other ref, or none, fails) and migrates over `DATABASE_URL_UNPOOLED`. A `vercel --prod` run from a local `main` checkout would still report `main`, so never deploy from the CLI (Claude sessions are denied it).
- **Preview** builds refuse to run if either database URL is on the production host (`DEALPILOT_PRODUCTION_DB_HOST`), and fail closed if that marker is missing. They migrate only their own preview database.
- **Local / `vercel dev`**: `next build` only, no migration.
- The script prints hosts, never URLs or passwords.
- The script runs from the PR's own tree, so a PR could change it: it is defense in depth. The real isolation is Vercel's environment-variable scoping (Preview never receives Production values) plus Vercel's Git fork protection.
- The host check assumes Neon, where the pooled and direct URLs of one database share an endpoint (`ep-…` vs `ep-…-pooler`). A provider whose pooler is on another host fails the "different databases" check by design; update the planner and tests if the provider changes.

Node is pinned to `24.x` in `package.json` `engines` (matches `.nvmrc` and CI).

### Environment variables

Names only; values live in Vercel → Project → Settings → Environment Variables (or your local `.env`), never in git. Use a different `AUTH_SECRET` per environment.

| Name                                   | Needed                                       | Vercel scope                          | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------- | -------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                         | Required                                     | Production, Preview (separate values) | Runtime connection; on Vercel the Neon **pooled** URL (`-pooler` host)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `DATABASE_URL_UNPOOLED`                | Required on Vercel                           | Production, Preview (separate values) | Direct connection used only by `prisma migrate deploy` during the build                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `DEALPILOT_PRODUCTION_DB_HOST`         | Required on Vercel                           | Production and Preview (same value)   | Production database host name (not a secret, e.g. `ep-xxxx.us-east-2.aws.neon.tech`); previews refuse to build against it                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `AUTH_SECRET`                          | Required                                     | all (different values)                | Auth.js encryption (`openssl rand -base64 32`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `AUTH_RESEND_KEY`, `EMAIL_FROM`        | Required for email sign-in on any deployment | Production; Preview optional          | Magic-link email (deployments run with `NODE_ENV=production`, so links are emailed, not logged)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Optional                                     | Production only                       | Google sign-in. Redirect URI `https://<production-domain>/api/auth/callback/google`. Google allows no wildcard redirect URIs, so previews hide the Google button                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `SERPAPI_API_KEY`                      | Required for search                          | Production, Preview                   | Google Shopping results (SerpApi), server-only; without it `POST /api/search` returns 503                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `ANTHROPIC_API_KEY`                    | Recommended                                  | Production, Preview                   | Claude for attribute extraction (`POST /api/extract`), server-only. Without it extraction uses the template fallback (typed fields, product name as the query). Separate from the GitHub Actions secret of the same name used by Claude review                                                                                                                                                                                                                                                                                                                                                    |
| `ADMIN_MONTHLY_BUDGET_USD`             | Optional                                     | Production                            | Monthly provider budget in dollars shown under Estimated cost on `/admin` (#53), e.g. `250`. Not a secret; unset or invalid shows "No monthly budget set"                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `VERCEL`                               | Set by Vercel                                | — (never set by hand)                 | `1` on every Vercel build and runtime. Guest rate limits trust `x-real-ip` / `x-forwarded-for` only when it is set, because Vercel overwrites those headers; elsewhere all guests share one bucket (#64)                                                                                                                                                                                                                                                                                                                                                                                          |
| `AUTH_URL`                             | **Do not set** on Vercel                     | —                                     | Auth.js trusts the Vercel host automatically (`VERCEL` is set); `AUTH_URL` would send every preview's callbacks to one host                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `AUTH_TRUST_HOST`, `E2E_PORT`          | E2E only                                     | — (never on Vercel)                   | Set by `playwright.config.ts` for `npm run test:e2e`: `AUTH_TRUST_HOST=true` lets Auth.js accept `localhost` under `next start`; `E2E_PORT` overrides the test server port (default 3100). The signed-in E2E spec also reads `DATABASE_URL` (a local `*_test` database only; it skips locally without one and fails in CI) and `AUTH_SECRET` (throwaway default). The config gives the E2E server empty `ANTHROPIC_API_KEY`, `SERPAPI_API_KEY`, `AUTH_RESEND_KEY` and `AUTH_GOOGLE_*` (no live model, shopping provider, email or Google), and passes it only the checked `*_test` `DATABASE_URL` |

Local `.env` template:

```bash
DATABASE_URL="postgresql://dealpilot:dealpilot@localhost:5432/dealpilot"
AUTH_SECRET="<openssl rand -base64 32>"
# Optional locally
AUTH_GOOGLE_ID=""
AUTH_GOOGLE_SECRET=""
AUTH_RESEND_KEY=""
EMAIL_FROM="DealPilot <no-reply@example.com>"
```

### One-time setup (repository owner, free tiers)

1. **Vercel project**: vercel.com → Add New → Project → import `venuschen999/DealPilot` (Hobby). Framework Next.js; leave build settings to `vercel.json`. Production branch: `main` (Settings → Environments → Production → Branch Tracking).
2. **Neon**: Project → Storage (Marketplace) → Neon → connect to the project. It creates `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct).
   - Preview isolation (recommended): in Neon create an **empty** branch `preview` (schema only, or a new branch with no data, not a copy of `main`) and set its pooled and direct URLs as `DATABASE_URL` / `DATABASE_URL_UNPOOLED` for the **Preview** scope only.
   - Do **not** enable Neon's automatic per-preview branching from the production branch: Neon branches are copy-on-write clones of their parent, so every preview would contain production users' emails and live `Session` rows (Auth.js session tokens stay valid there). Use it only with an empty or sanitized parent branch.
   - The shared `preview` database collects migrations from every PR. If a PR's migration is edited or abandoned before merge, recreate the `preview` branch empty (delete it and create a new branch with no data; don't use "Reset from parent" if its parent is `main`, which would copy production data back in) so later previews match `prisma/migrations/` again; `migrate deploy` never re-applies an edited migration.
   - Check the scopes: Production values only in Production, Preview values only in Preview.
3. Add `DEALPILOT_PRODUCTION_DB_HOST` (Production + Preview), `AUTH_SECRET` (each scope), and for production email `AUTH_RESEND_KEY` / `EMAIL_FROM`.
4. **Gate production on CI**: GitHub → Settings → Branches → protect `main`, require the four `CI` jobs and a review. In Vercel, Settings → Build and Deployment → Deployment Checks → add the same GitHub checks, if offered on your plan.
5. Keep **Deployment Protection** (Vercel Authentication on previews) on, and keep Git fork protection on (Settings → Git: fork PRs need authorization before they build with environment variables). Share a preview with a Shareable Link, not by turning protection off.

### Migrations

- Create migrations locally: `npx prisma migrate dev --name <name>` (local Docker database only). Commit the folder under `prisma/migrations/`; never edit an applied one.
- Hosted databases change only through `prisma migrate deploy` in the Vercel build. Never run `migrate dev`, `db push` or `migrate reset` against Neon.
- The old deployment keeps serving while the new one builds and migrates, so a migration must work with the code before and after it (expand, then contract: add columns nullable or with defaults; drop in a later PR).
- Branch protection is what keeps unreviewed migrations off production: the migration runs in the build, before Vercel's Deployment Checks finish.

### Rollback and troubleshooting

| Situation                                                 | What to do                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bad code in production                                    | Vercel → Deployments → previous production deployment → Instant Rollback (does **not** roll back the database)                                                                                                                                                                            |
| `prisma migrate deploy` failed                            | Deployment fails; production keeps the previous version. Read the error in the build log (and `_prisma_migrations.logs`). Fix with a new migration, or mark it `npx prisma migrate resolve --rolled-back <name>` (human, direct URL) and redeploy. Until resolved, later deploys fail too |
| Schema change must be undone                              | Prisma has no automatic down migrations: write a new forward migration. Data loss: restore with Neon point-in-time restore                                                                                                                                                                |
| `Refusing to build: ... production database` on a preview | Preview-scoped `DATABASE_URL`/`DATABASE_URL_UNPOOLED` are missing or copied from Production. Fix the scopes in Vercel                                                                                                                                                                     |
| `Refusing to build: ... only from main`                   | A production build from another branch (or CLI). Merge a reviewed PR instead                                                                                                                                                                                                              |
| `P1001 Can't reach database server`                       | Wrong host, Neon compute suspended past its limits, or the URL lacks `sslmode=require`                                                                                                                                                                                                    |
| `prepared statement "s0" already exists`                  | A Prisma CLI command used the pooled URL; migrations must use `DATABASE_URL_UNPOOLED`                                                                                                                                                                                                     |
| Magic link email fails on a preview                       | `AUTH_RESEND_KEY`/`EMAIL_FROM` not set for Preview (expected unless configured)                                                                                                                                                                                                           |

Deployment URLs: not yet created; recorded in `docs/evidence/11-deployment.md` once the Vercel project exists.

Claude Code support: `/deploy check` (readiness on a throwaway database), `/deploy preview <url>` (smoke checks) and `/deploy evidence <issue#>` in [`.claude/skills/deploy/`](.claude/skills/deploy/SKILL.md). The `guard-hosted-db` PreToolUse hook (`.claude/hooks/`) is a best-effort guardrail: it blocks Prisma commands that write to a database (`migrate deploy/dev/reset/resolve`, `db push/execute/seed`, `studio`) and the build script when any database URL it can find (inline, `--url`, environment, `.env`, `prisma/.env`) is not local, or when it can't tell (shell variables, sourced env files). It parses command text, so it is not a security boundary. It loads only in a Claude Code session opened in this repository folder.
