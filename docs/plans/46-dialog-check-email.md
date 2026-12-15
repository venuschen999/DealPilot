# #46 Sign-in dialog: in-place "Check your email"

## Scope

Issue #46 (US-8 AC4, DESIGN §4.2 guest sign-in dialog), a follow-up to #20:

- After **Email me a sign-in link** in the dialog, the dialog shows "Check your email", the address and "Use a different email".
- The original tab polls the session. Once the link is used, it shows "You're signed in" and completes the pending action (`save=`, `report=`).

## Explore findings

- `SignInDialog` (`src/components/SignInDialog.tsx`) posts the email form to `emailSignIn`. That server action redirects to `/sign-in?sent=1&callbackUrl=…`, so the shopper leaves Results.
- The `callbackUrl` already encodes the pending action:
  - `callbackWithPending("save", …)` in ResultsView;
  - `callbackWithPendingReport` in ReportMatch.
  - Results finishes either action when it loads with that URL and a session.
- `/sign-in` has a "Check your email" card and a "You're signed in" card (`SignInCard.tsx`). The address is remembered in the `dp-signin-email` cookie, not the URL.
- Auth.js serves `GET /api/auth/session`, which returns the session JSON or `null`. It is same-origin, so the CSP's `connect-src 'self'` allows it.

## Decisions

- **New server action `sendSignInLink(prev, formData)`** for `useActionState`. It returns `{ status: "sent", email }` or `{ status: "error", message }` and never redirects.
  - It shares validation and the `dp-signin-email` cookie with `emailSignIn` through a `requestLink()` helper.
  - The `/sign-in` page keeps using `emailSignIn` unchanged.
- **Dialog states:**
  - **Form:** as today. A validation error shows inline (`role="alert"`) and keeps the dialog open.
  - **Sent:** "Check your email", "We sent a sign-in link to {email}. Open it in any tab and we'll finish here." Then **Use a different email** returns to the form, and **Not now** closes the dialog.
  - **Signed in** (changed after review, follows DESIGN §4.8 / screen 00b): "You're signed in", the email, **Continue to results** and "You can also close this tab." The magic-link tab has already run the pending action. Continue loads `callbackUrl` without `save=`/`report=`, passed through `safeCallbackUrl`, so the action never runs twice.
  - Focus moves to the new heading after each step, and to the email field after "Use a different email". A single `role="status"` region stays mounted and announces each step.
- **Polling (`useSignedInPoll`):**
  - Runs while the dialog is in the sent state.
  - Fetches `/api/auth/session` every 3 s with `cache: "no-store"`. A JSON body with `user` counts as signed in.
  - Network errors and non-JSON responses are ignored, and polling stops on unmount.
  - The magic-link tab sets the shared session cookie, so this tab's request carries it.
- Google sign-in is unchanged: it redirects away and back.

## TDD cycles

| #   | Area          | Red test                                                                                                                                                | Green                                |
| --- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 1   | Server action | `src/app/sign-in/actions.test.ts`: sent with the normalized email and cookie; invalid email error; AuthError error; never redirects                     | `sendSignInLink`, `requestLink`      |
| 2   | Poll hook     | `src/lib/auth/use-signed-in-poll.test.tsx`: polls while active, fires once on a user, ignores null/errors, stops when inactive                          | `src/lib/auth/use-signed-in-poll.ts` |
| 3   | Dialog        | `src/components/SignInDialog.test.tsx`: sent state with the address; different email; inline error; signed in → status and navigation                   | `SignInDialog`                       |
| 4   | Error URL     | `actions.test.ts`: Auth.js reports a failed send by resolving with `/sign-in?error=EmailSignin`; both actions treat it as an error                      | `errorCode()` in `actions.ts`        |
| 5   | Review fixes  | Signed-in card waits for Continue; Continue drops the pending action and never leaves the site; focus; persistent status region; `withoutPendingAction` | `SignInDialog`, `callback-url.ts`    |

## Checks

- Gate, coverage and audit.
- Browser check:
  1. As a guest on Results (fixture search), tap the heart, then enter an email in the dialog.
  2. Confirm the dialog shows "Check your email".
  3. Open the dev-console magic link in a second tab.
  4. Confirm the first tab switches to signed in and the item is saved.

## Results

- Gate passes: lint (0 errors), format, typecheck, and 1016 tests. Coverage (with the test database) passes both thresholds. `npm audit --audit-level=high` exits 0; only 3 moderate findings, in Stryker's minimatch, with no fix available.
- **Bug found in the browser check.** With `redirect: false`, Auth.js doesn't throw when the email send fails. It resolves with its error page URL (`/sign-in?error=EmailSignin`). Both the dialog and `/sign-in` reported such a failure as "sent". Fixed in cycle 4, and checked on a production build: "We couldn't send the link. Try again."
- **End-to-end check on the dev server, before the review:**
  - A guest tapped the heart, sent the link, and opened the dev-console link in a second tab.
  - The first tab signed in and saved the item.
  - The database had exactly one wishlist row.
- **After the review fixes:**
  - After sending, focus is on "Check your email" and the status region reads "We sent a sign-in link to …".
  - Once the link is opened, the original tab shows the "You're signed in" card. Focus is on its heading, and the URL is unchanged, with no `save=`.
  - **Continue to results** loads `/results?q=…&budget=200` signed in and doesn't repeat the action.

## Review (feature-reviewer, request changes → fixed)

| Finding                                                                                                                             | Severity | Outcome                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------- |
| Original tab reloaded `callbackUrl` with `save=`/`report=`, so the action ran in both tabs (and the header could count +1 too many) | Medium   | Fixed: DESIGN §4.8 card with Continue, which drops the pending action (cycle 5)                                |
| Focus lost when the step changes; live regions mounted already filled                                                               | Medium   | Fixed: heading/input focus, one persistent status region (cycle 5)                                             |
| Magic-link sends not rate limited (pre-existing)                                                                                    | Medium   | Follow-up #56                                                                                                  |
| Closing after "sent" loses the state; poll overlap and background throttling; duplicate +1 on an already-saved item                 | Low      | Follow-up #57                                                                                                  |
| Client-side `callbackUrl` not sanitized                                                                                             | Low      | Fixed: `safeCallbackUrl` before `leave` (cycle 5)                                                              |
| Copy differs from DESIGN (§4.8 signed-in card)                                                                                      | Low      | Fixed for the signed-in card. The "Check your email" text stays generic because the dialog also serves reports |
| Untested unmount-mid-fetch path                                                                                                     | Low      | Follow-up #57                                                                                                  |
