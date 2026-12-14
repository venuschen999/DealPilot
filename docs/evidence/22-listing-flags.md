# Issue #22 evidence: report a listing as a wrong match

Branch `feat/22-listing-flags` · owner CollinsCao (Team Member B) · written 2026-12-13 · tool: Claude Code (Opus 5.5)

Every number and SHA below comes from a command run on this branch. "Not run" or "pending" means exactly that.

## 1. Base and dependencies

- Worktree `../DealPilot-22-listing-flags`, cut from `origin/feat/17-results-page` @ `7434460` (PR #30 still open). Upstream tracking removed so a push can never land on #17's branch.
- `origin/main` @ `847d728` merged in (`e78d5bc`, normal merge) for the #13 `MatchFlag` schema. Conflicts: `src/lib/ranking/presets.ts` and its test (#12 and #17 both added them), plus `package.json` and `package-lock.json`. Resolved as a union: main's `WEIGHT_PRESETS` / `activePresetId`, #17's `clampWeight` / `weightShares`, #17 call sites renamed, both `fast-check` and `jsdom`. The reviewer checked it and found it correct. #30 needs the same resolution when it merges main.
- The diff against the PR base (`feat/17-results-page`) is 42 files, because it includes main's #12/#13 changes through the merge. The #22 work alone (`e78d5bc..HEAD`) is 27 files.

| Dependency | State | Effect |
| ---------- | ----- | ------ |

> Superseded for #14, #17 and #19 by §10 (PR #30 and PR #31 merged into `main`; branch rebased onto it by a normal merge, PR #36 retargeted to `main`).

| #13 schema | Merged | `MatchFlag` used as is; no migration added |
| #17 Results | PR #30 open | Base branch |
| #14 search API | Open | `/api/search` mocked with `tests/fixtures/search/headphones-results.json`. #14 must hash with `src/lib/search/query-hash.ts` |
| #16 search UI | Open | `attributes` is only `{ budget }` from the URL until #16 passes the extracted attributes |
| #20 wishlist + guest dialog | Open | #22 adds the minimal shared `SignInDialog`. The email path still goes through `/sign-in`'s "Check your email" page |

## 2. Human decisions (AskUserQuestion, 2026-12-13)

These are recorded in `docs/plans/22-listing-flags.md`:

- build a minimal in-place sign-in dialog;
- compute `queryHash` on the server;
- a duplicate OPEN report returns 200 with the existing flag;
- the note is limited to 500 characters.

No dependency was added.

## 3. TDD commits (`git log e78d5bc..HEAD`)

The plan (`54d4a11`) was committed before any test or code. Each `[red]` commit body contains the real Vitest failure output. There are 8 red → green cycles:

| Red       | Green     | Subject                                 |
| --------- | --------- | --------------------------------------- |
| `d0ff02f` | `af7d513` | sha256 query hash                       |
| `5029ed3` | `2a7828b` | `requireUserForApi`                     |
| `be383f8` | `9ddf207` | Zod request schema                      |
| `53cb64e` | `241a2c0` | `createMatchFlag` (DB)                  |
| `7986dad` | `f5c7076` | `POST /api/flags`                       |
| `e6b53fc` | `e12612b` | browser client                          |
| `21bf583` | `1b5e39b` | `report=` URL param                     |
| `6411ada` | `d808460` | ReportMatch, ReportDialog, SignInDialog |
| `38a8630` | `1587296` | wiring into the Results cards           |
| `1b0b46e` | `2f170c6` | review fixes                            |

Four untagged commits fix or adjust tests only, and each says why in its body:

- `b36a8b1` fixes the fixture typing;
- `048f3fa` adds the shared dialog polyfill and narrows #17's "no report button yet" test;
- one commit follows the moved URL cleanup;
- one commit fixes a spinbutton selector.

No `[refactor]` commit: none would have been a real improvement.

## 4. Acceptance criteria

| AC                                                                                        | Status                               | Evidence                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reasons Different product, Wrong color or size, Wrong price, Other, plus an optional note | Pass                                 | `schema.test.ts`: the four reasons; any other reason rejected; note trimmed, empty → null, limited to 500. `ReportMatch.test.tsx`: radio labels in order, textarea `maxlength=500`                                                                                                                                                                    |
| `POST /api/flags` stores the listing snapshot, query and attributes                       | Pass (fixture + local DB)            | `route.test.ts`: 401, 400, 413 (both the header and the byte count), 201/200; `userId` comes from the session; a client `userId` or `queryHash` is ignored. `match-flags.test.ts`: the row is stored and a duplicate is idempotent, against real Postgres                                                                                             |
| The card shows a confirmation; guests get the sign-in dialog                              | Pass in jsdom; browser check pending | The confirmation appears only after a 2xx (deferred-fetch test). Failure → alert, the chosen reason is kept, retry succeeds. 401 → sign-in dialog. Guest dialog: title, copy, callback with `report=<id>` and the on-screen budget. `report=` reopens the report dialog and is then removed from the URL. Focus returns to the trigger; Escape closes |

## 5. Verification, kept separate

- **Fixtures:** every Results and UI test uses `tests/fixtures/search/headphones-results.json`. Full suite with no database: 27 files, 420 passed, 3 skipped (the DB tests).
- **Database:** a local throwaway `postgres:16` container (`dealpilot-22-test`, `127.0.0.1:54352/dealpilot_test`). `prisma migrate deploy` was applied there, and nowhere else.
  - With `DATABASE_URL` pointing at it: 27 files, 423 passed.
  - `tests/helpers/test-database.ts` runs the DB tests only on a `localhost` `*_test` database. CI's service database qualifies.
- **Live search:** not run. #14 does not exist, so no real listings were reported.
- **Browser:** see §5a. It ran on 2026-12-13 against `next dev -p 3000`. Development mode was used so that Auth.js prints the magic link to the server log, which makes a real local sign-in possible; production mode would try to email it.

## 5a. Browser verification (Playwright MCP, HEAD `3038f32`, 2026-12-13)

**Setup:**

- `next dev -p 3000`, with `DATABASE_URL` set to the throwaway `postgres:16` (`127.0.0.1:54352/dealpilot_test`) and a random local `AUTH_SECRET`.
- Test user `shopper-22@example.test`.

**What is real and what is mocked:**

| Part                                      | Real or mocked                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Session                                   | **Real.** Auth.js magic link from the dev server log, then a database session cookie                          |
| `POST /api/flags` and the database writes | **Real**                                                                                                      |
| `/api/search`                             | **Mocked** with `page.route` serving `tests/fixtures/search/headphones-results.json`, because #14 is unmerged |
| The 500 in the failed-write check         | **Mocked** with `page.route`, first request only; the retry went to the real API                              |

Stopping the DB container first was tried as a real failure. Auth.js then could not read the session, so the API answered **401, not 500**. The UI correctly switched to "Sign in to report this listing" (`desktop-401-switches-to-sign-in.png`). That is a real check of the expired-session path, not of the failed write.

| Flow                                                        | Desktop 1440×900                                                                                                                                                                                                                                           | Mobile 390×844                                                                                                                                             |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guest: Report opens the sign-in dialog in place             | Pass. Native modal (`:modal` true); the trigger is 44 px tall; focus moves into the dialog; Escape closes it and focus returns to the trigger; the callback is `/results?q=wireless+headphones&budget=200&report=aura-q45-amazon`                          | Pass. The dialog is 358 px wide; no horizontal overflow; the trigger is 44 px tall                                                                         |
| Guest → magic link → report dialog reopens                  | Pass (real session). It reopened for "AuraSound Q45 Wireless ANC Headphones · Amazon"; `report=` was removed from the URL; focus was on the first radio; Submit was disabled until a reason was chosen                                                     | Pass (real session, see the sign-out note below). It reopened for "Brio Lite ANC Over-Ear · Amazon"; `report=` was removed; the radio cards are 45 px tall |
| Signed in: choose a reason, submit, confirmation and DB row | Pass. 201, then "Thanks, we'll review this listing" on the Open Box Vellum H7 card                                                                                                                                                                         | Pass. The retry below was an unmocked 201 that wrote a real row                                                                                            |
| Failed write: error, reason and note kept, retry            | Pass. The alert reads "We couldn't send your report. Please try again."; "Wrong color or size" and the note were kept; no confirmation appeared before the retry; the retry got 201; the confirmation appeared and received focus; no dialog was left open | Pass. Same results with "Wrong price" and a note; the retry got 201                                                                                        |

**Rows in `"MatchFlag"` after the run** (`psql` in the container):

- 3 rows, all for `shopper-22@example.test`, status OPEN, `attributes` `{"budget": 200}`.
- All share `queryHash` `61e429000829…`, which equals `printf 'wireless headphones' | shasum -a 256`.
- Reasons and notes:
  - `aura-q45-renewed-ebay`: WRONG_COLOR_OR_SIZE, "Renewed unit, not new";
  - `vellum-h7-openbox-bestbuy`: DIFFERENT_PRODUCT, note null;
  - `brio-lite-amazon`: WRONG_PRICE, "Price shown is for the 2-pack".

**Screenshots** in [`docs/evidence/22/`](22/):

- Desktop: `desktop-guest-sign-in-dialog.png`, `desktop-report-reopened-after-sign-in.png`, `desktop-401-switches-to-sign-in.png`, `desktop-report-failed-write.png`, `desktop-report-retry-confirmation.png`, `desktop-report-dialog.png`.
- 390 px: `mobile-390-guest-sign-in-dialog.png`, `mobile-390-report-reopened-after-sign-in.png`, `mobile-390-report-failed-write.png`, `mobile-390-report-confirmation.png`.

**Console:** the only error was `net::ERR_BLOCKED_BY_CLIENT` for the fixture image host (`serpapi.com/images/fixture/…`); the card showed its placeholder.

**Bug found, not #22's (US-8 sign-out, owned by #8):**

- What happens: sign-out deletes the `Session` row (0 rows afterwards), but the browser keeps the `authjs.session-token` cookie.
- Effect: the next magic-link sign-in in that browser fails with `/sign-in?error=Configuration`. The server log shows Auth.js `AdapterError` from `deleteSession` ("No record was found for a delete").
- Reproduced once at 390 px.
- To finish the #22 check, the browser cookies were cleared (equivalent to a fresh browser) and a new link was requested. Not fixed here; reported as a follow-up.

## 6. Gates (HEAD `2f170c6`, 2026-12-13)

| Command                                 | Result                                                                                                   |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `npm run lint`                          | exit 0                                                                                                   |
| `npm run format:check`                  | exit 0                                                                                                   |
| `npm run typecheck`                     | exit 0                                                                                                   |
| `npm test`                              | 27 files, 420 passed, 3 skipped                                                                          |
| `npm run test:coverage` (local test DB) | 423 passed; All files 97.29% statements, 97.15% branches, 98.27% functions, 98.23% lines; thresholds met |
| `npm audit --audit-level=high`          | found 0 vulnerabilities                                                                                  |
| `npm run build`                         | exit 0; `/api/flags` is dynamic (ƒ), `/results` partial prerender                                        |

## 7. Independent review (`feature-reviewer`)

Review 1 at `1587296`: REQUEST CHANGES. There were no Critical or High findings.

| #    | Severity | Finding                                                                                                                                                             | Outcome                                                                                                                         |
| ---- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Medium   | A report started after moving the budget slider was lost after sign-in (the card was over the URL budget); `report=` stayed in the URL                              | Fixed in `2f170c6`: the return URL carries the on-screen budget; `RankedResults` drops `report=` once. Tests added in `1b0b46e` |
| 2    | Low      | Check-then-insert race can store two OPEN flags                                                                                                                     | Deferred: needs a partial unique index migration or a serializable transaction                                                  |
| 3    | Low      | A late 401 after Cancel opened the sign-in dialog                                                                                                                   | Fixed: responses after close are ignored                                                                                        |
| 4    | Low      | No per-user rate limit on reports; the snapshot is client-supplied                                                                                                  | Deferred. #24 must render the snapshot as untrusted text; #14 can cross-check it against the cache                              |
| 5    | Low      | Body read fully before the 16 KB check                                                                                                                              | Fixed: `Content-Length` check first                                                                                             |
| 6    | Nit      | The 400 message asked the shopper to fix details                                                                                                                    | Fixed: one retry message                                                                                                        |
| 7–10 | Nit      | Duplicate report drops a new reason or note (by design; #24 should know); repeated button names; dialog component length; two #17 preset tests dropped in the merge | Recorded, not changed                                                                                                           |

Follow-up review: see §8.

## 8. Follow-up review

`feature-reviewer` at `2f170c6`: **APPROVE WITH NITS**. Findings 1, 3, 5 and 6 are fixed and nothing regressed. The reviewer's scratch reproduction of finding 1 now fails, which shows the bug is gone. It agrees with deferring findings 2 and 4.

Two remaining nits, not changed:

- After sign-in, `attributes.budget` holds the slider budget that was written into the URL, not the original search's budget. This only matters until #16 sends the extracted attributes.
- If the search fails or comes back empty after sign-in, `report=` stays in the URL. Nothing opens, and the next successful load clears it.

## 9. AI disclosure

Claude Code (Opus 5.5) wrote the plan, tests, code and this file in a session started from the #19 session. A human answered the four decisions in §2. The reviewer is a separate read-only Claude Code agent (`.claude/agents/feature-reviewer.md`).

## 10. Integration round after #30 and #31 merged (2026-12-14 UTC)

### Merge

- PR #30 (#17) merged as `a3f31c4` and PR #31 (#19) as `7388986`. `origin/main` @ `7388986` merged into this branch by a normal merge (`f9b4faa`). No force-push.
- Conflicts and resolutions:
  - `ListingCard.tsx`: #19's `actions` slot (compare toggle) and #22's `report` slot both kept.
  - `ResultsView.tsx`: #19's compare selection, tray and focus refs plus #22's pending-report effect, attributes and `ReportMatch`.
  - `ResultsView.test.tsx`: both module mocks; the "no behavior yet" test now covers wishlist only.
  - `CompareSelection.test.tsx` (#19, no conflict but failed after the merge): mocks the sign-in actions that `ReportMatch` imports.
  - `query-hash.ts` / test: #14's `queryHash(queries, sourceIds)` kept byte for byte; see the contract below.
  - Rubric: union of rows.
- PR #36 now targets `main`; its diff is #22 work only (see the PR).

### Search id contract (#14 cache key vs. #22 / #24)

| Id                                               | Formula                                                                 | Used for                                                       |
| ------------------------------------------------ | ----------------------------------------------------------------------- | -------------------------------------------------------------- |
| `queryHash(queries, sourceIds)` (#14, unchanged) | sha256 of `{queries: sorted unique normalized, sources: sorted unique}` | `SearchCache.queryHash`                                        |
| `searchHash(queries)` (new)                      | sha256 of `{queries: sorted unique normalized}`                         | `MatchFlag.queryHash` (#22), `ListingOverride.queryHash` (#24) |

- **Why two:** the cache key must change when a source is toggled, so a payload from a different source set is never served. An admin decision about "this listing in this search" must not change, and #24 applies overrides at serve time from the `queries` that `POST /api/search` receives. Using the cache key would orphan every override after a source toggle. The architecture names the column "the search the listing appeared in", not "the cache row".
- **Before this round,** #22 hashed the bare normalized string, which matched neither formula. No hosted rows exist, so nothing needs migrating.
- **Tests:**
  - TDD `62e795c` [red] → `cef4959` [green].
  - `query-hash.test.ts`: a fast-check property shows `searchHash` and the cache key agree on "same search" (case, spacing, order, repeats, separator), and `searchHash` takes no sources.
  - `route.test.ts`: the stored `queryHash` equals `searchHash` of the exact `queries` body that the Results client (`src/lib/search/client.ts`) sends to `/api/search`.
- **#24 must** compute `searchHash(queries)` in `/api/search` when applying `ListingOverride`.
- **#16 must** send the same `queries` list to `/api/flags` once it replaces `{ queries: [q] }` with generated queries. It must also send the extracted attributes; until then `attributes` is `{ budget }` only (**pending**).

### Gates (HEAD `cef4959`)

- `npm run lint`: 0 problems.
- `npm run format:check`: clean.
- `npm run typecheck`: 0 errors.
- `npm test` (no DB): 39 files, 527 passed, 8 skipped (the DB tests).
- `npm run test:coverage` with `DATABASE_URL` on the isolated `postgres:16` (`127.0.0.1:54352/dealpilot_test`, `prisma migrate deploy` first): 39 files, **535 passed, 0 skipped**. That includes #14's `prisma-stores.test.ts` and #22's `match-flags.test.ts`. Coverage: 98.16% statements, 96.58% branches, 98.31% functions, 98.66% lines.
- `npm audit --audit-level=high`: 0 vulnerabilities.
- `npm run build`: exit 0 (`/api/flags` ƒ, `/api/search` ƒ, `/results` ◐, `/compare` ◐). Built before the server started.

### Real-route browser check (production build, Playwright MCP)

**Setup**

- `next start -p 3000` of `cef4959`, against the isolated test DB (empty before the run: 0 flags, 0 cache rows, 0 sessions).
- A Node `--import` preload ([`22/browser/fixture-preload.mjs.txt`](22/browser/fixture-preload.mjs.txt), test-only, adapted from #19's) did two things:
  - answered `serpapi.com` with `tests/fixtures/google-shopping/headphones.json`;
  - answered `api.resend.com` without sending mail, printing the magic link to the local server log so that the real production Auth.js email flow could be followed.
- `SERPAPI_API_KEY`, `AUTH_RESEND_KEY` and `EMAIL_FROM` were dummies; `AUTH_SECRET` was a random throwaway. No Anthropic calls.
- Earlier `page.route` mocks were cleared with `unrouteAll` first.

**Real vs. mocked**

| Part               | Real                                                             | Mocked                                                                                                                        |
| ------------------ | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/search` | Real merged #14 handler, rate limiter and Postgres `SearchCache` | Provider HTTP (fixture preload); [log](22/browser/real-route-provider-calls.log): **1** provider call, all later loads cached |
| Sign-in            | Real Auth.js magic-link flow, `Session` rows in Postgres         | Mail delivery (preload prints the link)                                                                                       |
| `POST /api/flags`  | Real route and Postgres writes                                   | First submit in each failure check: one `page.route` 500                                                                      |

Listings had real-route ids (`google-shopping:1001`…`1006`).

| Flow                                                                                       | 1440×900                                                                                                 | 390×844                                                                                                                                   |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Guest → "Not what you searched for?" → sign-in dialog in place; callback carries `report=` | Pass: title "Sign in to report this listing", focus on Close, callback `…&report=google-shopping%3A1001` | Pass after a real **sign-out** (header "Sign out"): dialog 358 px wide, no horizontal overflow, callback `…report=google-shopping%3A1002` |
| Magic link → back on Results → report dialog reopens for that card                         | Pass: URL cleaned, focus on first radio, Submit disabled                                                 | Pass: dialog opened on the `google-shopping:1002` card (AuraSound Q45 Renewed)                                                            |
| Failed submit → alert, reason and note kept → retry                                        | Pass: alert "We couldn't send your report. Please try again."; retry 201; confirmation focused           | Pass; retry 201                                                                                                                           |
| Signed-in report → confirmation                                                            | (covered by the retry)                                                                                   | Pass on `google-shopping:1003` (Vellum H7): trigger 44 px, radio card 44.5 px, 201, no overflow                                           |
| #19 compare toggle on the same card                                                        | Present                                                                                                  | —                                                                                                                                         |

Second sign-in after sign-out: works. #38 (merged in PR #39) fixed the stale-cookie failure seen in §5a, and only 1 `Session` row remained after the sign-out.

**Saved rows**

3 `MatchFlag` rows for `shopper22@example.test`:

| Listing                | Reason              | Note |
| ---------------------- | ------------------- | ---- |
| `google-shopping:1001` | WRONG_COLOR_OR_SIZE | yes  |
| `google-shopping:1003` | DIFFERENT_PRODUCT   | none |
| `google-shopping:1002` | WRONG_PRICE         | yes  |

All three have `query` "wireless headphones", attributes `{"budget": 200}`, status OPEN, and `queryHash` `cb824d4a…703b9`. That equals `searchHash(["wireless headphones"])`. The cache row is `85fbfc0d…5e73`, which is `queryHash(["wireless headphones"], ["google-shopping"])`. Different by design, as described above.

**Screenshots** (`docs/evidence/22/`):

- `real-route-guest-sign-in-1440.png`
- `real-route-report-reopened-1440.png`
- `real-route-failed-write-1440.png`
- `real-route-retry-confirmation-1440.png`
- `real-route-report-dialog-390.png`
- `real-route-confirmation-390.png`
- `real-route-guest-sign-in-390.png`
- `real-route-report-reopened-390.png`
- `real-route-failed-write-390.png`

Console: only the two intentional 500s.

### Independent review (`feature-reviewer`, merge + contract commits)

**APPROVE WITH NITS.** The reviewer found:

- the merge kept everything from #17, #19 and #22;
- `queryHash` is unchanged versus `origin/main` (0 mismatches over 21 query/source combinations);
- a source-independent id is the right design for #24.

How each finding was handled:

- Low: one-query flags vs. #16's generated queries → pending below.
- Nit: the arity test proved little → replaced with a pinned known-answer `searchHash` test.
- Nit: stale plan line → fixed.
- Nit: old-hash flags on a preview DB → none exist; recreate the preview branch if any do.

### PR and CI

- PR #36 retargeted from `feat/17-results-page` to `main` after `e2696fa`. It stays Draft with "Refs #22".
- `git diff --name-only origin/main...HEAD` lists 51 files, all #22.
- CI only fires on `pull_request` opened, synchronize or reopened, so the retarget alone started no run. This commit is the first push after the retarget. The CI result for its exact SHA is in the PR description, because recording it here would need yet another push.

### Still pending

- **#16:** full extracted search attributes and the generated `queries`. PR stays Draft with "Refs #22".
- **#24:** must apply overrides with `searchHash(queries)`.
- **Deferred from review:** duplicate-report race (needs a partial unique index) and a per-user report rate limit.

## 11. Sync with `main` after #21, #26 and #41 (2026-12-14 UTC)

- CI on `2120149` (the previous head): **success** (run `49191544203`). Claude PR review: skipped, because the PR is a draft.
- `origin/main` @ `c40c22c` merged in with a normal merge (`07a6483`). Conflicts and resolutions:
  - `ResultsView.tsx`: one `Props` type with #21's `initialWeights` / `canSaveWeights` and #22's `signedIn` / `googleEnabled` / `pendingReport`. `useSearch(query, { recordHistory: true })` is kept.
  - `page.tsx`: #21's `sessionUserId()` and saved weights. `signedIn` is now `userId !== null`, which drops #22's second session read.
  - `results-params`: returns both `weights` and `report`.
  - `ResultsView.test`: both new describe blocks.
  - `SaveWeights.test`: mocks the sign-in actions.
  - Rubric: union of rows.
- **Bug found and fixed (`ea5b57d`):** #22's `match-flags.test.ts` cleanup deleted every `@example.test` user. With #21's DB tests running in parallel on the same database, the cascade wiped their history rows, and 4 #21 tests failed under coverage (each passed alone). The cleanup now deletes only this file's users.
- **Gates:**
  - lint 0; format clean; typecheck 0; `npm audit --audit-level=high` exit 0 (3 moderate, from Stryker, on `main`).
  - `npm test` (no DB): 565 passed, 17 skipped.
  - `npm run test:coverage` on the local `dealpilot_test` `postgres:16` (`migrate deploy`, including #21's migration): **582/582**, 98.01% statements. The DB files run together twice more: 30/30 each.
  - `npm run build` (`07a6483`): exit 0.
- **Browser regression** (production build, same fixture preload, real Auth.js and DB, 1440 px):
  - guest report → magic link → report reopens → 201, `queryHash` = `searchHash(["wireless headphones"])`;
  - "Lowest price" → Save as my default → 200, `defaultWeights` saved as 70/20/10, and the preset starts pressed after a reload;
  - 2 compare toggles → `/compare?…&w=70-20-10` → "Compare 2 products";
  - Results sent `recordHistory: true`, Compare did not; 1 history row.
  - Screenshot: `22/sync-21-results-report-save-compare-1440.png`.

## 12. #16 handoff: what Results must pass for reporting

Today every report sends the shopper's `q` as both the search text and the search id input, plus `{ budget }`. When #16 adds extraction and generated queries, it must give Results these two things, and Results must forward them to `POST /api/flags`.

#### 1. The search queries (the id #24 relies on)

| Step                        | Today                                                                                                                                                                                | After #16                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Results calls `/api/search` | `{ queries: [q] }` ([`src/lib/search/client.ts:25-27`](../../src/lib/search/client.ts), from `useSearch(query, …)` in [`ResultsView.tsx:48`](../../src/app/results/ResultsView.tsx)) | `{ queries: generated }` (1–3, [`src/app/api/search/schema.ts`](../../src/app/api/search/schema.ts)) |
| `/api/flags` body           | `query: q` ([`schema.ts:27-30`](../../src/app/api/flags/schema.ts): whitespace collapsed, 1–200 chars)                                                                               | must also carry **the same `queries` array** that was sent to `/api/search`                          |
| Stored id                   | `MatchFlag.queryHash = searchHash([query])` ([`route.ts:45`](../../src/app/api/flags/route.ts))                                                                                      | `searchHash(queries)`                                                                                |

**How `searchHash` is derived** ([`src/lib/search/query-hash.ts`](../../src/lib/search/query-hash.ts)):

- each query: `trim` → collapse whitespace → lowercase;
- then dedupe and sort;
- then `sha256(JSON.stringify({ queries }))`.

It is the same canonical list as #14's cache key `queryHash(queries, sourceIds)`, but without sources, so it survives source toggles. Example: `searchHash(["wireless headphones"])` = `cb824d4a…703b9`, pinned in `query-hash.test.ts`.

**Guard:** the route test "stores searchHash of the exact queries the Results client sent to /api/search" ([`route.test.ts`](../../src/app/api/flags/route.test.ts)) captures the real client body. It goes red if the client starts sending more than `[q]` while `/api/flags` still hashes `[query]`.

#### 2. The extracted attributes

- Results builds `attributes` in [`ResultsView.tsx:89-95`](../../src/app/results/ResultsView.tsx): only `{ budget }` from the URL. The slider budget is deliberately excluded, because it is a ranking preference, not part of the search.
- It flows through `ReportMatch` → `ReportDialog` (`attributes` prop, [`ReportDialog.tsx:27`](../../src/app/results/ReportDialog.tsx)) → `reportListing` → `POST /api/flags` → `MatchFlag.attributes`.
- #16 should pass the reviewed attributes from US-1 AC3: category, brand, color, size, features, budget. They are what the shopper confirmed, not raw model output.
- The schema accepts at most 20 keys; each value must be a string (≤ 200), a finite number or a boolean ([`schema.ts:15-36`](../../src/app/api/flags/schema.ts)).

#### Open contract decisions (none decided here)

1. **`features` is a list, but the schema has no array type.** Either #16 joins features into one string, or `attributeValue` gains `z.array(z.string().max(200)).max(20)`. That is a small #22 schema change, with a test, when #16 lands. #24's side-by-side view should agree on whichever shape is chosen.
2. **`/api/flags` request shape.** Proposal: add `queries` (1–3, same Zod bounds as `/api/search`) and hash that. Keep `query` as the shopper's own text for display, because #24 shows "search vs. returned listing". Either #16 or a #22 follow-up makes the change; until then `[query]` is correct.
3. **How Results receives queries and attributes.** Either URL params (shareable, but #21's `w=`, #19's `ids=` and #22's `report=` already live there, and the guest sign-in callback must carry them back) or a server-side lookup. The pending-report callback ([`pending-report.ts`](../../src/app/results/pending-report.ts)) keeps every existing param, so URL params would survive sign-in unchanged.
4. **#21 history** records `queries[0]` ([`src/app/api/search/handler.ts:55-56`](../../src/app/api/search/handler.ts)). With generated queries, that should become the shopper's own text (a #21 follow-up). The flag's `query` field needs the same value.
