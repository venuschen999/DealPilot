# #47 Compare: Saved ♥ per column

## Scope

Issue #47 is a follow-up from #20. DESIGN §4.3 ends the Compare table's last row with "View on {Platform} + Saved ♥".

- **Signed in:** each column shows whether its listing is on the wishlist and can be toggled. The button uses `aria-pressed` and has a 44 px target. The header count updates through `count-events`, without a route refresh.
- **Guest:** the heart opens the sign-in dialog in place, as on Results (US-7 AC1, US-8 AC2). After signing in, the save completes on Compare and the confirmation banner appears.

## Explore findings

- Results already has the full flow:
  - `useWishlist` (`src/app/results/use-wishlist.ts`): optimistic save and remove, a failure alert, a guest dialog target, and the `save=` pending action with its banner.
  - `SaveButton`, `SavedBanner`, `callbackWithPending`.
  - `page.tsx` reads `savedUrls` on the server and passes `signedIn`, `googleEnabled`, `save` and `userEmail`.
- `useWishlist` takes `scored: ScoredListing[]`. Compare columns already hold `ScoredListing`s (`CompareColumn.listing`), so the hook works unchanged.
- `callbackWithPending` builds from `window.location`, so on Compare it returns `/compare?…&save=<id>`. `parseResultsParams` already parses `save`.
- The CompareTable links row is the last row and only holds `ViewListing`.

## Decisions

- **Reuse, don't fork.** `CompareResults` calls `useWishlist` with the columns' listings and renders `SaveButton` next to View on {Platform} in the links row. The button is passed in as a `renderSave(column)` prop, so `CompareTable` stays presentational. The row's sr-only header becomes "Listing links and wishlist".
- **`/compare/page.tsx`** reads the session, `savedUrls` (failing open, as on Results) and `isGoogleConfigured`, and passes `signedIn`, `savedItems`, `pendingSave`, `googleEnabled` and `userEmail` through `CompareView`.
- **Guest dialog:** the same title and reason text as Results, with `callbackUrl = callbackWithPending("save", id, budget)`. The signed-in card's Continue (from #46) drops `save=`.
- **The banner** (`SavedBanner`) shows above the summary. A `save=` id that is not a column shows the "isn't in these results" note.
- The existing "Prices refresh…" footnote stays.

## TDD cycles

| #   | Red test (`src/app/compare/CompareView.test.tsx`)                                                                                                                             | Green                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| 1   | US-7 AC1 / US-5: saved columns start pressed, others not; a tap POSTs `/api/wishlist`, presses the heart and announces +1; a tap on a saved heart DELETEs it and announces −1 | `CompareView`, `CompareTable` |
| 2   | US-8 AC2: a guest's tap opens "Sign in to save {title} to your wishlist" and sends no POST                                                                                    | dialog wiring                 |
| 3   | US-7 AC1: `pendingSave` of a column saves once and shows "Signed in as … was saved to your wishlist."; an unknown id shows the missing note                                   | banner wiring                 |

## Checks

- Gate, coverage, audit.
- Browser check on the dev server:
  - signed-in shopper: heart toggles and the header count changes;
  - guest: the dialog opens;
  - width 390 px: the table scrolls inside its box.

## Results

- Gate passes: lint (0 errors), format, typecheck, 1024 tests. Coverage with the test database passes both thresholds. `npm audit --audit-level=high` exits 0.
- **Browser check on the dev server** (fixture search):
  - **Guest:** tapping a heart opens "Sign in to save … to your wishlist", with `…&budget=200&save=aura-q45-amazon` in the return URL.
  - **Signed in** (throwaway seeded session, deleted afterwards):
    - Saving Vellum switches the header from Wishlist (0) to (1) with no refresh, and the heart is pressed.
    - After a reload it is still pressed.
    - Removing it goes back to (0).
  - **At 390 px:** the document is 375 px wide (no page overflow). The labelled Save button wraps under View on {Platform} inside the table's scroll box.

## Review (feature-reviewer, request changes → fixed)

| Finding                                                                                                              | Severity          | Outcome                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A pending `save=` ran without any confirmation when Compare fell back to its empty state (one compared listing gone) | Medium            | Fixed: `CompareEmpty` renders the saved banner; test added                                                                                                                        |
| Icon-only heart vs the mockup's "Saved ♥"                                                                            | Low               | Fixed: `SaveButton` `labelled` variant shows "Save"/"Saved" next to the heart on Compare. The accessible name stays "Save {title} to wishlist" with `aria-pressed`, as on Results |
| +1 announced for an already-saved item (200)                                                                         | Low, pre-existing | Already tracked in #57                                                                                                                                                            |
| "isn't in these results" wording for a non-column id on Compare                                                      | Nit               | Kept: `save=` always comes from a column, so this is effectively unreachable                                                                                                      |
| Listener and URL cleanup between tests                                                                               | Nit               | Fixed (`afterEach` / `beforeEach`)                                                                                                                                                |
