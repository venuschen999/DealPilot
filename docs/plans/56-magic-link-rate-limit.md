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
