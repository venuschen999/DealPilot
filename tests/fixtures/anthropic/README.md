# Anthropic API fixtures

Responses replayed by `src/lib/ai/*.test.ts` through the SDK's `fetch` option, so tests make no live calls.

These were **written by hand** to the documented Messages API response shape (adaptive-thinking block, then a `text` block holding the structured-output JSON). They were not captured from a live call, because no API key was available when #15 was built. Replace them with real captures once a key exists, and keep the file names.

- `extract-valid.json`: a well-formed extraction.
- `extract-no-queries.json`: valid JSON that breaks our rules (no queries).
- `extract-not-json.json`: prose instead of JSON.
- `extract-refusal.json`: `stop_reason: "refusal"` with no content.
- `error-overloaded.json`: a 529 error body.
