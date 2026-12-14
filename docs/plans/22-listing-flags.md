# #22 — Report a listing as a wrong match

Issue: https://github.com/venuschen999/DealPilot/issues/22 · Story US-2 AC4, US-8 (guest dialog) · Branch `feat/22-listing-flags`

## Base and dependencies

- Cut from `origin/feat/17-results-page` (PR #30, still open) at `7434460`, then `origin/main` merged in (normal merge) for the #13 schema (`MatchFlag`). PR targets `feat/17-results-page`.
- Merge conflict: #12 (main) and #17 both added `src/lib/ranking/presets.ts`. Resolved as a union: main's `WEIGHT_PRESETS` / `activePresetId` names, #17's `clampWeight` / `weightShares` helpers; #17 call sites renamed. #30 will need the same resolution when it merges main.
- #13 (schema): merged. #17 (Results card): open, base of this branch.
- #14 (search API, owns the SearchCache `queryHash`): **pending**. Results gets listings from a mocked `POST /api/search` (fixture `tests/fixtures/search/headphones-results.json`).
- #16 (search UI, extracted attributes): **pending**. Results only knows `q` and `budget` from the URL.
- #20 (wishlist + shared guest sign-in dialog): **pending**. #22 builds a minimal reusable `SignInDialog` that #20 extends.
- #24 (admin review of flags): out of scope.

## What the Results page actually has

| MatchFlag field         | Source in #22                                                                                                                                        | Depends on                                                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `userId`                | Server session (`requireUserForApi()`), never the request                                                                                            | —                                                                                                                 |
| `listingUrl`, `listing` | The card's `Listing`, re-validated with `listingSchema`                                                                                              | Real listings need #14                                                                                            |
| `query`                 | `q` from `/results?q=`                                                                                                                               | #16 for the generated query                                                                                       |
| `queryHash`             | Computed **server-side** as `searchHash(queries)` (`src/lib/search/query-hash.ts`): same canonical query list as #14's cache key, without source ids | #24 applies overrides with `searchHash` of `/api/search`'s `queries` (updated after #14 merged; see evidence §10) |
| `attributes`            | `{ budget }` from the URL when set, else `{}`                                                                                                        | #16 for extracted attributes                                                                                      |
| `reason`, `note`        | Report dialog                                                                                                                                        | —                                                                                                                 |

Verified with fixtures until #14/#16 land; recorded as pending integration in the evidence file.

## Decisions (asked and answered, 2026-12-13)

1. Guests: build a minimal in-place `SignInDialog` ("Sign in to report this listing", Google when configured, email link, Not now) reusing the existing `/sign-in` server actions. The callback URL is the current Results URL plus `report=<listingId>`; after sign-in the report dialog reopens for that card. The email path still lands on `/sign-in`'s "Check your email" page (in-dialog "Check your email" is #20's).
2. `queryHash` is computed server-side; a client value is never accepted.
3. Duplicate report (same user, listing URL, queryHash, still OPEN) is idempotent: return the existing flag with 200 and no new row.
4. Note: optional, trimmed, max 500 characters; empty becomes null.

## API contract: `POST /api/flags`

Request (Zod `flagRequestSchema` in `src/app/api/flags/schema.ts`):
`{ listing: Listing, query: string (1–200, whitespace collapsed), attributes?: Record<string, string | number | boolean> (≤ 20 keys), reason: DIFFERENT_PRODUCT | WRONG_COLOR_OR_SIZE | WRONG_PRICE | OTHER, note?: string ≤ 500 }`

Responses: `201 { id, status: "OPEN" }` new; `200 { id, status }` duplicate; `401 { error }` no session; `400 { error }` invalid JSON or schema; `413 { error }` body over 16 KB.

## Files

- `src/lib/auth/guards.ts`: `requireUserForApi()` returns the session user or null (route handlers answer 401 instead of redirecting).
- `src/lib/search/query-hash.ts`: pure `searchHash(queries)` next to #14's cache-key `queryHash(queries, sourceIds)` (originally `normalizeQuery`/`queryHash`; changed after #14 merged, evidence §10).
- `src/app/api/flags/schema.ts`, `route.ts`; `src/lib/db/match-flags.ts` (`createMatchFlag`, idempotent).
- `src/lib/flags/client.ts`: browser `reportListing()` → `{ ok } | { ok: false, error: "unauthenticated" | "invalid" | "unavailable" }`.
- `src/components/SignInDialog.tsx` (shared), `src/app/results/ReportMatch.tsx` (trigger, dialog, confirmation).
- `ListingCard.tsx`: optional `report` slot under the details column. `ResultsView.tsx`, `page.tsx`, `results-params.ts`: pass `signedIn`, `googleEnabled`, `pendingReport`.

## UI (DESIGN §4.2, screens 02b, 02d)

- Trigger: underlined text button "Not what you searched for?", ≥ 44 px tall.
- Native `<dialog>` via `showModal()` (focus moves in, Escape closes, background inert), `aria-labelledby` title "Report a wrong match", listing title + platform, `fieldset`/`legend` "What's wrong with this result?" with four radio cards, "Details — optional" textarea (maxLength 500), review note, Cancel / Submit report (disabled until a reason is chosen). Focus returns to the trigger on cancel.
- Submitting: button shows "Submitting…"; failure keeps the dialog open with an alert and the choices intact (retry); 401 swaps to the sign-in dialog.
- Success only after a 2xx: trigger replaced by "✓ Thanks, we'll review this listing" (`match` green, `role="status"`).

## Tests (strict TDD, names cite ACs)

1. `query-hash.test.ts`: normalization, stable hex, case/space-insensitive.
2. `guards.test.ts`: `requireUserForApi` returns null for guests and never redirects.
3. `schema.test.ts`: four reasons accepted; unknown reason, missing listing, bad URL, note > 500, too many attributes rejected; note trimmed / empty → null.
4. `route.test.ts` (unit, mocked session + db): 401 guest, 400 invalid JSON / schema, 413 large body, userId from session (a `userId` in the body is ignored), queryHash computed server-side.
5. `route.integration.test.ts` (real Postgres): row stored with snapshot, query, queryHash, attributes, reason, note; duplicate returns the same id. Runs only when `DATABASE_URL` points at `localhost`/`127.0.0.1` and a database named `*_test`; never a hosted database.
6. `client.test.ts`: status → result mapping, network failure.
7. `ReportMatch` / `ResultsView` tests: dialog labels, radios, submit disabled until reason, confirmation only after 2xx, failure + retry, guest sign-in dialog title, `report=` param reopens the dialog when signed in, 401 → sign-in dialog.

## Verification

Gates: lint, format:check, typecheck, test, test:coverage, audit, build. Browser: `next start -p 3000` with `/api/search` mocked (unmerged #14) and `/api/flags` real against a local throwaway Postgres; screenshots in `docs/evidence/22/`. Independent `feature-reviewer` pass, then evidence in `docs/evidence/22-listing-flags.md` and rubric rows.
