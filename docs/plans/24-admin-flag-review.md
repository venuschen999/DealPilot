# #24 Admin: review and resolve flagged matches

## Scope

Issue #24 (US-9 AC3, DESIGN §4.7 Flagged matches and §4.9 review page):

- Compare the search against the returned listing, attribute by attribute.
- Resolve a flag as relabel Similar, remove from this search, block everywhere, or dismiss.
- Decisions write a `ListingOverride` and apply immediately, including to cached results.

## Explore findings

- `POST /api/flags` (#22) stores one `MatchFlag` row per report. Each row has:
  - the listing snapshot, `listingUrl` and `query`;
  - `queryHash = searchHash(queries)`, which ignores sources;
  - the extracted `attributes` (category, brand, color, size, connectivity, useCase, features);
  - `reason`, `note`, `status`, and the empty resolution fields.
- The same shopper re-reporting gets their open flag back. Different shoppers create separate rows.
- `ListingOverride` (`listingUrl`, nullable `queryHash`, `action`, `createdBy`) is unique on `(listingUrl, queryHash)`. Postgres treats NULLs as distinct, so a block-everywhere row (null hash) must be upserted in code. Nothing reads overrides yet.
- `handleSearch` (#23) already filters at serve time (platform switches) after `searchListings`, so cached and fresh results go through the same path. Overrides slot in there.
- A `Listing` has `brand` and `model` as structured fields, and its `title`. There is no structured color, size or category.
- Uploaded images are not retained (PRD Privacy), so the review shows the query text only.

## Decisions

- **One review per listing and search.**
  - Reports with the same `(listingUrl, queryHash)` form a group.
  - `/admin/flags/:id` shows every report in the flag's group.
  - A decision resolves every open flag in the group.
  - The `/admin` list shows one row per group, linking to its newest flag.
- **Attribute comparison** (pure, `src/lib/admin/flag-review.ts`):
  - **Brand:** compared with `listing.brand`, or the title if `brand` is null.
  - **Category, color, size, connectivity, use case and each feature:** Match if the title contains the term, ignoring case and spacing. Otherwise Mismatch, with the listing column reading "Not in listing title".
  - **Attributes the shopper didn't give:** not shown.
  - **No attributes at all:** one "Not compared" line.
  - **Summary:** a template sentence, either "Color and Size from the search don't appear in the listing." or "Every searched attribute appears in the listing." No model call.
- **Applying decisions** (pure `applyOverrides`, used by `/api/search` at serve time):
  - `BLOCK_EVERYWHERE` (null hash) or `REMOVE_FROM_SEARCH` (this search's hash): the listing is dropped.
  - `RELABEL_SIMILAR` (this search's hash): `matchType` becomes `SIMILAR`.
  - If the override lookup fails, search serves results unfiltered and logs a warning, matching the switch fail-open behaviour.
- **Resolving and reopening.**
  - `PATCH /api/admin/flags/:id` takes `{ action: Resolution | "REOPEN", adminNote? }`.
  - **Resolve** runs in one transaction. It writes the group's status `RESOLVED`, `resolution`, `adminNote`, `resolvedBy` and `resolvedAt`. Unless the decision is a dismissal, it upserts the override.
  - **Reopen** sets the group back to `OPEN`, clears the resolution fields, and deletes the override the decision wrote. That is the search-scoped row, or the global row for a block.
  - Resolving an already-resolved flag returns 409, so the admin reopens first.
- **APIs** (all through `requireAdminForApi`):
  - `GET /api/admin/flags` lists the groups.
  - `GET /api/admin/flags/:id` returns the review: flag, reports, comparison and override.
  - `PATCH /api/admin/flags/:id` as above.
  - An unknown id gets 404.
- **Pages** (Server Components fetch; the decision form is a Client Component):
  - **`/admin` Flagged matches section:**
    - Title, platform and searched query.
    - Reason: the newest report's reason, with "+n more" when there are several reports.
    - Reported date, plus an Open (orange) or Resolved (neutral) pill.
    - View listing (new tab) and Review (primary) or View decision.
    - "{n} open" count, and an empty state.
  - **`/admin/flags/:id`:**
    - A back link.
    - H1 "Review flagged match", the status pill, and the summary line: "{n} reports · first reported {date}". There is no "shown in N searches" figure, because nothing counts impressions.
    - Shopper reports: reason pill, note or "No details added", masked email (`j•••@gmail.com`) and date.
    - Search vs. listing cards, and the attribute table with its summary.
    - Decision radio cards with one-line explanations, an optional admin note (max 500 characters), and Cancel / Save decision. Save is disabled until a choice is made.
    - After saving: a green status banner naming the decision, saying it applies immediately including cached results, with a Reopen button.

## TDD cycles

| #   | Area           | Red test                                                                                                                                                           | Green                                                          |
| --- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| 1   | Pure helpers   | `overrides.test.ts`: block, remove, relabel, other searches untouched; `flag-review.test.ts`: comparison rows, summary, masked email                               | `src/lib/admin/{overrides,flag-review}.ts`                     |
| 2   | DB queries     | `src/lib/db/flag-review.test.ts` (test DB): groups list, review with reports, resolve writes override (scoped / global / none), reopen removes it, 409 on resolved | `src/lib/db/flag-review.ts`                                    |
| 3   | Search handler | `handler.test.ts`: overrides applied to fresh and cached results with this search's hash; lookup failure logged and unfiltered                                     | `SearchDeps.readOverrides`                                     |
| 4   | Admin APIs     | route tests: 401/403, 404, 400 body, resolve, reopen, 409                                                                                                          | `src/app/api/admin/flags/**`                                   |
| 5   | Admin UI       | `FlagsSection.test.tsx`, `FlagReview` / `DecisionForm.test.tsx`                                                                                                    | `src/app/admin/FlagsSection.tsx`, `src/app/admin/flags/[id]/*` |

## Checks

- Gate, coverage against `dealpilot_test`, and `npm audit --audit-level=high`.
- Browser check: seed an admin, a shopper and two reports in the dev DB. Review the flag, relabel it, and check that the banner appears and the override row exists. Reopen it, then block it. Check at 390 px.

## Results

- **Gate:** lint, format, typecheck and tests all pass: 1,033 tests, including the DB integration tests against `dealpilot_test`. Coverage is 98.5% of statements, and the production build passes.
  - One coverage run reported a single failing test that I couldn't identify. It didn't recur in three more full coverage runs or six targeted reruns.
- **Build fix:**
  - With `cacheComponents`, `usePathname` suspends while Next prerenders a route that has a dynamic param, and the header's `NavLinks` failed the build for `/admin/flags/[id]`.
  - The links now sit inside Suspense, with a fallback that shows the same links without the active pill.
- **Browser check** (production build; throwaway admin, two reporters and two reports seeded in the dev DB, then removed):
  - `/admin` lists one row with "2 reports", and Review opens the review page.
  - The page matches `05b-admin-review.png`.
  - Relabel resolved both reports and wrote one scoped override. Reopen removed it. Block wrote one global override.
  - At 390 px, sr-only text inside the flags table escaped the scroll box and made the page scroll sideways. Making `TABLE_BOX` `relative` fixed it.
  - The attribute table now has a minimum width and scrolls inside its box.

## Review findings (feature-reviewer: request changes, then fixed)

| Finding                                                                                                                                        | Fix                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Medium:** two admins resolving at once could both get "resolved", leaving a stray override                                                   | `resolveFlagGroup` checks the `updateMany` count; 0 means "already-resolved" and no override is written. A test with a fake transaction makes the race deterministic. Reopen checks its count the same way.                                             |
| **Medium:** a repeat report's group shared the scoped override, so reopening it undid an earlier decision, and a different action overwrote it | Resolving returns 409 `conflict` when another resolved group holds a different search-scoped action. Reopen deletes an override only when no other resolved group still relies on it, which also fixes the global-block edge case. DB tests cover both. |
| **Low:** title matching used substrings (size "M" matched "Premium")                                                                           | Matching is now whole-word, with regex characters escaped.                                                                                                                                                                                              |
| **Low:** Reopen failed silently, could reject unhandled, and could be double-clicked                                                           | It shows an alert on 409, a server error or a network error, and is `aria-disabled` while pending.                                                                                                                                                      |
| **Low:** focus fell to `<body>` after Save or Reopen, and the banner might not be announced                                                    | Focus moves to the status banner after saving and to the first choice after reopening, but never on first load.                                                                                                                                         |
| **Low:** two functions were over 40 lines                                                                                                      | Split into `NoteField`, `DecisionSummary`, `ReviewHeader` and `ComparisonSection`.                                                                                                                                                                      |
| **Low:** the list caps raw flags at 500 before grouping                                                                                        | Accepted for v1. Above 500 reports, the oldest groups drop off the list.                                                                                                                                                                                |
| **Nit:** an unparseable snapshot said "judge from the title" without showing a title                                                           | `reviewComparison()` now says the snapshot can't be shown. The page and the API share it.                                                                                                                                                               |
| **Nit:** no single test ties the flag hash to the search hash                                                                                  | Already covered by the `#24 contract` test in `query-hash.test.ts`.                                                                                                                                                                                     |

Remaining differences from DESIGN §4.9, unchanged:

- Attributes the shopper didn't give are hidden rather than shown as "Not compared".
- There is no "shown in N searches" figure, because nothing counts impressions.
- There is no uploaded photo, because images are not retained.
