# #68 Wishlist state after a same-mount re-render; dialog Continue label on Compare

Low findings from the #57 review.

## Changes

1. **Resync with the server's saved map.**
   - `useWishlist` seeds `saved` (url → item id) and the header's `counted` set once, from `initial`.
   - If ResultsView or CompareView stays mounted while the server renders a new saved map, `WishlistNavLink` resets to the new server count (`useLiveCount`), but the hook would keep the old state.
   - Fix: when the content of `initial` changes, compared by content (url → id entries) rather than by reference, re-seed both from it. This is the same "new server data resets" rule the header uses.
2. **Continue label.**
   - The label comes from the page the dialog returns to: `continueLabel(callbackUrl)` gives "Continue to results" for `/results`, "Continue to compare" for `/compare`, and "Continue" for anything else. This avoids a prop on every page that opens the dialog.
   - The label is used only after a link sent from the dialog; the found-on-open case already says "Continue".

## TDD cycles

| #   | Red test                                                                                                                                                                                                            | Green                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| 1   | `ResultsView.test.tsx`: rerender with a new `savedItems` that includes a listing → its heart shows saved, and removing it announces −1 (it is counted); rerender with the same content in a new object → state kept | `useWishlist`        |
| 2   | `callback-url.test.ts`: `continueLabel` for results, compare, other paths and unsafe input. `SignInDialog.test.tsx`: a dialog returning to Compare says "Continue to compare" after a link sign-in                  | dialog + CompareView |

## Checks

- Gate, coverage, audit.
- Browser check of the Compare dialog label if the browser can load localhost; otherwise the unit tests cover it.

## Results

- Red 6404405 → green 2ab4dc3; review fix d50ca44 → e01e987.
- `withoutPendingAction` re-encodes `,` as `%2C`. The new Compare test expects that, and it's harmless: the Compare page decodes `ids`.
- The existing "Continue never leaves the site" test now expects "Continue": its unsafe `callbackUrl` falls back to `/`, so promising results was wrong.
- Gate green (lint, format, typecheck, tests).
- Not browser-checked: the browser still refuses localhost (`ERR_BLOCKED_BY_CLIENT`). Unit tests cover the label and the resync.

## Review (feature-reviewer, approve with nits → addressed)

| #   | Finding                                                                                                               | Outcome                                                                                                                             |
| --- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Low: the key ignored item ids, so a listing re-saved elsewhere kept its stale id (DELETE 404 left the new item saved) | Fixed: the key is the url → id entries (d50ca44 → e01e987)                                                                          |
| 2   | Low: a re-seed during an in-flight remove can leave the heart filled until a second tap                               | Accepted: needs a server re-render mid-DELETE, which nothing triggers; the second tap clears it                                     |
| 3   | Low: the header resets on a count change, the hearts on a map change, so they can differ (pre-existing)               | Accepted; comment no longer claims they reset together. Only reachable through a same-mount re-render, which nothing triggers today |
| 4   | Nit: `counted` lags the re-seed by one effect                                                                         | Accepted: the window is one commit                                                                                                  |
| 5   | Nit: plan wording and test gaps                                                                                       | Plan corrected; id-change test added                                                                                                |
