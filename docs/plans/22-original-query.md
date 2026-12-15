# #22 follow-up: store the shopper's typed text in wrong-match reports

## Problem

The #25 E2E check (PR #35, head `2a9ac0f`) followed this path: type "comfy headphones for long-haul flights" on `/`, confirm the attributes, then report a listing. The stored `MatchFlag` row was right everywhere but `query`:

- it held the first **generated** query;
- the typed text appeared nowhere in the row.

Cause: `goToResults` (`src/app/use-search-flow.ts`) builds the Results URL with `resultsHrefFor` (`src/lib/search-form/attributes.ts`). That URL has `q` (first generated query), `qs`, `a`, `budget` and `platforms`, but no field for the typed text. So Results, and `POST /api/flags` after it, never see it.

The agreed #22/#16 contract (PR #36) is:

- `query` = the shopper's original text;
- `queries` = the exact array sent to `/api/search`;
- `queryHash = searchHash(queries ?? [query])`.

## Decisions

- **New URL parameter `t`** (typed text), carried in `SearchContext` as the optional `typedText`.
  - Absent from the URL means absent from the context, so `EMPTY_CONTEXT` and every link built before this change parse exactly as before.
  - Parsed like `q`: whitespace collapsed, trimmed, ignored when blank or over 200 characters (the `/api/flags` `query` rule). The URL is untrusted.
- **The Search page writes `t`** with the Product field's text, only when it is non-blank. A photo-only search has no typed text and keeps today's fallback.
- **`appendContextParams` writes `t` back.** So these all keep it:
  - Results → Compare (`compareHref`);
  - Compare → Back to results (`resultsHref`);
  - the guest sign-in return URL;
  - Refine search (`refineSearchHref`).
- **Reports send `query: context.typedText ?? q`.** `queries` stays `searchQueriesFor(q, qs)`, so the search id is unchanged.
- **Refine search pre-fills Product from `t` when present** (else `q`, as today). Otherwise refining would replace the shopper's words with the generated query.
- **No schema change.** `MatchFlag.query` already holds free text up to 200 characters. `/api/flags` already accepts both fields.
- **Search history (#21) still records the queries.** Changing what history stores is open item 4 of the #16 handoff and is not part of this fix.

## Tests (TDD: [red] then [green])

- `search-context.test.ts`:
  - `t` is parsed (normalized), and ignored when blank or too long;
  - absent `t` leaves `typedText` unset;
  - `appendContextParams` round-trips it;
  - `refineSearchHref` carries it.
- `attributes.test.ts`: `resultsHrefFor` writes `t` only when there is typed text.
- `SearchForm.test.tsx`: after confirming, the pushed Results URL has `t` = the typed product.
- `initial.test.ts`: Product pre-fills from `t`, else from `q`.
- `compare-params.test.ts`: both the Compare link and Back to results keep `t`.
- `ResultsView.test.tsx`: a report sends `query` = typed text and `queries` = the `/api/search` body; without `t`, `query` = `q` (existing test).

## Verification

- Gates: lint, format:check, typecheck, test, plus coverage on a local `*_test` Postgres.
- Real-route browser check against the production build, with fixtures only:
  - type text that differs from the generated queries, confirm, then report;
  - the stored row has `query` = the typed text and `queryHash = searchHash(exact queries)`.

## Follow-up

- #25 / PR #35: once this merges, tighten the report E2E's `query` assertion to the typed text.
