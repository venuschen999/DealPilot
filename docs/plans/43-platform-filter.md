# #43 Platform filter (Amazon, eBay, Walmart, Best Buy, Target)

## Scope

Issue #43 asks for:

- Platform checkboxes, all on by default, that filter listings client-side with no new API call.
- The selection kept in the URL (`platforms=`), so Results and Compare round-trip it like `qs` and `a`.
- A decision on where the control lives, per DESIGN.md.
- Admin source toggles (#23) stay separate: they apply to everyone, while this filter is per shopper.

## Explore findings

- DESIGN §4.1 (Search) lists "**Platforms** checkboxes: Amazon, eBay, Walmart, Best Buy, Target" between the attributes panel and **Find deals** (`01-search.png`). DESIGN §4.2 (Results) has no platform control, only "5 platforms searched" in the query summary.
- `resultsHrefFor()` (`src/lib/search-form/attributes.ts`) builds `/results?q&qs&budget&a`. `parseSearchContext()` and `appendContextParams()` (`src/lib/search/search-context.ts`) carry `qs` and `a` through Results ↔ Compare.
- `ResultsView` ranks `state.data.listings`, and `CompareView` selects from the same array. Both get `context`.
- `QuerySummary` counts platforms and listings from what it is given.
- Listings can also be `OTHER` (brand-run stores), which no checkbox names.

## Decisions

- **Where:** on Search, as DESIGN §4.1 says. It travels in the URL. Results and Compare apply it. To change it, start a new search from Search. Refine search doesn't pre-fill the form yet; that is #50. No control is added on Results, because DESIGN has none.
- **URL:** `platforms=AMAZON,EBAY` (Platform enum names, comma-separated).
  - Absent means all platforms, so old links and the default produce no parameter.
  - Unknown names are dropped. If nothing valid is left, it means all platforms, so a bad link never empties the page.
  - All five checked writes no parameter.
- **What it filters:**
  - All five on (the default) means no filter, and brand-run `OTHER` stores stay in.
  - With any platform unchecked, only the checked platforms are shown. `OTHER` is dropped too: a shopper who picks "Amazon only" expects only Amazon.
- **Before ranking:** filtered-out listings are treated as not searched. They are removed before `rankListings`, so the price range, ranks, badges and explanations cover only what the shopper chose. The search request is unchanged (same queries, same cache entry, no new API call).
- **Search validation:** at least one platform must be checked. Otherwise Find deals shows "Choose at least one platform." under the group.
- **Empty after filtering:** a panel says "No listings from {platform names} for “{query}”" and links to Refine search.
- **Accessibility:** a `<fieldset>` with the legend "Platforms", real checkbox inputs with labels, 44 px rows, and the error tied to the group with `aria-describedby`.

## TDD cycles

| #   | Area            | Red test                                                                                                                                                                                                | Green                                                       |
| --- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1   | URL and filter  | `src/lib/search/platforms.test.ts`: parse (absent, valid, unknown, empty, repeated), param (all → none), filter (all keeps OTHER; subset drops OTHER). `search-context` and `resultsHrefFor` round-trip | `platforms.ts`, `SearchContext.platforms`, `resultsHrefFor` |
| 2   | Search          | `SearchForm.test.tsx`: five checkboxes on by default; unchecking writes `platforms=`; none checked shows the error and does not navigate                                                                | checkboxes in `SearchForm`, state in `use-search-flow`      |
| 3   | Results/Compare | `ResultsView.test.tsx`: only chosen platforms are ranked (hand-worked ranks); empty panel; `CompareView` drops ids from unchosen platforms                                                              | filter in `SearchResults` / `CompareView`                   |

Then the gate, a browser check of Search → Results → Compare at 390 and 1440 px (search mocked with the fixture), and the findings.

## Done checklist

- [x] Tests named `#43 …` / `DESIGN §4.1 …`
- [x] Gate plus coverage with the test DB (915 tests, 98.4% lines); `npm audit --audit-level=high`
- [x] Browser check
- [ ] Findings section added

## Findings

The browser check ran on a local production build (the dev server is still blocked by the stale Turbopack cache). `/api/search` was served the fixture by Playwright, and extraction fell back to the typed fields with no API key. At 1440 and 390 px:

- Search shows the Platforms group under the form, as in `01-search.png`. At 390 px it wraps onto two rows. Each label row is 44 px.
- With only Amazon and Target checked, Find deals opened `/results?…&platforms=AMAZON,TARGET`. The page ranked Brio, then Aura, then Vellum, matching the hand-worked unit test, and the summary read "2 platforms · 3 listings found · 1 exact match".
- Selecting two and opening Compare kept `platforms=AMAZON,TARGET`. Back to Results kept it too.

### Independent review (feature-reviewer, at `c7cdb0f`): approve with nits

1. **Low, follow-up #50.** Refine search reopens Search with nothing pre-filled, so the current platforms are lost. `qs`, `a` and `budget` were already lost the same way before #43. The plan wording is corrected.
2. **Low, fixed.** The empty "No listings from …" panel hid failed-source notices. It now renders `SourceFailureNotice` (US-2 AC2). There are red and green tests.
3. **Low, follow-up #51.** Pending `save=` / `report=` actions don't resolve when a search comes back empty, with or without the filter. The gap existed before #43.
4. **Low, fixed.** The Results and Compare page keys now include `platforms`, so a URL that changes only `platforms` remounts the view.
5. **Low, fixed.** "Choose at least one platform." is now `role="alert"`, because nothing moves focus when it is the only error. There are red and green tests.
