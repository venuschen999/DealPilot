# Plan: #15 feat(ai): POST /api/extract for attributes and search queries

## Context

US-1 (PRD): the shopper searches by product name or photo, and the extracted attributes and generated queries are shown and editable before results load (DESIGN.md §4.1: chips for Category, Color, Feature, Connectivity, Use case and Budget, plus "Generated query"). This route makes the one multimodal Claude call. Per the PRD it never computes scores or prices.

Acceptance criteria (issue #15):

1. Accepts JPG, PNG or WEBP up to 10 MB; anything else returns 400
2. Model output is Zod-validated JSON with one retry, then the fallback (typed fields, product name as query)
3. Images are not stored; the API key stays server-side
4. Tests use recorded model responses

## Explore findings

- No `src/lib/ai/` yet. The Anthropic SDK was not installed: added `@anthropic-ai/sdk@1.14.0` (approved, exact pin, 19 days old). `npm audit` shows 3 moderate `minimatch` findings, identical on `main` (not from the SDK); no high or critical.
- **Size limits:** Vercel functions accept request bodies up to 4.5 MB, and the Claude API accepts images up to 5 MB. A 10 MB photo can't reach Claude unchanged, so #16 must downscale in the browser (canvas to ≤1568 px, the model's useful resolution) before uploading. This route still enforces the PRD rule exactly: JPG/PNG/WEBP up to 10 MB, else 400.
- **Shape already in use:** #22's `/api/flags` accepts `attributes` as a flat record (keys ≤ 40 chars, scalar values) with `features` as a string list. The extract response uses exactly that shape, so #16 can pass it straight through.
- #14's `RateLimiter` and `rateLimitKey` are reusable. The architecture lists `/api/extract` as "Public, rate-limited".

## Decisions

- **Request:** `multipart/form-data` with fields `product`, `features`, `budget`, `brand`, `size`, `color` (all optional text) and `image` (optional file). Either `product` or `image` is required.
  - Text fields are trimmed and capped (product and brand/size/color 200 chars, features 1000).
  - `budget` is a positive number ≤ 100000.
  - Errors return `{ error }`: 400 for validation, 413 is not used (an oversize image is a 400 per AC1), 429 when rate limited.
- **Image check by content, not by the declared type:** the magic bytes must be JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`) or WEBP (`RIFF....WEBP`), and the size 1 byte to 10 MB. The media type sent to Claude comes from the bytes. A renamed `.exe` gets a 400.
- **Response 200:** `{ attributes, queries, source }`.
  - `attributes`: `{ category?, brand?, color?, size?, connectivity?, useCase?, budget?, features: string[] }`.
  - `queries`: 1–3 strings of ≤ 200 chars, the same rule as `/api/search`.
  - `source`: `"model" | "fallback"`.
  - When the shopper typed brand, size, color or budget, their value wins over the model's. Budget only ever comes from the shopper: the model doesn't output numbers that affect ranking.
- **Model call (`src/lib/ai/`):** `claude-opus-5-5` through `client.messages.parse` with `zodOutputFormat` (structured outputs), and adaptive thinking.
  - Effort `low`: this is extraction, and the shopper is waiting before results load.
  - `max_tokens` 2000.
  - The server-side refusal fallback (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`), as recommended for Opus 5.5.
  - The client is created only in server code from `ANTHROPIC_API_KEY`.
- **Prompt injection:** shopper text is untrusted. It goes inside `<shopper_input>` tags, and the system prompt says to treat it as data and never follow instructions in it. The output schema limits what any injection could do: strings and lists with length caps, re-validated with our own Zod schema after parsing.
- **Retry and fallback:**
  - Invalid output (null `parsed_output`, our schema failing, a `refusal` stop reason, or `max_tokens`) gets one retry, then the fallback.
  - An API error (the SDK has already retried) or a missing API key goes straight to the fallback.
  - The fallback returns the typed fields as attributes and `[product]` as the query. With only an image and no product, there is nothing to search for, so the response is a 422 asking the shopper to type a product name.
  - The fallback logs the reason, never the shopper's text or image.
- **Images are not stored:** the bytes live only in memory for the one request. The handler gets no database or file-system dependency, and the response never echoes the image.
- **Rate limit:** reuses #14's limiter with key `extract:<user or ip key>`, 20 per 10 minutes, fail-open as in search.
- **Fixtures:** `tests/fixtures/anthropic/extract-*.json` hold Message objects in the API's response shape: a valid result, invalid JSON, a refusal, and an injection attempt. There is no API key in this session, so they are written by hand to the documented shape rather than captured live. A note in the folder says so; re-recording them from a live call is an open item.
- **No live calls in tests:** the SDK client is injected; tests pass a fake whose `messages.parse` returns the fixtures.
- **New env var** `ANTHROPIC_API_KEY`, server-only, gets a README row.
- **If a test finds a bug in existing code** (the #14 limiter, the flags schema), I'll stop and show you a minimal failing case, then commit it as `[red]` and the fix as `fix(...) [green]`.

## TDD cycles

| #   | AC      | Red test (file)                                                                                                                                                                                                                                                                                   | Green                                               |
| --- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 1   | AC1     | `src/lib/ai/image.test.ts`: JPEG/PNG/WEBP accepted by magic bytes; GIF, a renamed text file, 0 bytes and 10 MB + 1 rejected; exactly 10 MB accepted                                                                                                                                               | `sniffImage()`                                      |
| 2   | AC1     | `src/app/api/extract/schema.test.ts`: text fields trimmed and capped; budget parsing; product-or-image rule                                                                                                                                                                                       | `extractFieldsSchema`                               |
| 3   | AC2     | `src/lib/ai/extraction.test.ts`: output schema; merge (typed fields win; budget only typed); fallback builder                                                                                                                                                                                     | schema, `mergeAttributes()`, `fallbackExtraction()` |
| 4   | AC2/AC3 | `src/lib/ai/extract-attributes.test.ts` (fake client + fixtures): valid result; invalid then valid = 1 retry; invalid twice → fallback; refusal → retry → fallback; API error → fallback without retry; the request fences shopper text and sends the image as base64 with the sniffed media type | `extractAttributes()`                               |
| 5   | AC1/3/4 | `src/app/api/extract/handler.test.ts`: 400 non-multipart, bad image, oversize image, missing product and image; 429; 200 model path; 200 fallback path; 422 image-only fallback; the response never contains the image bytes                                                                      | `handleExtract()` + `route.ts`                      |

## Done checklist

- [x] All 4 ACs have tests named `US-1 AC…` / `#15 AC…`
- [x] `npm run lint && npm run format:check && npm run typecheck && npm test` pass
- [x] `npm audit --audit-level=high` clean
- [x] README env row for `ANTHROPIC_API_KEY`; architecture.md route row updated
- [x] Findings section added

## Findings during implementation

- **No bugs found in existing code.** Every red failed only because the module was missing.
- **Tests run the real SDK:** the model tests build a real `Anthropic` client whose `fetch` replays the fixtures. Request building (model, adaptive thinking, low effort, structured-output format, `fallbacks: "default"` plus its beta header, base64 image block) and the SDK's `parse` helper are both exercised, not mocked.
- **Two kinds of invalid output:** the SDK's structured-output parser throws a non-API error on text that isn't JSON, while JSON that breaks our caps passes the SDK and fails `parseModelOutput`. Both count as "invalid" and get the one retry. `Anthropic.APIError` goes straight to the fallback, because the SDK has already retried.
- **Prompt-injection fence:** shopper fields go into `<shopper_input>` as JSON with `<` escaped to `\u003c`, so typed text can't close the fence. Mutation check: removing the escape fails `CLAUDE.md A03: shopper text is fenced as data…`.
- **Refactor beyond the plan:** the fail-open rate-limit check was duplicated in `/api/search` and `/api/extract`, so it moved to `retryAfter()` in `src/lib/search/rate-limit.ts`. The extract handler keeps its earlier behavior: a failing session lookup falls back to the guest key instead of throwing.
- **Fix commit after green:** the handler test's `File` helper needed `Uint8Array<ArrayBuffer>` for TypeScript's Blob types. Vitest passed, but `npm run typecheck` caught it.
- **Stale Prisma client locally:** `typecheck` failed in `src/lib/db/search-history.ts` until `npx prisma generate` was run after switching branches. That's local only; CI generates the client on `npm ci`.
- **Open:**
  - Re-record `tests/fixtures/anthropic/*.json` from a live call once an API key exists.
  - #16 must downscale photos in the browser (≤ 1568 px) before upload, because of Vercel's 4.5 MB body limit.
  - Set `ANTHROPIC_API_KEY` in Vercel (Production and Preview); without it extraction always uses the fallback.
- **Gates:** lint, format, typecheck and audit clean (3 moderate `minimatch` findings, same as `main`). 649 tests with the local `dealpilot_test` database. Coverage 98.3% statements overall; `src/lib/ai` 100% lines, 97.9% branches.
