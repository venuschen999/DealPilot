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

## Results

- Red 4fdc118 → green ca63903; review test f152fba.
- `missing` is lazy state, judged once from the first results. Calling `setState` in an effect is flagged by `react-hooks/set-state-in-effect`, and a one-time judgement also means a slider move can't bring the notice back after Dismiss. The first render always has the final listings: the results component mounts only once the search is ready, and a new search remounts it (keyed in `page.tsx`).
- **Plan change:** the "a present id opens the report dialog" check holds only for in-budget cards. Over-budget rows (`OverBudgetList`) have no report action. A `report=` for an over-budget card is therefore quiet: it counts as present (as the issue's acceptance criteria say), and there is nothing to reopen. It is reachable only through a stale or edited link, because the sign-in return URL carries the budget on screen, which puts the card back in budget (#22).
- Gate green: lint, format, typecheck and 1166 tests. Coverage with the test DB is 98%.
- Not browser-checked: the local browser still refuses localhost (`ERR_BLOCKED_BY_CLIENT`).

## Review (feature-reviewer, approve with nits → addressed)

| #   | Finding                                                                                      | Outcome                                          |
| --- | -------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 1   | Low: no test for a listing hidden by the platform filter                                     | Test added (f152fba)                             |
| 2   | Low: banner precedence when both `save=` and `report=` are pending is untested               | Accepted: one sign-in carries one pending action |
| 3   | Nit: `role="status"` banner mounts with its text (pre-existing, shared with the save banner) | Accepted; unchanged from the existing banners    |
