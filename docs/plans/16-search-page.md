# Plan: #16 feat(ui): Search page with photo upload and editable attributes

## Context

US-1 (PRD): the shopper searches by product name or photo, with optional Features, Budget, Brand, Size and Color. Extracted attributes and the generated query are shown and editable before results load. The UI follows DESIGN.md §4.1 and `docs/design/screens/01-search.png`.

Acceptance criteria (issue #16):

1. A product name or an image is required; Features, Budget, Brand, Size and Color are optional
2. Invalid image type or size shows an inline error
3. Extracted attributes and the generated query are editable before results load
4. Works at 390 px wide with labeled inputs

## Explore findings

- `/` is a placeholder (`src/app/page.tsx`). `POST /api/extract` (#15) returns `{ attributes, queries (1–3), source }`.
- `/results` reads only `q` (plus `budget`, `w`, `report`). `searchQueriesFor(q)` returns `[q]`, and `useSearch(query)` sends that to `/api/search`.
- **#22 contract (docs/evidence/22-listing-flags.md):** once #16 generates queries, Results must send `/api/flags` the same `queries` array it sent `/api/search`, plus the extracted attributes, which today are only `{ budget }`.
- **Compare re-runs the search** from `q` (`compareHref` / `resultsHref` in `src/lib/compare/compare-params.ts`). If Results searched with 3 generated queries and Compare re-ran with only `q`, some selected listing ids wouldn't exist in Compare's results. The extra queries have to travel through those links too.
- Component tests use Testing Library + jsdom (`// @vitest-environment jsdom`), as in `ResultsView.test.tsx`. No new dependencies are needed.
- Vercel's 4.5 MB request limit means photos are downscaled in the browser before upload (#15 findings). jsdom has no canvas, so the resize sizing is a pure, tested function, and the canvas call is a thin wrapper.

## Decisions

- **Flow (two steps, one button):**
  - **Find deals** first calls `/api/extract` and shows the attributes panel ("Attributes extracted from image + description") in place, with the button still reading **Find deals**.
  - Pressing it again goes to `/results`.
  - If the shopper changes any input after extracting, the panel is marked out of date and the next press extracts again.
  - While extracting, the button shows "Reading your item…" and is disabled; the panel is an `aria-live` region.
- **Editing:** **Edit attributes** turns the chips into labeled text inputs (Category, Brand, Color, Size, Connectivity, Use case, features one per line) and the generated queries into up to 3 text inputs. Budget stays the typed Max budget field. Blank values are dropped, at least one query is required, and each query is capped at 200 characters (the `/api/search` rule).
- **Images (AC2):**
  - Client check: a declared type of JPG/PNG/WEBP and size ≤ 10 MB, with an inline error under the dropzone otherwise. The server re-checks the bytes.
  - Then a downscale to ≤ 1568 px on the long side as JPEG (`createImageBitmap` + canvas).
  - If the browser can't decode it, the original goes up when ≤ 4 MB; otherwise the shopper sees an inline error.
  - A preview uses an object URL that is revoked on Replace or Remove.
  - The image is never saved in the browser either.
- **Errors from `/api/extract`:** a 400 shows its message inline (for example, a server-side type rejection); a 422 shows "Type a product name to search"; a 429 shows the wait time; network or other errors show a retry message. A `source: "fallback"` response still shows the panel, with a small "Couldn't analyze automatically — check these" note.
- **Results URL (contract with #17, #19, #22):** `/results?q=<query 1>&qs=<query 2>&qs=<query 3>&budget=<n>&a=<attributes JSON>`.
  - `q` keeps its meaning (display and the first query), so existing links still work.
  - `parseResultsParams` adds `queries` (`[q, ...qs]`, validated with the `/api/search` rule) and `attributes` (`a`, parsed with the flags `attributesSchema`; invalid values are ignored).
  - `useSearch` and `searchQueriesFor` take the full list.
  - `ResultsView` passes those queries and attributes to `ReportMatch`.
  - `compareHref` and `resultsHref` carry `qs` and `a`, and the Compare page parses them, so a round trip keeps the same search.
- **Platforms checkboxes are left out of this issue.** Nothing filters by platform yet: there's no API parameter, and admin toggles are #23. Showing checkboxes that do nothing would mislead shoppers. I'll open a follow-up issue for a Results-side platform filter, unless you'd rather I build it here.
- **Layout (AC4):** one column under 768 px (form fields full width, and Budget/Brand/Size stack), two columns from `md`. Every input has a `<label>`, the dropzone is a real `<input type="file">` behind a label, and touch targets are ≥ 44 px. Tokens only, no hex values.
- **Server/client split:** `page.tsx` stays a Server Component (hero and "How ranking works"); only `SearchForm` is `"use client"`.
- **If a test finds a bug in existing code** (results params, compare links), I'll stop and show you a minimal failing case, then commit it as `[red]` and the fix as `fix(...) [green]`.

## TDD cycles

| #   | AC       | Red test                                                                                                                                                                                             | Green                                  |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 1   | AC1/AC2  | `src/lib/search-form/validate.test.ts`: product-or-image rule, budget text, image type and size messages                                                                                             | `validateSearch()`, `checkImageFile()` |
| 2   | AC2      | `src/lib/search-form/resize.test.ts`: fit within 1568 px keeping the aspect ratio, no upscaling                                                                                                      | `fitWithin()`                          |
| 3   | AC3      | `src/lib/search-form/extract-client.test.ts`: builds the form data, parses 200 / 400 / 422 / 429 / network errors                                                                                    | `requestExtraction()`                  |
| 4   | AC3      | `src/lib/search-form/attributes.test.ts`: chip labels (Category, Color, Feature, Connectivity, Use case, Budget ≤ $), editing to and from text, the `/results` href with `q` / `qs` / `a` / `budget` | `chips()`, `resultsHrefFor()`          |
| 5   | contract | `results-params.test.ts`, `compare-params.test.ts`, `client.test.ts`: parse `qs` and `a`; links carry them; `searchQueriesFor` returns the full list                                                 | params, links, client                  |
| 6   | contract | `ResultsView.test.tsx`: `/api/search` and the report get the same multi-query array and the extracted attributes                                                                                     | `ResultsView` / `useSearch` wiring     |
| 7   | AC1–4    | `src/app/SearchForm.test.tsx` (jsdom): required rule, inline image errors, extract → panel → edit → Find deals navigates with the edited values, stale panel re-extracts, every input labeled        | `SearchForm.tsx`, `page.tsx`           |

Then a browser check at 390 px and 1440 px against the screenshot (Playwright MCP), with fixtures standing in for the APIs (dev server without API keys: extraction falls back).

## Done checklist

- [x] Each AC has tests named `US-1 AC…` / `#16 AC…`
- [x] `npm run lint && npm run format:check && npm run typecheck && npm test` pass
- [x] Browser check at 390 px and 1440 px
- [x] Contract note added to `docs/evidence/22-listing-flags.md`'s pending line, or the plan findings
- [x] Findings section added

## Findings

- **Browser check** (`next build && next start`, no API keys, Playwright at 390×844 and 1440×900): the layout matches `01-search.png` apart from the Platforms row (left out, see above). There's no horizontal scroll at 390 px, and Budget/Brand/Size stack to one column. Submitting empty shows "Enter a product name or upload a photo." on Product. Typing a product, budget 200 and color Black, then pressing Find deals shows the fallback note with Color and Budget chips and the product as the query. A second press navigates to `/results?q=Over-ear+wireless+headphones&budget=200&a={"features":[],"color":"Black"}`. Without `SERPAPI_API_KEY`, `/api/search` returns 503 and Results shows "Search is unavailable right now" with Try again.
- **Fixed during the check:** `PRIMARY_BUTTON` is `inline-flex`, which collapsed the space before the arrow in "Find deals →". The Search button now adds `gap-2`; the shared class is unchanged.
- **Fallback has no Category chip:** the fallback keeps typed fields as entered (PRD), and Product becomes the query rather than a category. With a key, the model fills Category.
- **Not yet checked live:** a real photo extraction (needs `ANTHROPIC_API_KEY`, and the fixtures in `tests/fixtures/anthropic/` are hand-written) and the 4.5 MB Vercel body limit on a preview deploy.
- **Local-only noise:** `next start` on localhost logs Auth.js `UntrustedHost` for `/api/auth/session`, because `AUTH_TRUST_HOST` isn't set locally. Vercel trusts its own host, so production is unaffected and this isn't caused by #16.
- **Follow-up:** a platform filter on Results (issue opened with this PR).
