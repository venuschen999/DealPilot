# #50 Refine search: reopen Search with the current search filled in

## Scope

Issue #50 is a follow-up from the #43 review. Refine search (in the Results summary bar and the "no listings on these platforms" panel) links to `/?q=…` only, and the Search page ignores the URL.

**Acceptance criteria**

- Refine search carries `q`, `qs`, `budget`, `a` and `platforms`.
- The Search page pre-fills Product, Max budget and the Platforms checkboxes from the URL. The URL is untrusted, so it is parsed with the same helpers as Results (`parseResultsParams`).
- Tests reference US-1 / #43.

## Decisions

- **`refineSearchHref({ query, budget, context })`** in `src/lib/search/search-context.ts`. It builds `/?q=…&budget=…` and uses `appendContextParams` for `qs`, `a` and `platforms`.
  - It is pure and unit-tested.
  - The budget is the search's URL budget. A slider move is a ranking preference, not part of the search, which matches how reports treat it.
- **`initialSearch(params)`** in `src/lib/search-form/initial.ts`. It calls `parseResultsParams` and returns the typed fields and platforms.
  - Typed fields: Product from `q`, Max budget from `budget`, and Brand, Size and Color from `a` when it has those string keys. The Search page fills only typed fields, so the shopper can edit and re-extract.
  - Platforms: `null` (all five) when the parameter is absent or invalid.
- **Search page:** `page.tsx` keeps a static shell. The form renders inside `Suspense`; the fallback is the empty form and the inner part awaits `searchParams` (cacheComponents). `SearchForm` and `useSearchFlow` take an optional `initial` and use it as their starting state.
- `qs` and `a` are carried in the link but not shown as an extraction. The second press re-extracts from the pre-filled fields, so attributes are never trusted from the URL as if the model had produced them.

## TDD cycles

| #   | Red test                                                                                                                                                 | Green                                   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 1   | `search-context.test.ts`: `refineSearchHref` carries q, budget, qs, a and platforms; it omits what is absent                                             | helper                                  |
| 2   | `src/lib/search-form/initial.test.ts`: product/budget/brand/size/color/platforms from params; junk is ignored (bad budget, bad platforms, oversized `a`) | helper                                  |
| 3   | `SearchForm.test.tsx`: `initial` pre-fills Product, Max budget, Brand and the platform checkboxes (US-1 / #43)                                           | `SearchForm`, `useSearchFlow`           |
| 4   | `ResultsView.test.tsx`: both Refine search links carry the whole search                                                                                  | `QuerySummary`, `NoListingsOnPlatforms` |

## Checks

- Gate, coverage, audit.
- Browser check: Results with platforms=AMAZON and a budget → Refine search → the Search form shows the product, the budget and Amazon only. The `/` shell still prerenders (production build route table).

## Results

- Gate passes: lint (0 errors), format, typecheck, 1031 tests. Coverage with the test database passes both thresholds. `npm audit --audit-level=high` exits 0.
- Production build: `/` is still `◐` (partial prerender), so the empty form remains the static shell.
- **Browser check (production build, fixture search):**
  - **Refine search:** opening Results with `budget=200`, `qs`, `a={brand: AuraSound, color: Black, features: [ANC]}` and `platforms=AMAZON,TARGET`, then clicking Refine search, lands on `/` with:
    - every parameter carried over;
    - Product "wireless headphones", Max budget 200, Brand AuraSound, Color Black;
    - only Amazon and Target checked.
  - **Plain `/`:** an empty form with all five platforms checked.
  - **Junk parameters** (`budget=1e3`, `platforms=MOON`, broken `a`): ignored. A `<script>` in `q` only shows up as plain text in the Product field.
