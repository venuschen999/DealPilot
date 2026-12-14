# Evidence: #38 magic-link sign-in fails with error=Configuration after sign-out

Branch `fix/38-signout-signin`, cut from `origin/main` at `847d728`. Red `a6016de`, green `ea96597`. Date 2026-12-14.

Reported in PR #36 (`docs/evidence/22-listing-flags.md`, "Bug found, not #22's"). Sign-in comes from #8.

## Setup

- `next dev` on `http://localhost:3000` (plain HTTP, so Auth.js uses the unprefixed `authjs.session-token`, not `__Secure-`).
- Throwaway `postgres:16` container on `127.0.0.1:54338`, database `dealpilot_test`, created with `prisma migrate deploy`. No hosted database was used.
- Env vars set inline: a local `DATABASE_URL` and a fresh random `AUTH_SECRET`. `.env` was not read.
- Development email transport: magic links are printed to the dev server log. Test account `shopper-38@example.test`.
- Playwright MCP (Chromium), **one browser context** for each sequence. Cookie values, tokens and links are redacted below and appear in no committed file.
- Installed versions: `next-auth` 5.0.0-beta.32, `@auth/core` 0.41.3, `@auth/prisma-adapter` 2.11.3, `next` 16.4.6.

## Reproduction on `main` (before the fix)

| Step                                                                                                                    | Result                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Magic link #1                                                                                                           | Signed in. Cookie `authjs.session-token`: `Path=/`, `Domain=localhost`, `HttpOnly`, `SameSite=Lax`, not `Secure`. 1 `Session` row                                 |
| Header **Sign out** (1440 px)                                                                                           | The server-action response sent `Set-Cookie: authjs.session-token=; Path=/; Max-Age=0; HttpOnly; SameSite=lax`. The cookie left the context. **0** `Session` rows |
| Magic link #2, same context                                                                                             | **Signed in.** No error                                                                                                                                           |
| Sign in and sign out again at 390 px                                                                                    | The cookie was cleared and the row deleted                                                                                                                        |
| Stale cookie: signed in, then the `Session` row deleted in `psql` while the browser kept its cookie, then magic link #3 | **`/sign-in?error=Configuration`**                                                                                                                                |

Server log for the failure (paths shortened; matches PR #36's report):

```
[auth][error] AdapterError: Read more at https://errors.authjs.dev#adaptererror
[auth][cause]: PrismaClientKnownRequestError:
Invalid `(sessionToken)=>p.session.delete()` invocation
No record was found for a delete.
    at async handleLoginOrRegister (@auth/core …)
    at async Module.callback (@auth/core …)
```

**Findings:**

- On `main`, sign-out deletes the row **and** clears the cookie with the right name, path and domain. "The cookie stays after sign-out" did **not** reproduce in four attempts (desktop and 390 px). #36 does not change sign-out code (`git diff origin/main...origin/feat/22-listing-flags` touches only `guards.ts` in `src/lib/auth`). Why its browser still held a cookie is unconfirmed. During that run the DB container was stopped and restarted, which could leave a cookie with no row.
- The failure itself reproduces whenever the browser holds a session cookie whose row is gone.

## Root cause

In the email callback, `@auth/core` `handleLoginOrRegister` (`lib/actions/callback/handle-login.js`) looks up the session named by the request's cookie. If that session does not belong to the signing-in user, it calls `adapter.deleteSession(cookieToken)` to "switch accounts". A stale cookie resolves to no user, so the delete always runs. `@auth/prisma-adapter`'s `deleteSession` is `prisma.session.delete(...)`, which throws `P2025` for a missing row. Auth.js wraps that as `AdapterError`, and the sign-in page shows `error=Configuration`.

Anything that leaves a cookie without its row triggers it: a session expired and cleaned up, a database reset, a deleted session or user, or a sign-out whose cookie did not reach the browser.

## Fix

`src/lib/auth/adapter.ts` `createAuthAdapter(prisma)` is `PrismaAdapter(prisma)` with a `deleteSession` that returns `null` when Prisma reports `P2025`. Auth.js's `Adapter.deleteSession` type allows `null`. Every other error is rethrown, so a real database outage still surfaces. `src/auth.ts` uses it. No new dependency, and `node_modules` is not patched.

## Red / green

- Red `a6016de` (`src/lib/auth/adapter.test.ts`, with `createAuthAdapter` as a pass-through to `PrismaAdapter`): `1 failed | 2 passed`. `deleteSession` rejected with `PrismaClientKnownRequestError { code: 'P2025' }` instead of resolving `null`.
- Green `ea96597`: `src/lib/auth` has 6 files and 57 tests, all passing.

## Browser check after the fix (same context throughout)

| Step                                                                 | Result                                                                                                                       |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Magic link → signed in                                               | Pass                                                                                                                         |
| Sign out                                                             | `Set-Cookie: authjs.session-token=; Path=/; Max-Age=0` and the cookie left the context. 0 `Session` rows. No `[auth][error]` |
| Fresh magic link → signed in                                         | Pass ("Signed in as shopper-38@example.test")                                                                                |
| Stale cookie (row deleted in `psql`, cookie kept) → fresh magic link | **Pass: signed in**, no `[auth][error]`. 1 new `Session` row                                                                 |

## Gates (HEAD `ea96597`)

| Command                        | Result                                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `npm run lint`                 | exit 0                                                                                                   |
| `npm run format:check`         | All matched files use Prettier code style                                                                |
| `npm run typecheck`            | exit 0                                                                                                   |
| `npm test`                     | 17 files, 287 passed                                                                                     |
| `npm run test:coverage`        | 287 passed; All files 95.13% statements, 95.13% branches, 98.03% functions, 96.48% lines; thresholds met |
| `npm audit --audit-level=high` | found 0 vulnerabilities                                                                                  |

## AI disclosure

Investigation, reproduction, tests, fix and this evidence were produced by Claude Code (Claude Opus 5.5) in a session started from the #19 session, under the user's direction.
