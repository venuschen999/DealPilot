# Plan: #13 chore(db): Prisma schema for the application tables

## Context

`docs/architecture.md` (Data schema) defines eight application tables. Sign-in (#8, merged in PR #4) created `User` plus the Auth.js tables in migration `20261126022453_init_auth`. This issue adds the other seven tables in a new migration so later stories (wishlist, history, cache, admin, flags) have somewhere to write.

Acceptance criteria:

1. Adds WishlistItem, SearchHistory, SearchCache, SourceConfig, ApiUsage, MatchFlag and ListingOverride with the documented constraints.
2. Adds `User.defaultWeights`; cascades on user delete.
3. Created with `prisma migrate dev`; existing migrations are not edited.

## Explore findings

- Blocker #8 is closed and merged; `main` is up to date with `origin/main`. The issue is assigned to the current user.
- No new dependency is needed: `prisma` and `@prisma/client` 6.19 are installed.
- `User.defaultWeights Json?` **already exists**. #8 added it in `init_auth`, so half of AC2 is already met.
- The local PostgreSQL container (`docker compose`) is up and healthy.
- Baseline: `npm test` passes 12 files / 242 tests. No test touches the database yet, and there is no test-database setup.
- `Prisma.dmmf.datamodel` from the generated client exposes models, fields, native types (`Decimal(10,2)`, `Date`), defaults, `@id`, `@@unique` and `relationOnDelete`. It does **not** expose plain `@@index`es.
- `prisma/schema.prisma` is in the "ask" list of `.claude/settings.json`, and `prisma/migrations/**` is denied for edits.

## Decisions

- **How to test a schema:** use unit tests in `src/lib/db/schema.test.ts` that read `Prisma.dmmf`. They are fast, need no database and add no dependency. They check what the architecture table calls "key constraints": columns and types, `@id`/`@@unique`, defaults, enums and cascade deletes. A CI database for integration tests waits for the first route handler that needs one.
- **Indexes** (`@@index` on SearchHistory, SearchCache, MatchFlag) are not visible in DMMF. I'll check them in the generated `migration.sql` during review instead of with a test.
- **Two migrations, not one:** the minimum green for AC1 is the tables with plain `userId` columns. AC2's red then asks for the `User` relations with `onDelete: Cascade`, and its green adds the foreign keys in a second migration. That keeps each red honest. The alternative is one migration with AC1 and AC2 tested together. If you prefer that, say so.
- **`User.defaultWeights` already exists**, so its test will pass on the first run. Following the skill, I'll mutation-check it (rename the field, make it non-JSON) and commit it untagged.
- **AC3** is a process check, not a unit test: `npx prisma migrate status` shows the schema is up to date, and `git diff main -- prisma/migrations/20261126022453_init_auth` is empty.
- **If a test finds a bug in existing code:** I stop and show it to you. It becomes a `[red]` unit test, then a `fix(db): … [green]` in a new migration, never an edit to `init_auth`.
- **Known design gap, flagged only:** `ListingOverride @@unique([listingUrl, queryHash])` with a nullable `queryHash` does not stop duplicate "all searches" rows, because PostgreSQL treats NULLs as distinct. Prisma 6 can't express `NULLS NOT DISTINCT`. I'll keep the documented schema and record this for the admin flags issue, which should upsert in code.

## TDD cycles

### Cycle 1: AC1, seven application tables

- **Red:** `it('#13 AC1: …')` tests for each model:
  - WishlistItem: fields and types, `priceAtSave Decimal(10,2)`, `priceNow Decimal(10,2)?`, `@@unique([userId, url])`, `platform Platform`
  - SearchHistory: `query`, `attributes Json`, `createdAt` default
  - SearchCache: `queryHash @id`, `payload Json`, `expiresAt`
  - SourceConfig: `platform Platform @id`, `enabled` default true, `@updatedAt`
  - ApiUsage: `date @db.Date`, `calls` default 0, `estCostUsd Decimal(10,4)` default 0, `@@unique([source, date])`
  - MatchFlag: `reason FlagReason`, `status FlagStatus` default OPEN, nullable `resolution`/`adminNote`/`resolvedBy`/`resolvedAt`
  - ListingOverride: `action Resolution`, nullable `queryHash`, `@@unique([listingUrl, queryHash])`
  - enums Platform, FlagStatus, FlagReason and Resolution with the documented values

  Commit: `test(db): application table schema [red]`.

- **Green:** add the enums and models to `schema.prisma`, run `npx prisma migrate dev --name app_tables`. Commit: `feat(db): add application tables migration [green]`.
- **Refactor:** only if something is clearly worth it, such as a shared test helper.

### Cycle 2: AC2, `User.defaultWeights` and cascade on user delete

- **Existing behavior:** `defaultWeights` is optional Json. Mutation-check it, then commit `test(db): User.defaultWeights is optional JSON`.
- **Red:** WishlistItem, SearchHistory and MatchFlag each have a `user` relation to `User` with `relationOnDelete: "Cascade"`, and `User` has `wishlist`, `searches` and `flags` lists. Commit: `test(db): cascade user-owned rows on user delete [red]`.
- **Green:** add the relations and run `npx prisma migrate dev --name user_cascade`. Commit: `feat(db): cascade user-owned tables on user delete [green]`.
- **Refactor:** as above.

### Cycle 3: AC3, migration hygiene

- `npx prisma migrate status`: up to date.
- `git diff main -- prisma/migrations/20261126022453_init_auth`: empty.
- Read both new `migration.sql` files: the indexes, FKs with `ON DELETE CASCADE`, and no `DROP`.

## Done checklist

- [x] `npm run lint && npm run typecheck && npm test` pass
- [x] `npx prisma migrate status` up to date; `init_auth` unchanged
- [x] Indexes from architecture.md present in `migration.sql`
- [x] Findings section added
- [x] Report: commits, AC → test map, bugs, open items

## Findings during implementation

- **No bugs found in existing code.** Every red failed only because the models or relations were missing.
- **AC2 was half done before this issue:** `User.defaultWeights` came with `init_auth` (#8). Its test passed on the first run, so it was committed untagged after 3 mutations were caught (made required, retyped to `String?`, renamed).
- **Live database check beyond the unit tests:** a scratchpad probe against the dev database confirmed the `(userId, url)` unique constraint rejects a duplicate (`P2002`), and that deleting a user leaves 0 WishlistItem, SearchHistory and MatchFlag rows. DMMF only shows that the schema _declares_ the cascade; the probe shows PostgreSQL enforces it. A repeatable version needs a test database in CI, which belongs with the first route handler that writes to these tables.
- **Indexes are not covered by tests:** DMMF doesn't expose `@@index`. All four (`SearchHistory(userId, createdAt)`, `SearchCache(expiresAt)`, `MatchFlag(status, createdAt)`, `MatchFlag(listingUrl)`) were checked by reading `app_tables/migration.sql`.
- **Open for the admin flags issue:** `ListingOverride` allows duplicate `queryHash = NULL` rows per URL (PostgreSQL treats NULLs as distinct), so the resolve handler must upsert. There is a comment about this in `schema.prisma`.
- **Unrelated:** `.playwright-mcp/`, left over from the HW5 MCP demo, is untracked in the working tree and not in `.gitignore`. It is not committed here.
