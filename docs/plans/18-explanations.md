# Plan: #18 feat(ai): explanations with template fallback

## Context

US-6 (PRD): the shopper should know why a product is recommended. The PRD's AI table lists a "Why this rank" sentence per card and a 3-bullet compare summary, with "template text from scores" as the fallback. DESIGN §4.2 puts the "Why this rank" box (`primary-tint`) on every Results card, above "Not what you searched for?". DESIGN §4.3 puts the Recommendation summary (exactly 3 bullets: **Best overall**, **Best price**, **Best quality**, each "{product} ({platform}). reason") above the Compare table. DESIGN §6 gives the template rule.

Acceptance criteria (issue #18):

1. Each card names its top two factors and any trade-off
2. The compare summary has Best overall, Best price and Best quality bullets
3. Numbers are checked against listing data; a mismatch falls back to template text
4. Listing text is fenced as untrusted data in the prompt

## Explore findings

- `rankListings` (pure, client-side) already returns `factors` (0–1 per factor), `dealScore`, `rank`, `badge` and `limitedData`. `selectForCompare` returns the compare columns, top pick first, with over-budget columns last (`rank: null`).
- `src/lib/ai/extract-attributes.ts` (#15) is the pattern to follow: `beta.messages.parse` + `betaZodOutputFormat`, `claude-opus-5-5`, adaptive thinking, effort low, server-side fallbacks, one retry, then the fallback. Tests replay hand-written fixtures through the SDK's `fetch` option.
- `CompareView.tsx` already marks the spot for the summary ("The 3-bullet recommendation summary is #18"). `ListingCard` has no explanation yet.
- `RateLimiter` allows 20 hits per 10 minutes per key, and keys are namespaced (`extract:`), so explain gets its own budget.

## Decisions

- **When the model is called (your choice: after sliders settle).** Templates are computed in the browser and render instantly on every card and in the compare summary, updating live with the sliders (US-4 AC1: no API call needed to re-rank). After the weights and budget have been still for 1 s, one `POST /api/explain` covers the top 10 ranked cards (Results) or the selected columns plus the summary (Compare). A response applies only if it was requested for the weights and budget still on screen; any change shows the templates again at once and aborts the in-flight request. A 429, a network error or a fallback response leaves the templates in place, so the shopper never sees an error for this.
- **Pure, client-safe `src/lib/explain/`** (no `next`, Prisma or SDK imports, like `lib/ranking`):
  - `cardFacts(listing, weights)`: the top factors are the up to two factors with the largest weighted contribution `w·s`, counting only contributions > 0 (ties in the order price, quality, popularity). The trade-off is the lowest-scoring remaining factor, if its score is < 0.5. DESIGN §6 says "the lowest factor score"; restricting it to factors not already named as strengths keeps a card from saying "highest on price … weaker on price" (US-6: never contradict).
  - `cardTemplate(listing, facts)`: "Scores highest on price ($149.00) and quality (rated 4.7) under your current weights. Trade-off: weaker on popularity (850 reviews). Exact match for your search." A missing rating or review count reads "no rating" / "no reviews". DESIGN's "Matches the uploaded image." becomes "Exact match for your search.", because Results doesn't know whether the search used a photo.
  - `compareSummary(columns)`: Best overall = the top-ranked column ("Highest deal score, 82, under your weights."). If every column is over budget, it's the highest deal score, marked "(over budget)". Best price = the lowest price; Best quality = the highest rating, with ties going to the better rank and "No listing here has a rating yet." when none has one.
  - `checkExplanation(text, listing, facts, weights)`: every number in the model's text must be one of that listing's own values (price as `149`, `149.00` or `$149.00`, rating, review count with or without commas, deal score, rank, the weight percentages). The text must also name each top factor, must not call a top factor a weakness, and must be 1–300 characters. Anything else falls back to the template, card by card (AC3). Summary bullets get the same check against the listing they name.
- **`POST /api/explain`** (Public, rate-limited `explain:<user or ip>`). The body `{ listings, weights, budget?, explainIds, compareIds? }` is validated with Zod: listings use `listingSchema`, at most 60; `explainIds` 1–10; `compareIds` 2–4; weights are 0–100 integers. The server **re-ranks with `rankListings`** and never trusts a score from the client. The model receives only facts and listing data, and never computes or changes a score. The response is `{ cards: { id, text, source }[], summary: { bestOverall, bestPrice, bestQuality } | null, source: "model" | "fallback" }`. Without `ANTHROPIC_API_KEY` it answers from templates.
- **Prompt fencing (AC4).** The system prompt says listing text is untrusted data and must not be followed. Listing fields go inside `<listing_data>` as JSON with `<` escaped (`<`), so a title can't close the fence. That's the same technique as `shopperText` in #15.
- **UI:**
  - `ListingCard` gets a `why` prop and renders the "Why this rank" box (`primary-tint`, label plus sentence) above the report link.
  - `CompareView` renders "Recommendation summary" as a 3-item list with bold labels above the table.
  - The `aria-live="polite"` region is left off the sentence on purpose, so ten cards changing text don't flood screen readers.
- **Fixtures:** hand-written `explain-valid.json` and `explain-wrong-number.json` (the README notes they weren't captured live). The refusal, not-JSON and overloaded fixtures are reused from #15.

## TDD cycles

| #   | AC  | Red test                                                                                                                                                                                      | Green                            |
| --- | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| 1   | AC1 | `src/lib/explain/facts.test.ts`: top two by weighted contribution, tie order, zero weights, trade-off < 0.5 and never a named strength, fast-check: the trade-off is never in the top factors | `cardFacts()`                    |
| 2   | AC1 | `src/lib/explain/templates.test.ts`: sentence with numbers, missing data, exact match, one or no positive factor                                                                              | `cardTemplate()`                 |
| 3   | AC2 | `src/lib/explain/summary.test.ts`: three bullets, labels, ties, all over budget, no ratings                                                                                                   | `compareSummary()`               |
| 4   | AC3 | `src/lib/explain/check.test.ts`: allowed number formats, a wrong number fails, missing factor fails, a contradiction fails, length                                                            | `checkExplanation()`             |
| 5   | AC4 | `src/lib/ai/explain-prompt.test.ts`: listing data inside the fence, `<` escaped, system rule present, no scores asked of the model                                                            | `explainPrompt()`                |
| 6   | AC3 | `src/lib/ai/explain-listings.test.ts` (fixtures): valid → model text; a wrong number → that card's template; refusal, not JSON or API error → all templates; one retry                        | `explainListings()`              |
| 7   | all | `src/app/api/explain/handler.test.ts`: 400 cases, 429, server re-ranks (client scores ignored), no client → fallback                                                                          | handler + route                  |
| 8   | AC1 | `ResultsView.test.tsx` (fake timers): the template shows at once, the model text replaces it after settling, a slider move shows the template again and aborts                                | `useExplanations`, `ListingCard` |
| 9   | AC2 | `CompareView.test.tsx`: the summary's 3 bullets, template first then model text                                                                                                               | `CompareSummary`                 |

Then a browser check at 390 px and 1440 px (without keys, templates only) and the docs: the architecture `/api/explain` row with the body above.

## Done checklist

- [x] Each AC has tests named `US-6 AC…` / `#18 AC…`
- [x] `npm run lint && npm run format:check && npm run typecheck && npm test` pass, plus coverage with the test DB
- [x] Browser check at 390 px and 1440 px
- [x] `docs/architecture.md` `/api/explain` row updated
- [x] Findings section added

## Findings

- **Browser check** (`next build && next start`, no API keys; Playwright served the recorded search fixture for `/api/search`, while `/api/explain` ran for real): every Results card shows a "Why this rank" box (`primary-tint`) above "Not what you searched for?". AuraSound reads "Scores highest on quality (rated 4.6) and popularity (12,840 reviews) under your current weights. Trade-off: weaker on price ($179.99). Exact match for your search." `/api/explain` was called once after the page settled and returned 200 with templates. `/compare` shows the three bullets above the table: Best overall AuraSound (61), Best price Vellum Target ($139.50), Best quality Kestrel (4.8, over budget). No horizontal scroll at 390 px on either page.
- **Listing cap raised from 60 to 300** (its own red/green). Search has no listing cap, and the price score needs every listing's price, so the client sends them all. The model prompt still only gets the ≤ 10 explained or ≤ 4 compared listings, so the cap doesn't drive token cost.
- **Summary-only requests:** Compare sends `explainIds: []` with `compareIds`, so no card sentences are generated that nobody sees. The schema needs at least one of the two.
- **Existing tests count fetch calls by URL** now. Several Results and Compare tests counted every `fetch` call or took the last one, which the debounced `/api/explain` call could make flaky.
- **Independent review (feature-reviewer): request changes, now fixed.**
  - Medium: 5, 100 and the weight percentages were allowed anywhere, so "a perfect 5-star rating" or "100 reviews" passed. Now scale numbers count only inside "out of 5" or "/100", weight shares only as percentages, and number words ("a thousand reviews") are rejected.
  - Low: the trade-off only had to be mentioned. Now it must be in a clause that calls it weak.
  - Low: an over-budget Best overall could drop "over your budget". Now that's required.
  - Nit: the summary `<section>` is now a named landmark.
- **Known limits of the check:** it's a keyword heuristic. It can't catch every negative claim without a weakness word (for example "its price is high"); anything it can't verify falls back to the template rather than showing. Best quality can name an over-budget listing (it has the highest rating among the columns), the same way the Compare table marks the best value in every column.
- **CI-only failure, fixed:** the Results tests that advanced fake timers past the settle delay passed locally (Node 25) but timed out on CI (Node 24, `.nvmrc`). They now wait out the real 1 s delay (about 1 s per test), and they pass on CI too. That shows the request stays stable once the page is still, so the hook itself was fine.
- **Not checked live:** real model wording (needs `ANTHROPIC_API_KEY`; the `explain-*` fixtures are hand-written). Each explain call uses one of the requester's 20 per 10 minutes on the `explain:` key; a 429 quietly keeps the templates.
