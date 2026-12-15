# #61 Results: say when a pending report= listing is gone from non-empty results

Found in the #51 review.

When a signed-in shopper returns with `report=<id>` and the results are not empty, but that listing is gone, ranked results silently drop `report=`. A listing can be gone because the provider no longer returns it or because the platform filter hides it.

The save path, in the same situation, says "That product isn't in these results any more, so it wasn't saved." Since #51 the empty panels also say "…so it wasn't reported."

## Change

- `useMissingPendingReport({ pendingReport, signedIn, scored })` in `src/app/results/pending-report.ts` replaces the effect in ResultsView that only dropped `report=`.
  - It still drops `report=` once the results are here.
  - It also returns `missing: true` when the shopper is signed in and the id is not among `scored` (ranked plus over-budget, i.e. the cards on screen).
  - Guests see nothing new, matching the save path.
- ResultsView shows `{ kind: "missing", action: "reported" }` in the same `SavedBanner` slot as the save banner, dismissible.
  - The save banner wins if both are pending at once, which is not reachable from one sign-in.

## TDD cycles

| #   | Red test                                                                                                                                                                                                                                                                  | Green         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| 1   | `ResultsView.test.tsx` (US-2 AC4 / US-8): a signed-in `report=` for an id not in the results shows "…so it wasn't reported." and drops `report=`. A present id opens the report dialog without the banner. A guest with a missing id sees no banner. The banner dismisses | hook + banner |

## Checks

- Gate, coverage, audit.
- Browser check if the local browser can load localhost again; otherwise the tests cover it.
