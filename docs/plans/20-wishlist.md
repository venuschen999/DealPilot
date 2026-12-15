# Plan: #20 feat(wishlist): save listings, wishlist page and guest sign-in dialog

## Context

US-7 (PRD): the heart saves a listing. A guest who taps it sees a sign-in dialog on the same page ("Sign in to save {product} to your wishlist"); after signing in, the item is saved automatically and a confirmation appears. Rows show current price, price when saved, and an Open listing link in a new tab. Shoppers can access only their own wishlist. DESIGN §3 (heart button), §4.2 (guest dialog and the green "Signed in as {email}. {Product} was saved to your wishlist." banner), §4.5 (wishlist rows, Sort by), §4.6 (empty state with "Top picks from your last search"), §2 header (♥ Wishlist (n), filled when n > 0). Screens: `04-wishlist.png`, `04b-wishlist-empty.png`, `02d-sign-in-dialog.png`.

Acceptance criteria (issue #20):

1. A guest heart opens "Sign in to save {product} to your wishlist"; after sign-in the item is saved and confirmed
2. Rows show current price, price when saved and Open listing (new tab)
3. GET/POST/DELETE /api/wishlist check ownership server-side; shoppers see only their own items
4. The empty state matches DESIGN.md

## Explore findings

- `WishlistItem` already exists (#13): unique `(userId, url)`, `priceAtSave`, nullable `priceNow`, `snapshot` JSON, `savedAt`, cascade on user delete. No migration is needed.
- #22 built the pieces this reuses: `SignInDialog` (takes a title, reason and callback URL), the pending-action URL pattern (`report=<id>` → `callbackWithPendingReport` / `dropPendingReport`), and `requireUserForApi()` for route handlers. `/wishlist` is a guarded placeholder page.
- The header's `AccountNav` already shows a Wishlist link for signed-in users, but without a count.
- `/api/search` has injectable deps (`getUserId`, `recordSearch`), so a price refresh can be added the same way. `listRecentSearches` (#21) gives the last search for the empty state.

## Decisions

- **API** (Zod in the same folder, `{ error }` on failure, user id only from the session):
  - `GET /api/wishlist` returns the user's own items, newest first.
  - `POST /api/wishlist` takes `{ listing, dealScore? }`, with the listing validated by `listingSchema`. It returns 201 `{ id }`, or 200 with the existing id when the same URL is already saved, so a double tap or retry never makes a second row. `priceAtSave` and `savedAt` keep the first save.
  - `DELETE /api/wishlist/:id` uses `deleteMany({ where: { id, userId } })`, so another user's id is a 404, same as a missing one: nothing reveals that the item exists. Success is 204.
  - Guests get 401 everywhere. Bodies are capped at 16 KB, like `/api/flags`.
- **Current price:** a signed-in shopper's `/api/search` updates `priceNow` on _their own_ saved items whose URL is in the results. That's one `findMany` on their URLs, then updates for the matches only. It fails soft: a database error never breaks search. Until a later search sees the listing, the current price equals the price when saved ("No change"). There's no `priceCheckedAt` column, so the subtitle reads "{n} saved products · prices update when you search" instead of the mockup's "prices last checked today".
- **Deal score on rows:** the score the shopper saw is stored in the snapshot as `dealScoreAtSave` (an integer 0–100, optional). Rows say "Saved Nov 21 · Deal score 61", and "Deal score" sorting uses it. It only affects the shopper's own view, and nothing ranks or compares by it, so taking it from the client is safe. The mockup's "Over current budget" note is left out, because the wishlist page has no budget.
- **Sort by** (Recently saved / Price: low to high / Deal score) lives in the URL as `?sort=`, read on the server; an unknown value means Recently saved. Rows show the price change: "↓ $10.00 since saved" (`deal` color), "↑ $10.00 since saved", or "No change".
- **Heart on Results cards:** a 44×44 icon button with `aria-pressed` (CLAUDE.md) and a fixed `aria-label` "Save {title} to wishlist". DESIGN's "Save to wishlist" / "Remove from wishlist" pair would change the name while `aria-pressed` flips, which reads twice; the pressed state carries saved/not saved instead. Filled `heart` when saved, outline otherwise. `page.tsx` passes the user's saved URL→id map. Tapping toggles optimistically and rolls back with an inline alert if the request fails.
- **Guest heart:** `SignInDialog` "Sign in to save {product} to your wishlist", with the callback URL carrying `save=<listing id>` and the budget on screen (like `report=`). Back on Results signed in, the pending save runs once when the listings load. The green banner "Signed in as {email}. {Product} was saved to your wishlist." (dismissible, `role="status"`) appears above the results, and `save=` is removed from the URL. If the listing is gone, a muted note says it couldn't be saved; nothing is saved by guesswork.
- **Header:** "♥ Wishlist (n)", with the heart filled when n > 0 and outline at 0. The count is read with the session.
- **Empty state (DESIGN §4.6):** outline heart tile, "Your wishlist is empty", the explainer, "Tap ♡ on any product to save it", Browse results (primary, the last search) and Start a new search. "Top picks from your last search" re-runs the last search through `/api/search` (served from the 30-minute cache when fresh, without recording history), ranks it with the shopper's default weights, and shows the top 3 with heart buttons. With no history, that section is left out.
- **Left for follow-ups (issues opened with the PR):** the dialog's in-place "Check your email" state (the email form still goes to `/sign-in`'s check-email page and the magic link returns with `save=`, so the save still completes); the "Saved ♥" row on Compare.

## TDD cycles

| #   | AC      | Red test                                                                                                                                                                                                                     | Green                                                        |
| --- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 1   | AC2     | `src/lib/wishlist/rows.test.ts`: price change (down/up/none, cents), "Saved {date} · Deal score n", sort orders and stable ties, sort param parsing                                                                          | `priceChange()`, `savedLine()`, `sortItems()`, `parseSort()` |
| 2   | AC3     | `src/app/api/wishlist/schema.test.ts`: listing required and https, dealScore 0–100 integer, unknown keys stripped                                                                                                            | `saveRequestSchema`                                          |
| 3   | AC3     | `src/lib/db/wishlist.test.ts` (test DB): save is idempotent per (user, url); list is own-only, newest first; remove by another user deletes nothing; savedUrls; count; refreshPrices touches only that user's matching items | `src/lib/db/wishlist.ts`                                     |
| 4   | AC3     | `src/app/api/wishlist/route.test.ts` and `[id]/route.test.ts` (session and db mocked): 401, 400, 413, 201/200, GET own, DELETE 204/404                                                                                       | route handlers                                               |
| 5   | AC2     | `src/app/api/search/handler.test.ts`: a signed-in search refreshes saved prices; a guest's doesn't; a failure never breaks search                                                                                            | `refreshSavedPrices` dep                                     |
| 6   | AC1     | `src/app/results/SaveButton.test.tsx` + `ResultsView.test.tsx`: heart toggles with aria-pressed; guest gets the dialog with the save= callback; save= saves once, shows the banner and is dropped from the URL               | `SaveButton`, `pending-save.ts`, page wiring                 |
| 7   | AC2/AC4 | `src/app/wishlist/WishlistView.test.tsx`: rows (prices, change, Open listing new tab, Remove), sort select, empty state copy and actions, top picks from the last search                                                     | wishlist page                                                |
| 8   | header  | `src/components/Header.test.tsx` or a helper test: count and filled/outline heart                                                                                                                                            | `AccountNav`                                                 |

Then a browser check at 390 px and 1440 px (the local DB holds a signed-in session made by the dev magic link; the search fixture is served by Playwright) and the README env table (no new variables).

## Done checklist

- [x] Each AC has tests named `US-7 AC…` / `#20 AC…`
- [x] `npm run lint && npm run format:check && npm run typecheck && npm test` pass, plus coverage with the test DB (873 tests, 98.3% lines)
- [ ] Browser check at 390 px and 1440 px: **not done** (see below)
- [x] Follow-up issues opened (#46, #47)
- [x] Findings section added

## Findings

Independent review (feature-reviewer agent) of the branch at `9d2f27d`:

1. **High, fixed.** Calling `router.refresh()` after a heart tap, to update the header count, re-rendered Results with new but equal props. `useSearch` keyed on the `extraQueries` array, so every tap re-ran `/api/search`. That recorded history again, used up the 20-per-10-minutes limit and could call the provider. After about 20 taps, the list was replaced by "Too many searches". Fixed in `2f4a08f`:
   - The header count now hears about saves and removals through a window event (`src/lib/wishlist/count-events.ts`). A fresh server count resets the local adjustments.
   - `useSearch` keys on the query content.
   - A regression test re-renders Results with props built by `parseResultsParams` and checks that only one search runs. It fails without the fix.
2. **Low, fixed.** On an empty `/wishlist`, the top-picks search could run twice after a refresh, because it keyed on the weights object. It now keys on the weight values.
3. **Low, fixed.** A heart tap while a DELETE was in flight could start a save that the DELETE then removed, leaving the heart pressed with an id that no longer exists. Taps now wait for the removal to finish. There is a test, and it fails without the fix.
4. **Low, fixed.** A failed history or weights lookup broke the whole `/wishlist` page. These lookups now fail soft, as the Results page's do.
5. **Low, fixed.** The DELETE `:id` is now checked with `itemIdSchema` (Zod), as CLAUDE.md requires.

Still accepted: every visit to an empty wishlist re-runs the last search once. The 30-minute cache serves it when it is fresh, and it counts toward the rate limit.

### Browser check not done

The local dev server returns 500 on every page: "Cannot find module …/@tailwindcss/turbopack/dist/index.js". The package was partly installed (`dist/index.mjs` was missing). `npm ci` restored it, but a restarted server still fails, probably because of a stale Turbopack cache in `.next/dev`. Clearing that cache was not permitted from the session. Layout and copy are covered by the RTL tests. Check `/wishlist` (rows, empty state, top picks) and the header count at 390 px and 1440 px on the Vercel preview before merging, or locally after `rm -rf .next/dev`.
