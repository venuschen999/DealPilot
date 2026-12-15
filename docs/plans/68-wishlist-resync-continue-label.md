# #68 Wishlist state after a same-mount re-render; dialog Continue label on Compare

Low findings from the #57 review.

## Changes

1. **Resync with the server's saved map.**
   - `useWishlist` seeds `saved` (url → item id) and the header's `counted` set once, from `initial`.
   - If ResultsView or CompareView stays mounted while the server renders a new saved map, `WishlistNavLink` resets to the new server count (`useLiveCount`), but the hook would keep the old state.
   - Fix: when the content of `initial` changes, compared by a sorted key rather than by reference, re-seed both from it. This is the same "new server data resets" rule the header uses.
2. **Continue label.**
   - `SignInDialog` takes `continueLabel` (default "Continue to results").
   - CompareView passes "Continue to compare".
   - The label is used only after a link sent from the dialog; the found-on-open case already says "Continue".

## TDD cycles

| #   | Red test                                                                                                                                                                                                                    | Green                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| 1   | `ResultsView.test.tsx`: rerender with a new `savedItems` that includes a listing → its heart shows saved, and saving it again (200) adds nothing to the header; rerender with the same content in a new object → state kept | `useWishlist`        |
| 2   | `SignInDialog.test.tsx`: `continueLabel` is used after a link sign-in. `CompareView.test.tsx`: the guest dialog passes "Continue to compare"                                                                                | dialog + CompareView |

## Checks

- Gate, coverage, audit.
- Browser check of the Compare dialog label if the browser can load localhost; otherwise the unit tests cover it.
