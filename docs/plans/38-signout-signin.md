# Plan: #38 fix(auth): magic-link sign-in fails with error=Configuration after sign-out

## Context

Found during #22's browser checks (PR #36, `docs/evidence/22-listing-flags.md`). Sign-in came from #8. After sign-out, the next magic-link sign-in in the same browser lands on `/sign-in?error=Configuration`. The server log shows an Auth.js `AdapterError` from `deleteSession` ("No record was found for a delete"). PRD US-8 says "Signing out clears the session."

## Explore findings (installed versions)

- `next-auth` 5.0.0-beta.32, `@auth/core` 0.41.3, `@auth/prisma-adapter` 2.11.3, `next` 16.4.6.
- `src/auth.ts` uses database sessions with `PrismaAdapter(prisma)`. `src/app/actions/auth.ts` calls `signOut({ redirectTo: "/" })` from a server action.
- `@auth/core/lib/actions/signout.js` deletes the row through the adapter, then pushes `sessionStore.clean()` (the cookie with an empty value and `maxAge: 0`). `next-auth/lib/actions.js` copies those cookies into `cookies()` before it redirects. So sign-out should clear the cookie. That is what needs confirming in the browser.
- `@auth/core/lib/actions/callback/handle-login.js` (email branch): when the request carries a session cookie that does not resolve to the signing-in user, it calls `deleteSession(cookieToken)` to "switch accounts". If the cookie is stale (its row is gone), `user` is `null`, so this always runs.
- `@auth/prisma-adapter` `deleteSession` is `prisma.session.delete(...)`, which throws `P2025` when the row is missing. Auth.js wraps that as `AdapterError`, and the sign-in page shows `error=Configuration`.
- **Hypothesis:** any stale session cookie breaks the next email sign-in. Possible sources: a cookie that sign-out failed to clear (the reported case), an expired session cleaned up server-side, or a deleted user or session. The reproduction must show which of these happens here.

## Steps

1. Reproduce in one Playwright browser context against `next dev` (http://localhost) with a throwaway `postgres:16` container and a `dealpilot_test` database (`prisma migrate deploy`). Check:
   - whether sign-out deletes the `Session` row;
   - the sign-out response's `Set-Cookie`: name, path, domain, `Max-Age`/`Expires`, and whether the cookie is still in the context afterwards;
   - where the second sign-in fails, from the server log.
     Then force the stale-cookie case on purpose (delete the row while the cookie stays) to confirm the `deleteSession` path on its own.
2. `[red]`: `src/lib/auth/adapter.test.ts`. A wrapped adapter's `deleteSession` resolves `null` when Prisma reports the row missing (`P2025`), and rethrows any other error. Commit with the real failure output.
3. `[green]`: `src/lib/auth/adapter.ts` exports `createAuthAdapter(prisma)`, which is `PrismaAdapter(prisma)` with a `deleteSession` that treats an already-deleted row as success. `src/auth.ts` uses it. No new dependency. Auth.js's `Adapter.deleteSession` contract allows `null`/`undefined`.
4. If the browser shows that sign-out really leaves the cookie, fix that too, with its own red/green.
5. Gates: lint, format:check, typecheck, test, test:coverage, audit. Repeat the browser flow. Evidence goes in `docs/evidence/38-signout-signin.md`.

## Decisions

- Fix in our adapter wrapper, not by patching `node_modules`. It is the smallest change consistent with Auth.js's adapter contract, and it makes sign-in robust to every stale-cookie source, not just sign-out.
- Only `P2025` is swallowed. Other database errors still surface, so a real outage is not hidden.
- Sign-out behavior is unchanged: the row is still deleted and the cookie still cleared. Swallowing `P2025` also makes a repeated sign-out with a stale cookie quiet; today that only logs a `SignOutError`.
- No secrets, cookie values or magic links go in the evidence (redacted).
