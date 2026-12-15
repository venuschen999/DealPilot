# #56 Rate-limit magic-link sends per IP and per email

## Scope

Issue #56 was found by the #46 review. Magic-link sends have no throttle in any of their three entry points:

- `requestLink` (used by `emailSignIn` on `/sign-in`);
- the dialog's `sendSignInLink`;
- Auth.js's `POST /api/auth/signin/resend`.

Anyone can script sends to any address, which means email bombing and Resend cost (OWASP A04/A07).

**Acceptance criteria**

- The 6th link request for one email within the window sends no email and shows the generic message.
- An IP over its limit is refused the same way.
- Integration tests use the test database.

## Decisions

- **Limits per fixed 10-minute window** (the same windows as search): 5 per email and 20 per IP.
  - The existing `RateLimiter` gains a configurable `max`: `decide`, `createMemoryRateLimiter(max)` and `createPrismaRateLimiter(db, max)`, defaulting to the search limit.
  - The limiter keeps failing open (logged), as for search.
- **Keys:**
  - `link-email:<sha256(lowercased email), 32 hex>`, so no raw address is stored in `RateLimit`.
  - `link-ip:<client ip>`, using the same client-IP rule as search (now exported).
  - Both counters are hit on every request.
- **Same response either way.** When throttled, no email is sent and the request still looks like a success:
  - the `/sign-in` page goes to `sent=1`;
  - the dialog shows "Check your email";
  - the Auth.js route answers with Auth.js's own verify-request redirect.

  This doesn't reveal which addresses are being targeted. The server logs "magic link throttled" without the address.

- **Wiring:**
  - `src/lib/auth/link-throttle.ts` holds the production limiters (Prisma) and exports `mayEmailLink(email, headers)`.
  - The pure decision lives in `src/lib/auth/link-rate-limit.ts`.
  - `requestLink` checks it after validation, before `sendLink`.
  - `src/app/api/auth/[...nextauth]/route.ts` wraps `POST` for `/signin/resend` only. It reads `email` from a clone of the form body; everything else is passed through untouched.

## TDD cycles

| #   | Red test                                                                                                                                                                             | Green                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| 1   | `rate-limit.test.ts`: a custom max is honoured by `decide` and the memory limiter                                                                                                    | `rate-limit.ts`           |
| 2   | `link-rate-limit.test.ts`: keys hash and lowercase the email and never contain it; the 6th send for one email is refused; the 21st from one IP is refused; a broken store fails open | `link-rate-limit.ts`      |
| 3   | `actions.test.ts`: a throttled request sends nothing but answers like a sent one (`/sign-in` → `sent=1`, dialog → sent)                                                              | `requestLink`             |
| 4   | `route.test.ts`: a throttled `POST /signin/resend` gets the verify-request redirect without calling Auth.js; other POSTs pass through                                                | route wrapper             |
| 5   | `prisma-stores.test.ts` (test database): the Prisma limiter honours a custom max                                                                                                     | `createPrismaRateLimiter` |

## Checks

- Gate, coverage, audit.
- Browser check on the dev server: send 6 links for one address from the dialog. The console prints 5 links, the 6th still shows "Check your email", and the log says "magic link throttled".

## Results

**Design changed after review.** The first version throttled in two places: in `requestLink`, and in a wrapper in front of Auth.js's `POST /api/auth/signin/resend`. The review showed the wrapper could be bypassed and could give the throttle away. The single check now lives in the Resend provider's `sendVerificationRequest`, via `withLinkThrottle` in `src/lib/auth/throttled-send.ts`.

Auth.js calls that hook:

- for every send: its own route (form or JSON) and our server actions;
- only after its CSRF check;
- with the address it has already normalised (NFKC, comma suffix dropped).

Every response around the hook stays Auth.js's own. The wrapper and the `requestLink` check were removed so a send is counted once. Auth.js's server-action `signIn` forwards the incoming request headers, so the per-IP key works on both paths.

**Gate.** Lint, format, typecheck and all 1133 tests pass, DB integration included. Coverage 98%. `npm audit --audit-level=high` reports no high or critical issues.

**Browser check** (dev server, port 3001):

First version:

- 6 form sends produced 5 links and 1 throttle.
- Found that the throttled route redirected to `/sign-in` while a real send redirects to `/api/auth/verify-request`. Fixed (a4f6860 → d652161); the later redesign removed that code.

Final version, all for one address in one window:

| Request                     | Result                                     |
| --------------------------- | ------------------------------------------ |
| 3 form sends + 2 JSON sends | 5 links                                    |
| Missing CSRF token          | Auth.js's `MissingCSRF` error, not counted |
| `address,1` (6th)           | Throttled; same verify-request redirect    |
| JSON (7th)                  | Throttled; same verify-request redirect    |

The counter rows read 7, one per valid request. Afterwards, the dev log (it holds tokens) was deleted, along with the seeded `RateLimit` and `VerificationToken` rows.

## Review (feature-reviewer, request changes → addressed)

| #   | Finding                                                                                      | Outcome                                                                                               |
| --- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | High: a JSON body skipped the route throttle                                                 | Fixed by moving the check into `sendVerificationRequest` (dd0ade6 → 177a00e); verified in the browser |
| 2   | Medium: our key didn't match Auth.js's normalisation (NFKC, comma suffix)                    | Fixed: the hook gets Auth.js's normalised address; comma variant verified throttled                   |
| 3   | Medium: the throttled response differed (CSRF order, `X-Auth-Return-Redirect` JSON, cookies) | Fixed: the response is always Auth.js's own                                                           |
| 4   | Low: invalid requests counted toward a victim's limit                                        | Fixed: counting happens after CSRF and validation (no-CSRF request verified not counted)              |
| 5   | Low: client IP from spoofable headers off Vercel (pre-existing)                              | Follow-up #64                                                                                         |
| 6   | Low: test gaps                                                                               | Hook unit-tested. Normalisation and CSRF behaviour belong to Auth.js and were verified in the browser |
| 7   | Nit: `+` tags count as separate addresses                                                    | Accepted: matches Auth.js; the per-IP limit backs it up                                               |
