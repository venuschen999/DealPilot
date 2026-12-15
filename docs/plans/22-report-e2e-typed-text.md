# Plan: #22 report E2E asserts the shopper's typed text (after PR #66)

## Why

- PR #66 (`c0e1f02`) carries the typed Product text from the homepage to Results as `t=`. Reports now send `query` = that text when present, otherwise `q`.
- PR #35 (`93430c3`) merged with `e2e/report-match.spec.ts` still expecting `query` = the first generated query. The two merges together turned `main` red: the E2E job of CI run 49616171481 fails only that test, at 1440 and 390 px.

## Change (test-only, on `fix/22-report-e2e-typed-text` from `main`)

- **`e2e/report-match.spec.ts`:** the stored `MatchFlag.query` is the shopper's typed text ("comfy headphones for long-haul flights"). Unchanged from before:
  - `queryHash = searchHash(<the exact queries array the browser sent to /api/search>)`;
  - `attributes` deep-equal to every confirmed attribute plus the budget;
  - the typed text is still asserted not to be one of the sent queries.
- **`e2e/search-flow.spec.ts`:** the Results URL carries `t` = the typed text.

## Verification

- Full Playwright and axe suite locally, on a throwaway `postgres:16` `dealpilot_test`.
- lint, format, typecheck and unit tests.
- CI green on the exact pushed commit.

Then #22 is commented on and closed. #25 is closed separately, since PR #35 is already merged.
