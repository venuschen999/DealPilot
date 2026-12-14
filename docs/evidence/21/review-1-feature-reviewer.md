# #21 review 1: feature-reviewer @ 64da02e

Independent `feature-reviewer` agent (read-only), given the diff, the plan and the ACs, not the author's conclusions.

**Decision: APPROVE WITH NITS.** No Critical, High or Medium findings.

1. **[Low]** `src/app/api/search/handler.ts`: `getUserId().catch(() => null)` swallowed a session-lookup failure silently (on `main` it was logged inside `checkRateLimit`). → **Fixed** in `034ab7f` [red] / `7b32c94` [green]: logged as `session lookup failed`, search continues on the guest path, no history written.
2. **[Nit]** `recordSearch` locks the user row by bumping `User.updatedAt`, so `updatedAt` also means "last recorded search". Reviewer confirmed it cannot deadlock with wishlist/flag inserts (KEY SHARE vs. non-key update). → **Documented** in `prisma/schema.prisma` (`b87e08e`).
3. **[Nit]** Signed-in Results waits for one extra DB read (saved weights) before streaming. → Accepted; a DB failure falls back to the defaults.
4. **[Nit]** `weightsSchema` accepts any whole number 0–100, not only multiples of 5. → Left as is: same rule as Compare's existing `w=`; follow-up if the team wants step-5 only.

Reviewer checks: auth from the session only (forged `userId` body → 400; `?userId=` ignored), Zod on all inputs, atomic prune (Postgres: 11 → 10, repeat moves to top, 3 concurrent duplicates → 1 row, 15 concurrent → 10), migration backward compatible and generated, button accessible (real button, 44 px, `role="status"`), E2E PR #35 unaffected (its `/api/search` mock ignores the body; Back to results test does not assert the URL). Commands: lint, format:check, typecheck, `npm test` (509 passed, 14 skipped without DB), DB tests 21/21, coverage 523/523 at 96.99% statements.
