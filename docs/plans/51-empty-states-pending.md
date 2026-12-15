# #51 Results empty states finish pending save=/report=

## Scope

Issue #51 is a follow-up from the #43 review. `usePendingSave` and `dropPendingReport` run only in `RankedResults`. When a returning shopper's search comes back empty (`NoListings`), or empty after the platform filter (`NoListingsOnPlatforms`), `save=` or `report=` stays in the URL and nothing says the action didn't happen.

**Acceptance criteria**

- Both empty panels drop pending actions from the URL and show the missing-listing notice.
- Tests reference US-7 AC1 / US-8.

## Decisions

- A small client component, **`PendingNotFound`** (`src/app/results/PendingNotFound.tsx`), is rendered by both empty panels through a `notice` slot.
  - Once mounted, it calls `dropPending("save")` and `dropPending("report")` for whichever is set.
  - It shows the existing `SavedBanner` "missing" note for a save, and a matching note for a report: "That product isn't in these results any more, so it wasn't reported."
  - Each note is dismissible, and nothing renders when neither action is pending.
- **Guests:** a guest who arrives with `save=` (for example after sign-in failed) also has it dropped, as `usePendingSave` already does. They see the note only when signed in, because for a guest nothing was attempted. `report=` follows the same rule.
- `SearchResults` passes `pendingSave`, `pendingReport` and `signedIn` to the panels.

## TDD cycles

| #   | Red test (`ResultsView.test.tsx`)                                                         | Green                                |
| --- | ----------------------------------------------------------------------------------------- | ------------------------------------ |
| 1   | US-7 AC1: signed in, empty search with `save=`: the note shows and `save=` leaves the URL | `PendingNotFound`, `NoListings` slot |
| 2   | US-8: the same for `report=` on the platform-filtered empty panel                         | `NoListingsOnPlatforms` slot         |
| 3   | A guest with `save=` on an empty search: the URL is cleaned and no note shows             | guest rule                           |

## Checks

Gate, coverage, audit. A short browser check on the dev server: an empty fixture search with `save=` for a signed-in shopper.
