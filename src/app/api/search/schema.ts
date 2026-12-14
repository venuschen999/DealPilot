import { z } from "zod";

export const MAX_QUERIES = 3;
export const MAX_QUERY_LENGTH = 200;

// Query generation (PRD, AI features) yields 1–3 queries; the cap also bounds
// how many paid provider calls one request can trigger.
export const searchRequestSchema = z.object({
  queries: z
    .array(z.string().trim().min(1).max(MAX_QUERY_LENGTH))
    .min(1)
    .max(MAX_QUERIES),
  // #21: only Results opts in. Compare re-runs the same search on every load
  // and must not add history (docs/plans/21-weights-history.md).
  recordHistory: z.boolean().default(false),
});

export type SearchRequest = z.infer<typeof searchRequestSchema>;
