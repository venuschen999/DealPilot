# #27 Security headers, production email and account deletion

## Scope

Issue #27 acceptance criteria:

1. CSP and X-Frame-Options headers in `next.config.ts`.
2. Magic links are emailed through Resend in production.
3. Users can delete their account and all their data.

Sources: PRD Non-functional requirements (Security: CSP; Privacy: "users can delete their account"), CLAUDE.md Security (A02/A05 headers in `next.config`, A07).

## Explore findings

- `next.config.ts` sets no headers.
- `cacheComponents` and `partialPrefetching` are on. The Next 16 CSP guide (`node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`) says nonce-based CSP needs every page rendered dynamically and is incompatible with partial prerendering. Its "Without Nonces" section sets a static CSP in `next.config` with `script-src 'self' 'unsafe-inline'`.
- **AC2 is already done (#8).** `src/lib/auth/magic-link-email.ts` sends through Resend whenever `NODE_ENV=production`. It refuses to send without `AUTH_RESEND_KEY` / `EMAIL_FROM` and never logs the link in production. Tests in `magic-link-email.test.ts`: "sends through Resend in production and never logs the link", "refuses to send in production without an API key or sender", "reports a provider failure without leaking the API key". The README env table already lists both variables. Nothing to build; the PR links this evidence.
- Every user relation in `schema.prisma` (Account, Session, WishlistItem, SearchHistory, MatchFlag) cascades on user delete. Two kinds of data are not linked to the user by a foreign key:
  - `VerificationToken` rows, keyed by email.
  - `RateLimit` rows, keyed by `user:<id>`, `explain:user:<id>` and `extract:user:<id>`.
- `createAuthAdapter.deleteSession` already treats a missing session row as success. So `signOut()` after the user row (and its sessions) is deleted still clears the cookie.
- There is no account page and DESIGN.md has no spec for one.

## Decisions

- **CSP: static, in `next.config.ts`.** It is built by a pure helper `src/lib/security/headers.ts`, so it can be unit-tested. Directives:
  - `default-src 'self'`
  - `script-src 'self' 'unsafe-inline'`, plus `'unsafe-eval'` in development only (React dev tooling)
  - `style-src 'self' 'unsafe-inline'` (Next inline styles)
  - `img-src 'self' data: blob: https:`: provider image hosts are arbitrary https URLs (listing images are `unoptimized`). `listingSchema` already requires https.
  - `font-src 'self'` (next/font self-hosts)
  - `connect-src 'self'`, plus `ws:` in development (HMR)
  - `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`
  - `form-action 'self' https://accounts.google.com`: Chrome applies form-action to the redirect after the Google sign-in form posts.
  - `upgrade-insecure-requests` in production only.
- **Trade-off:** `'unsafe-inline'` scripts are the price of keeping prerendering. XSS defence still rests on React escaping, no `dangerouslySetInnerHTML`, and Zod on inputs. Revisit with experimental SRI (hash-based CSP) when it is stable.
- **Other headers:**
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains`, production only
- **Account deletion:**
  - `deleteAccount(db, userId)` in `src/lib/db/account.ts` runs one transaction. It deletes the user (which cascades to sessions, accounts, wishlist, history and flags), their `VerificationToken` rows, and `RateLimit` rows whose key ends in `user:<id>`.
  - `ListingOverride.createdBy` and `SourceConfig.updatedBy` are admin audit strings and are kept.
  - Server action `deleteAccountAction`: `requireUser("/account")`, then `deleteAccount`, then `signOut({ redirect: false })`; the browser then leaves with `location.replace("/account-deleted")` (see Findings).
- **UI:**
  - `/account` (protected, also in proxy-rules): your email and a "Delete account" section that says what is removed.
  - The button opens a confirm dialog: "Delete your account?", the list, **Delete account** (submits the form) and **Cancel**.
  - `/account-deleted` (outside the protected `/account/` prefix, since the user is signed out by then) is a static confirmation with "Start a new search".
  - The header avatar becomes a link to `/account` (`aria-label="Account: {email}"`).

## TDD cycles

| #   | AC  | Red test                                                                                                                                                             | Green                                          |
| --- | --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 1   | AC1 | `src/lib/security/headers.test.ts` (directives, dev vs prod) and `next.config.test.ts` (`headers()` applies them to every path)                                      | `securityHeaders()`, `next.config.ts`          |
| 2   | AC3 | `src/lib/db/account.test.ts` (test DB): deletes the user and every related row, tokens and rate-limit rows; another user untouched                                   | `deleteAccount()`                              |
| 3   | AC3 | `src/app/account/actions.test.ts` (mocks): guard, then delete, then sign out; `DeleteAccount.test.tsx`: dialog copy, cancel, confirm submits; proxy-rules `/account` | action, `/account`, `/account-deleted`, header |

## Done checklist

- [x] Tests named `#27 AC…`
- [x] Gate plus coverage with the test DB; `npm audit --audit-level=high`
- [x] Browser check: headers present and no CSP violations in the console on Search, Results, sign-in
- [x] README: no new env vars; architecture.md notes the account deletion action
- [x] Findings section added

## Findings

The browser check ran against a production build (`next build && next start`), because the local dev server is still blocked by the stale Turbopack cache (see #20). The account flow used a throwaway user and session seeded in the local dev database and deleted by the flow itself.

- **Headers.** Production sends:
  - the production CSP (no `'unsafe-eval'`, with `upgrade-insecure-requests`)
  - `X-Frame-Options: DENY`, `nosniff`, the referrer policy, the permissions policy and HSTS

  Development sends the dev CSP (`'unsafe-eval'`, `ws:`) and no HSTS.

- **No CSP violations.** None appeared in the console on Search, sign-in or Results (mocked search). Results hydrates and the compare toggle works.
- **Enforcement.** A cross-origin page that frames the app gets Chrome's blocked-frame error (`frame-ancestors 'none'`). An injected `<object>` is reported as an `object-src` violation. Checking `eval` from automation is inconclusive, because DevTools evaluation bypasses CSP. The header itself has no `'unsafe-eval'`.
- **Account deletion.**
  - `/account` (390 and 1440 px), the dialog copy, and the confirmation all work. The user's User, Session and SearchHistory rows were deleted, the session cookie was cleared, the header shows Sign in, and `/account` then redirects to sign-in.
- **Found and fixed during the check.**
  - With a server-side `signOut({ redirectTo })`, the page had two `<main>` elements. `cacheComponents` keeps the previous `/account` route, with the deleted account's email, hidden in the page for Back.
  - The action now signs out without redirecting, and the client leaves with `location.replace("/account-deleted")`. After that there is one `<main>`, no email in the page, and Back goes to `/`. There are red and green tests, plus an error message if deletion fails.
- **Previews.** The Vercel preview toolbar (`vercel.live`) is not in the CSP, so it may be blocked on previews. That is acceptable: it is not part of the app.

### Independent review (feature-reviewer, at `5e3ecdb`): approve with nits

1. **Low, fixed.** A `signOut` failure after a successful delete showed "Couldn't delete your account". The action now logs it and returns: the data and the session row are already gone.
2. **Low, fixed.** Cancel and Escape could close the dialog while the delete was running. That could hide a failure, or look like a cancel just before the page left anyway. The dialog now stays locked while deleting. It uses `onSubmit` rather than a form action, because React 19 defers state set inside an action until the action ends.
3. **Low, fixed.** The `dp-signin-email` cookie, which remembers the address for the sign-in page for 24 hours, outlived the account. The action now deletes it. The browser re-check confirmed both it and the session cookie are cleared.
4. **Low, accepted.** No test asserts that `/account/page.tsx` itself calls `requireUser`. The guard is present in the code and covered by the proxy rule and the action test. A page-level check belongs with the Playwright E2E suite (#25).
