# Plan: #21 Saved default weights and search history

Issue: https://github.com/venuschen999/DealPilot/issues/21 (US-4 AC3; PRD privacy: last 10 searches).
Branch `feat/21-weights-history`, worktree `../DealPilot-21-weights-history`, cut from `origin/main` at `7388986` (#13, #14, #17, #19, #38 merged).

## Acceptance criteria

- **AC1** `PATCH /api/me/weights` saves weights; they load as defaults on the next visit.
- **AC2** `GET /api/history` returns the last 10 searches; older rows are trimmed.
- **AC3** Both routes require a session.

## Decisions (confirmed with the user, 2026-12-13)

1. **Saving weights is explicit.** Signed-in shoppers get a "Save as my default" button in the "Your priorities" panel (hidden for guests). One click sends one `PATCH /api/me/weights`; slider and preset changes never call the network (US-4 AC1 unchanged). A polite live region says "Saved as your default" or the failure.
2. **Initial weights on Results**, highest priority first:
   1. a valid `w=` in the URL (Compare's "Back to results" now carries the weights the shopper was comparing with);
   2. the signed-in shopper's saved `User.defaultWeights`, if it parses;
   3. `DEFAULT_WEIGHTS` 30/45/25.
      Invalid `w=` or a corrupt stored value falls through to the next source. Compare's "Back to results" always carries `w=` (Compare always shows the weights it scored with).
3. **History is written by `POST /api/search` only, and only when the request opts in** with `recordHistory: true`. Results sends it; Compare (which re-runs the search on every load) never does.
4. **What counts as one search:** a request that opts in, comes from a signed-in session (user id from the server session, never the body), and gets a 200 (fresh or cached, partial source failures included). 400/429/503 responses write nothing. The recorded `query` is the first query, whitespace-collapsed and trimmed (Results sends exactly one: the shopper's text). `attributes` is `{}` until extraction (#15/#16) supplies them.
5. **Dedupe:** one row per (user, query). A repeat moves the existing row to the top (`createdAt` = now) instead of adding a row. This makes a page refresh, Retry, "Back to results" and the second (aborted) request of dev Strict Mode idempotent. Enforced by a new `@@unique([userId, query])` (migration created with `prisma migrate dev` on the local test DB; `SearchHistory` has never been written, so the expand is safe). Matching is case-sensitive.
6. **Pruning is atomic:** in one interactive transaction, lock the user's row (a Prisma `update` of `User.updatedAt`, which serializes concurrent history writes per user), upsert the search, then delete every row of that user outside the newest 10 by (`createdAt` desc, `id` desc).
7. A history write failure is logged without the query text and never fails the search.
8. No history UI in this PR (no design exists; the Search page #16 can show it).

## Contracts

- `PATCH /api/me/weights` body `{ price, quality, popularity }`: integers 0–100 (Zod `weightsSchema` in `src/lib/ranking/weights.ts`, also used to parse the stored JSON and Compare's `w=`). 200 `{ weights }`; 400 `{ error }` for non-JSON or invalid weights; 401 `{ error }` without a session.
- `GET /api/history` → 200 `{ searches: [{ id, query, attributes, createdAt }] }`, at most 10, `createdAt` desc then `id` desc, only the session user's rows; 401 `{ error }` without a session.
- `POST /api/search` body gains optional `recordHistory: boolean` (default false). Response unchanged.

## Files

- `src/lib/ranking/weights.ts` (+test): `weightsSchema`, `parseWeights(unknown)`.
- `src/lib/auth/api-session.ts`: `sessionUserId()` for route handlers (no redirect).
- `src/lib/db/user-weights.ts`, `src/lib/db/search-history.ts` (+ Postgres tests, skipped unless `DATABASE_URL` ends in `_test`).
- `src/app/api/me/weights/{route,handler,schema}.ts` (+test), `src/app/api/history/{route,handler}.ts` (+test).
- `src/app/api/search/{schema,handler,route}.ts`, `src/lib/search/client.ts`, `src/app/results/use-search.ts`: opt-in flag.
- `src/app/results/{page,ResultsView,PrioritiesPanel,results-params}.tsx/ts`, new `save-weights.ts`: initial weights and save button.
- `src/lib/compare/compare-params.ts`, `src/app/compare/{page,CompareView}.tsx`: `w=` on Back to results.
- `prisma/schema.prisma` + generated migration; `docs/architecture.md` (unique key, `recordHistory`).

## TDD order

Each cycle: `[red]` commit with the failing output in the body → `[green]` → `[refactor]` only if it improves the code.

1. `weightsSchema` / `parseWeights`.
2. `resolveInitialWeights`, `weightsFromParam`, `resultsHref` with `w=`.
3. PATCH weights handler (fakes): 401, 400, 200 saves for the session user only.
4. GET history handler (fakes): 401, 200 shape.
5. Postgres: weights save/load; history upsert, dedupe, 11th search leaves the newest 10, per-user isolation, concurrent duplicates.
6. Search handler records only on opt-in + session + 200; client sends the flag; Compare does not.
7. Results UI: initial weights, save button for signed-in only, status messages.

## Verification

- Gates: lint, format:check, typecheck, `test:coverage` with `DATABASE_URL` on local Docker `postgres:16` `dealpilot_test` (port 54421), `npm audit --audit-level=high`, build.
- Real route: production build with the #19 SerpApi fixture preload, dev magic-link sign-in in Playwright MCP (`unrouteAll` first): save weights, leave Results, return → restored; normal, cached, refresh, Compare load/refresh → history rows checked in Postgres.
- Independent `feature-reviewer` review and follow-up; evidence in `docs/evidence/21-weights-history.md`; rubric rows.
