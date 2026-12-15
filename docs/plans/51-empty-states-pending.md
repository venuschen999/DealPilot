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

## Results

- Gate passes: lint (0 errors), format, typecheck, 1040 tests. Coverage with the test database passes both thresholds. `npm audit --audit-level=high` exits 0.
- Browser check on the dev server, 390 px wide, throwaway signed-in session (deleted afterwards), empty fixture search:
  - `/results?q=…&budget=200&save=aura-q45-amazon` shows "That product isn't in these results any more, so it wasn't saved." above the panel.
  - The URL becomes `?q=…&budget=200`.
  - No page overflow.
  - The check also showed that the note sat flush against the panel; it now has a gap below it.

## Review (feature-reviewer, approve with nits → addressed)

| Finding                                                                                     | Severity            | Outcome                                                                                       |
| ------------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------------------------------------------------------- |
| A missing `report=` in non-empty results gets no note (save does)                           | Low, outside the AC | Follow-up #61                                                                                 |
| Every source failed: the pending action was dropped, and the note blamed a vanished listing | Low                 | Fixed: an outage keeps `save=`/`report=` so a reload can retry, and shows no note (red/green) |
| The one-shot ref didn't match the effect's dependencies                                     | Nit                 | Fixed: ref removed (`dropPending` is already a no-op once the parameter is gone)              |
| The note sat flush against the panel                                                        | Nit                 | Fixed: a wrapper puts the gap below                                                           |
| A live region mounts already filled; the note comes before the `h1`                         | Nit                 | Kept: same as the existing ranked-list banner                                                 |
