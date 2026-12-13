# Issue #22 evidence: report a listing as a wrong match

Branch `feat/22-listing-flags` · owner CollinsCao (Team Member B) · written 2026-12-13 · tool: Claude Code (Opus 5.5)

Every number and SHA below comes from a command run on this branch. "Not run" or "pending" means exactly that.

## 1. Base and dependencies

- Worktree `../DealPilot-22-listing-flags`, cut from `origin/feat/17-results-page` @ `7434460` (PR #30 still open). Upstream tracking removed so a push can never land on #17's branch.
- `origin/main` @ `847d728` merged in (`e78d5bc`, normal merge) for the #13 `MatchFlag` schema. Conflicts: `src/lib/ranking/presets.ts` and its test (#12 and #17 both added them), plus `package.json` and `package-lock.json`. Resolved as a union: main's `WEIGHT_PRESETS` / `activePresetId`, #17's `clampWeight` / `weightShares`, #17 call sites renamed, both `fast-check` and `jsdom`. The reviewer checked it and found it correct. #30 needs the same resolution when it merges main.
- The diff against the PR base (`feat/17-results-page`) is 42 files, because it includes main's #12/#13 changes through the merge. The #22 work alone (`e78d5bc..HEAD`) is 27 files.

| Dependency                  | State       | Effect                                                                                                                       |
| --------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------- |
| #13 schema                  | Merged      | `MatchFlag` used as is; no migration added                                                                                   |
| #17 Results                 | PR #30 open | Base branch                                                                                                                  |
| #14 search API              | Open        | `/api/search` mocked with `tests/fixtures/search/headphones-results.json`. #14 must hash with `src/lib/search/query-hash.ts` |
| #16 search UI               | Open        | `attributes` is only `{ budget }` from the URL until #16 passes the extracted attributes                                     |
| #20 wishlist + guest dialog | Open        | #22 adds the minimal shared `SignInDialog`. The email path still goes through `/sign-in`'s "Check your email" page           |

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
