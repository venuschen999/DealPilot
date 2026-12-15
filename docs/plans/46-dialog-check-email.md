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
  - **Signed in:** "You're signed in" (`role="status"`). The tab then loads `callbackUrl` with a full-page navigation. Results completes the pending save or report and shows its existing "Signed in as…" banner, and the header switches to the signed-in nav.
- **Polling (`useSignedInPoll`):**
  - Runs while the dialog is in the sent state.
  - Fetches `/api/auth/session` every 3 s with `cache: "no-store"`. A JSON body with `user` counts as signed in.
  - Network errors and non-JSON responses are ignored, and polling stops on unmount.
  - The magic-link tab sets the shared session cookie, so this tab's request carries it.
- Google sign-in is unchanged: it redirects away and back.

## TDD cycles

| #   | Area          | Red test                                                                                                                              | Green                                |
| --- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 1   | Server action | `src/app/sign-in/actions.test.ts`: sent with the normalized email and cookie; invalid email error; AuthError error; never redirects   | `sendSignInLink`, `requestLink`      |
| 2   | Poll hook     | `src/lib/auth/use-signed-in-poll.test.tsx`: polls while active, fires once on a user, ignores null/errors, stops when inactive        | `src/lib/auth/use-signed-in-poll.ts` |
| 3   | Dialog        | `src/components/SignInDialog.test.tsx`: sent state with the address; different email; inline error; signed in → status and navigation | `SignInDialog`                       |

## Checks

- Gate, coverage and audit.
- Browser check:
  1. As a guest on Results (fixture search), tap the heart, then enter an email in the dialog.
  2. Confirm the dialog shows "Check your email".
  3. Open the dev-console magic link in a second tab.
  4. Confirm the first tab switches to signed in and the item is saved.
