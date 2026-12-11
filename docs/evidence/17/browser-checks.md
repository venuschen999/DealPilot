# #17 browser checks: Playwright MCP (`@playwright/mcp@0.0.86`, --isolated), session rooted at the worktree, 2026-12-11

> Repository copy note: to keep the repo small, only `scroll-390-budget150-06.png`, `scroll-1440-bottom.png` and `scroll-1440-jump.png` of the Run 4 viewport captures are committed. The other scroll screenshots listed below were taken but are not in the repository. Local paths are replaced with `<project>`/`<scratchpad>`.

Target: http://localhost:3000, a production `next start`. `/api/search` does not exist (#14 open), so every check except (f) mocks it with `page.route('**/api/search')`, status 200, body `{listings, failedSources}`. The listings are the 7 from `tests/fixtures/search/headphones-results.json` without `_note`, embedded inline in `browser_run_code_unsafe`: the MCP refuses script files outside the worktree and `.playwright-mcp`. Every screenshot below is from a page with the mocked route, except `error.png`, where the route was left unmocked.

## Run history (what went wrong)

- **Run 1 (23:01–23:06 UTC):** checks (a)–(f) and (h) ran. At 23:02:43 UTC the `feature-reviewer` subagent ran `npm run build`, which replaced `.next/` under the running server. The old CSS chunk `17zy0lie0fqqe.css` and a font then returned HTTP 500, so the page rendered unstyled. The screenshots from that run were unusable and have been overwritten. Also, the first `desktop-partial-failure.png` (taken before the rebuild) showed "Best quality" pressed with AuraSound 63, while the DOM read seconds earlier showed Default pressed with AuraSound 61. I could not explain that. That file is overwritten too.
- **The parent session restarted the server on the 23:02 build.** I did not run any build.
- **Run 2 (23:06–23:10 UTC):** everything below. CSS loaded (`0ekx72p99_8mc.css`, 65 rules; body font Inter). `document.visibilityState` was "visible" and `document.hasFocus()` was true.
- A Playwright call that times out appears to restart the MCP browser: the page went to about:blank and Node-side globals were lost. One such timeout happened in run 1 (`getByRole('slider', {name:/price/i})`). That call is not used for any result.

## Results (run 2)

| Check                                                             | Result                                                             | Exact observation                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a) `/results?q=wireless%20headphones`, 1440×900, partial failure | Pass                                                               | 7 `article` cards; Default `aria-pressed=true` (before and after the screenshot). Order and score: #1 AuraSound Q45 [61], #2 Vellum H7 [54], #3 Brio Lite [53], #4 Vellum H7 Open Box [52], #5 Kestrel [49], #6 Nova [30], #7 AuraSound Renewed [29]. Badges: BEST OVERALL (AuraSound Q45), TOP RATED (Kestrel), LOWEST PRICE (Nova). Notice: "Some sources didn't respond / Google Shopping timed out. Showing listings from the other sources." |
| (b) Price 100, Quality 0, Popularity 0                            | Pass                                                               | ranges ["100","0","0"] (budget range 230). Order: #1 Nova [100], #2 Brio Lite [94], #3 AuraSound Renewed [59], #4 Vellum H7 [53], #5 Vellum Open Box [47], #6 AuraSound Q45 [29], #7 Kestrel [0]. Order changed = true.                                                                                                                                                                                                                           |
| (c) "Lowest price" preset                                         | Pass                                                               | aria-pressed: Default=false, Balanced=false, **Lowest price=true**, Best quality=false, Most popular=false. Sliders 70/20/10. Order: Brio [75], Nova [70], Vellum H7 [53], Vellum Open Box [49], AuraSound Renewed [46], AuraSound Q45 [42], Kestrel [21].                                                                                                                                                                                        |
| (d) type 150 in "Max budget in dollars"                           | Pass                                                               | Section "Over your $150.00 budget" lists AuraSound Q45 · Amazon · $179.99 and Kestrel Studio ANC Pro · Walmart · $229.00. The ranked list keeps 5 listings, including **Vellum H7 (Open Box) $149.00 at #4 [49]**.                                                                                                                                                                                                                                |
| (e) empty (`listings: []`)                                        | Pass                                                               | 0 cards. "No listings found for “wireless headphones” / Try fewer words or a different product name. / Start a new search".                                                                                                                                                                                                                                                                                                                       |
| (f) unmocked route                                                | Pass                                                               | `POST /api/search` → 404. "Search is unavailable right now / We couldn't load listings. Check your connection and try again." plus a "Try again" button.                                                                                                                                                                                                                                                                                          |
| (g) 390×844                                                       | Pass                                                               | results page with the fixture: `scrollWidth 375 <= clientWidth 375` (clientWidth is 375 because headed Chrome draws a 15 px vertical scrollbar; innerWidth 390), 0 elements extend past clientWidth, 7 cards. Same with budget 150: 375 <= 375. Error state at 390: 390 <= 390.                                                                                                                                                                   |
| (h) `/api/search` requests across (a)–(d)                         | Pass                                                               | **1** (page `request` listener) and 1 routed, for one page load spanning (a), (b), (c), (d). The latency page (i) also made 1 request before and after its 80+ slider changes.                                                                                                                                                                                                                                                                    |
| (i) latency, 200 synthetic listings                               | Measured. **p95 is borderline: run 1 is over 100 ms, run 2 under** | see below                                                                                                                                                                                                                                                                                                                                                                                                                                         |

### (i) latency details

- **Synthetic data:** 200 listings, deterministic LCG seed 17; price 22.58–399.15, rating 3.5–5.0, reviews 535–49,917. Platforms are cycled, all urls https. 200 cards rendered, 1 `/api/search` call.
- **Method:**
  - Set the Price range input's value with the native `HTMLInputElement.prototype.value` setter, then dispatch a bubbling `input` event.
  - `t0 = performance.now()` just before the set. Record `t1` at the next `requestAnimationFrame` callback and `t2` at one more rAF.
  - 40 runs per batch, 50 ms gap between runs. Values alternate 100/5/90/15/80/25/…
  - Headed Chromium, 1440×900, visible and focused for the whole batch.
- **Validity check:** React received the events (`aria-valuetext` changed "45, 39% of score" → "100, 59% of score"). In 6 extra transitions, every one changed the list (1,190 changed card positions or scores in total). The #1 card never changes in this dataset: synthetic #45 ($23.12, 5.0★, 26,941 reviews) maxes every factor and scores 100 at any weights.

| Batch | input → next rAF (median / p95 / max) | input → 2nd rAF (median / p95 / max) | 2nd-rAF runs > 100 ms             |
| ----- | ------------------------------------- | ------------------------------------ | --------------------------------- |
| 1     | 11.70 / 15.40 / 116.70 ms             | 40.65 / **108.00** / 116.80 ms       | not counted (p95 108 implies ≥ 2) |
| 2     | 11.35 / 14.50 / 72.90 ms              | 40.35 / 97.10 / 114.10 ms            | 1 of 40                           |

p95 = 38th of 40 sorted values. In batch 2 the 2nd-rAF time spikes to about 92–114 ms on every 5th run (raw: 73.1, 44.5, 96.7, 42.5, 38.6, 45.2, 35.1, 96.3, 36.5, 35.1, 39.7, 43.5, 97.1, 39.7, 37.6, 41.7, 39.7, 92.6, 35.1, 34.1, 39.2, 40.2, 114.1, 40.5, 35.7, 41.2, 35.5, 95.1, 38.8, 37.2, 43.2, 38.3, 95.8, 40.6, 37.9, 42.0, 41.5, 99.4, 36.2, 33.6). The spikes look tied to particular weight transitions, probably large re-orders of the 200 cards; that is not verified. **Conclusion:** the median is far under 100 ms, but the tail sits right at the 100 ms budget with 200 rendered cards (batch 1 p95 108 ms; max 114–117 ms in both batches). AC2's "≤ 100 ms" holds at the median and in batch 2's p95, not in batch 1's p95 or either max.

## Screenshots, `docs/evidence/17/` (run 2, styled; route mocked except error.png)

| File                        | Size (px) | Shows                                                      |
| --------------------------- | --------- | ---------------------------------------------------------- |
| desktop-partial-failure.png | 1425×2079 | (a) Default preset, failure notice, 7 cards with badges    |
| price-only.png              | 1425×2079 | (b) Price 100 / Quality 0 / Popularity 0                   |
| preset-lowest-price.png     | 1425×2079 | (c) Lowest price pressed                                   |
| budget-150.png              | 1425×1727 | (d) "Over your $150.00 budget"                             |
| empty.png                   | 1440×900  | (e) empty state                                            |
| error.png                   | 1440×900  | (f) unmocked → "Search is unavailable right now"           |
| mobile-390.png              | 375×5369  | (g) 390 px default results (15 px scrollbar → 375 content) |
| mobile-390-budget-150.png   | 375×4452  | (g) 390 px with budget 150                                 |

## Console errors (run 2)

- `GET /compare?_rsc=…` 404: the header's "Compare" link is prefetched; `/compare` belongs to another issue and doesn't exist yet.
- `https://serpapi.com/images/fixture/1001.webp` `ERR_BLOCKED_BY_CLIENT`: the MCP's `--allowed-origins` blocks it, and the card shows its placeholder.
- `POST /api/search` 404 in (f) (expected).

## Side effects

- Added `docs/evidence/17/` (8 PNGs, uncommitted).
- `.playwright-mcp/` (MCP console logs, untracked) was left alone, per the parent session.
- No source edits, no commits, no build.

---

## Run 3 (after 51f6083), 2026-12-11 ~23:2x UTC

**Server:** :3000 restarted by the parent session on a fresh production build of HEAD `51f6083`. I did not build or restart anything. CSS `2h-9ov2uejsa_.css` loaded (65 rules). The ranked `<li>` computes `content-visibility: auto` with `contain-intrinsic-size: auto 220px`.

### (i) latency: same method and data as run 2

- **Data:** 200 synthetic listings, LCG seed 17. Price 22.58–399.15, rating 3.5–5.0, reviews 535–49,917. 200 cards rendered.
- **Method:** native value setter plus a bubbling `input` event on the Price range. 40 runs per batch, the same value sequence (100/5/90/15/80/25/…), 50 ms gap. `t1` is the next rAF and `t2` the one after it. 2 consecutive batches on one page load.
- **Visibility:** `document.visibilityState` was "visible" and `document.hasFocus()` was true throughout both batches.
- **Requests:** `/api/search` was called 1 time before and after both batches. The final `aria-valuetext` was "45, 39% of score" (React received the events).

| Batch | input → next rAF (median / p95 / max) | input → 2nd rAF (median / p95 / max) | 2nd-rAF runs > 100 ms                               |
| ----- | ------------------------------------- | ------------------------------------ | --------------------------------------------------- |
| 1     | 14.70 / 24.70 / 101.10 ms             | 29.45 / 81.70 / 103.00 ms            | 1 of 40 (run 1, the first input of the page: 103.0) |
| 2     | 14.25 / 18.80 / 23.40 ms              | 27.20 / 77.50 / 81.00 ms             | 0 of 40                                             |

Raw 2nd-rAF values:

- b1: 103, 38, 27.9, 32, 29.5, 84.1, 29.8, 24.4, 25.6, 20.6, 76.9, 36.2, 33, 42.5, 33.7, 80.9, 33.2, 23, 26.9, 20.1, 31.2, 36, 27.7, 81.7, 29.5, 24.5, 27.6, 22.7, 73.9, 23, 22.4, 32.3, 25.9, 75.8, 29.4, 24.6, 28.1, 24.6, 26.4, 23.2
- b2: 33.4, 77.2, 29.6, 26.5, 29.3, 24.6, 72.9, 26, 21, 23, 23.3, 77.1, 30.3, 27.8, 30.2, 23.8, 24.6, 26.8, 21.5, 31.6, 27, 28.6, 77.5, 30.9, 24.7, 29.5, 24, 81, 25.3, 19.5, 27.4, 28.6, 79.1, 31.7, 23.9, 28.9, 23.3, 25, 25.8, 19.1

**Compared with run 2 (before 51f6083):**

- 2nd-rAF median: 40.65 / 40.35 → 29.45 / 27.20 ms.
- 2nd-rAF p95: 108.0 / 97.1 → 81.7 / 77.5 ms.
- 2nd-rAF max: 116.8 / 114.1 → 103.0 / 81.0 ms.
- The periodic spikes (every 5th run) remain but dropped from about 92–114 ms to about 73–84 ms.
- The only run over 100 ms in run 3 is the first input after page load (103.0 ms).
- On this data, p95 is now under 100 ms in both batches. The single 103 ms run is the first input after load.

### Screenshots retaken (fixture, `/api/search` mocked, partial failure)

- `desktop-partial-failure.png` (1440 wide): the preset row now shows 4 chips (Balanced, Lowest price, Best quality, Most popular), all `aria-pressed=false` at 30/45/25. 7 cards; order and scores unchanged (AuraSound 61, Vellum H7 54, Brio 53, Vellum Open Box 52, Kestrel 49, Nova 30, Renewed 29). Notice present. The full-page screenshot renders every card, so content-visibility did not blank the off-screen cards in the capture.
- `preset-lowest-price.png`: Lowest price=true, the others false; sliders 70/20/10; order Brio 75, Nova 70, Vellum H7 53, Vellum Open Box 49, Renewed 46, AuraSound 42, Kestrel 21.

Other observations from the same load:

- The count line has `aria-live="polite"`. It reads "7 listings · no budget set", then "5 within budget · 2 over budget" at budget 150. A second empty `aria-live="assertive"` region also exists on the page; its source was not identified.
- The budget slider `aria-valuetext` is "No limit", then "$150.00".
- Over-budget links are 44 px tall (both).
- `/api/search` was called once for the whole desktop sequence.

### (g) 390×844, re-check

- Default results: `scrollWidth 375 <= clientWidth 375` (innerWidth 390; 15 px scrollbar), 0 elements overflow.
- With budget 150: 375 <= 375, 0 overflow.
- Retook `mobile-390.png` and `mobile-390-budget-150.png`.

### Console (run 3)

The same 2 known errors as run 2 (`/compare?_rsc` 404 prefetch, serpapi image blocked by allowed-origins).

---

## Run 4 (content-visibility check, 2d9f61b), 2026-12-11

**Server:** :3000 is serving the parent session's fresh build of HEAD `2d9f61b` (includes `4f8880c` `max-sm:[contain-intrinsic-size:auto_460px]` and the origin/main merge). I did not build, restart or edit any source. `/api/search` was mocked: the 7-listing fixture plus the google-shopping timeout for the 390 px checks; 200 synthetic listings (seed 17, as in run 3) for 1440 px. The page was visible and focused throughout.

### 1. Full-page screenshots at 390×844: do all cards render?

- **No, not in Playwright's full-page capture.** Measured at capture time on a fresh load: only cards #1 and #2 had rendered content. `article.checkVisibility({contentVisibilityAuto:true})` was true for #1 and #2 and false for #3–#7 (default page) or #3–#5 (budget 150). The skipped `<li>`s use the 460 px placeholder (the 4f8880c value applied: h = 460). Their real heights are 517–619 px.
- Playwright's `fullPage` capture paints the page beyond the viewport without ever scrolling, so those `<li>`s are never "relevant to the user" and stay unpainted. That is exactly what the run 3 `mobile-390-budget-150.png` showed: a blank gap after #2, then the "Over your $150.00 budget" box. This is a capture artifact. It is not what a scrolling user sees (sections 2 and 3).
- Files:
  - `mobile-390-raw.png` and `mobile-390-budget-150-raw.png`: the honest full-page captures; blank after card #2.
  - `mobile-390.png` and `mobile-390-budget-150.png` (replaced): **capture-only override.** I injected `li { content-visibility: visible !important; }` via `page.addStyleTag` just for the screenshot and removed it afterwards. With it, all cards report rendered (7/7 and 5/5) and the images show every card. They show the layout, not the app's default paint behaviour.
- Side effect visible in the raw captures: before a card has been rendered, the document is shorter than its final height. At budget 150 it was 4086 px before scrolling and 4408 px after. Each card's placeholder (460 px) is replaced by its remembered real size once it has rendered (`auto` keyword), so the page grows while scrolling down.

### 2. User-like scroll at 390×844 (`scrollBy(0, 400)` per step, 100 ms wait, fixture)

- **Default page:** 13 steps, y = 0 → 4473 (bottom). In-view cards per step: [], [], [1], [1,2], [1,2], [2,3], [2,3,4], [3,4,5], [4,5], [5,6], [5,6,7], [6,7], [6,7]. **Blank in-view cards: none at any step.**
- **Budget 150:** 10 steps, y = 0 → 3564 (bottom). In-view: …, [2,3], [2,3,4], [3,4], [4,5], [4,5]. **Blank in-view cards: none at any step.**
- After scrolling, cards that have left the viewport go back to skipped (e.g. #1–#3 false at the bottom) while keeping their remembered real heights.
- Viewport screenshots: `scroll-390-default-{00,02,04,06,08,10,12}.png` and `scroll-390-budget150-{00,02,04,06,08}.png`. I viewed `scroll-390-budget150-06.png`: cards #3 and #4 are fully painted.

### 3. 1440×900, 200 synthetic listings

- **Stepwise scroll:** `scrollBy(0, 400)` × 120 steps to the bottom. At each step I checked in-view cards at the 1st rAF, at the 2nd rAF and after 100 ms. **0 blank in-view cards at any of the three checkpoints in all 120 steps.** Document height grew 47,550 → 48,880 px as cards rendered at their real size. Screenshots: `scroll-1440-002…020.png` (every 2 steps for the first 20) and `scroll-1440-bottom.png`.
- **Jump `window.scrollTo(0, document.body.scrollHeight)` from the top:** the in-view cards #197–#200 were **skipped (not rendered) at the 1st and 2nd rAF after the jump** and rendered by 100 ms. The final position was at the bottom (y 47,980, docH 48,880). Screenshot `scroll-1440-jump.png` was taken after the 100 ms check and shows rendered cards. A jump to the middle (y 24,440) behaved the same way: #100–#104 skipped at rAF 1 and 2, rendered by 100 ms.
- **Jump timing, 10 programmatic jumps** to the bottom, ½, ¼, ¾ and top: in-view skipped cards per rAF were [4,4,0], [5,5,0], [4,4,0], [0], [5,5,0], [4,4,0], [5,5,0], [4,4,0], [3,3,0], [5,5,0]. They cleared at the **3rd rAF, 30.4–49.0 ms** after the jump (the one jump to the top where the cards were already rendered cleared at the 1st rAF).

### 4. Would a user ever see a blank card inside the viewport?

- **Normal scrolling** (wheel, touch, keyboard arrows; simulated as 400 px steps at 390 and 1440 px): **no.** Every in-view card was rendered at every check, including the very first frame after each step. Chromium renders `content-visibility:auto` content somewhat before it enters the viewport, so 400 px steps never outran it.
- **A long jump** (scrollbar drag far down, End key, Home from deep down, in-page anchor, `scrollTo`): **yes, briefly.** For two rAF ticks after the jump, the cards that land in view are still in the skipped state. They become rendered at the 3rd tick, about 30–49 ms later.
  - Inference, not verified: `checkVisibility` read in the 2nd rAF still reporting skipped means at least one frame (about 16 ms), possibly two, was painted with those cards empty. I could not capture that frame: Playwright screenshots take longer than a frame.
  - The placeholder height jump at 390 px is also visible as scrollbar resizing on first scroll-through, as the earlier review predicted (4086 → 4408 px).
- **Full-page screenshots / print-like captures:** cards below the first viewport stay blank unless the content has been rendered. That affects evidence capture (and probably print), not normal viewing.

### Files added/replaced in `docs/evidence/17/` this run

`mobile-390.png`, `mobile-390-budget-150.png` (override, replaced); `mobile-390-raw.png`, `mobile-390-budget-150-raw.png` (honest full-page); `scroll-390-default-*.png` (7); `scroll-390-budget150-*.png` (5); `scroll-1440-*.png` (12). I also produced one unrequested `mobile-390-budget-150-after-scroll.png` and deleted it again. The `.md` files in that folder were not written by me.
