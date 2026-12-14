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
});

export type SearchRequest = z.infer<typeof searchRequestSchema>;
