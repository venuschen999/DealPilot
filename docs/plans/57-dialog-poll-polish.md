# #57 Sign-in dialog polish: poll after close, sturdier poll, duplicate +1

Low findings from the #46 review.

## Changes

1. **Reopened dialog knows you signed in.**
   - The session poll now runs whenever the sign-in dialog is open, not only after "Check your email". It checks once right away, then every 3 s.
   - It reports the session's email, so a dialog reopened after the link was opened in another tab goes straight to "You're signed in as …". That avoids an empty form and a second email.
   - Closing the dialog still stops polling: nothing runs in the background for a guest who isn't signing in.
2. **Sturdier poll** (`src/lib/auth/use-signed-in-poll.ts`):
   - a `setTimeout` chain, so a slow response never overlaps the next check;
   - an `AbortController` cancels the in-flight fetch on unmount;
   - `visibilitychange` (to visible) and `focus` trigger an immediate check, because Chrome throttles timers in hidden tabs;
   - polling stops after 24 hours, when the link has expired anyway.
3. **No +1 for a duplicate save.**
   - `saveToWishlist` returns `created` (201 vs 200).
   - `useWishlist` announces +1 only when the item was created. The heart still shows saved either way.
4. **Test gap.** Unmounting while a session fetch is in flight never calls back.

## TDD cycles

| #   | Red test                                                                                                                                                                                                                                         | Green         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- |
| 1   | `use-signed-in-poll.test.tsx`: the first check is immediate; the callback gets the email; no overlapping fetches with a slow response; unmount aborts the in-flight fetch and never calls back; focus/visible re-check at once; stops after 24 h | hook rewrite  |
| 2   | `SignInDialog.test.tsx`: opening the dialog with a session already present shows "You're signed in" with that email; polling starts on open                                                                                                      | dialog wiring |
| 3   | `client.test.ts`: 201 → `created: true`, 200 → `created: false`. `use-wishlist` test: a duplicate save doesn't announce +1                                                                                                                       | client + hook |

## Checks

- Gate, coverage, audit.
- Browser check:
  - Send a link from the dialog and close it.
  - Open the link in another tab.
  - Tap the heart again: the dialog says "You're signed in".
  - Header count after a duplicate save stays right.
