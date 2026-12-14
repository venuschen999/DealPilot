// POST /api/search 200 body, as #14's route returns it (PR #37). The route's
// `cached` flag is accepted and dropped: the Results UI doesn't use it.
import { z } from "zod";
import { listingSchema } from "../sources/types";

export const FAILURE_REASONS = ["timeout", "error"] as const;

export const searchResponseSchema = z.object({
  listings: z.array(listingSchema),
  // US-2 AC2: a failed or slow source never blocks the others; it is named.
  failedSources: z.array(
    z.object({
      source: z.string().min(1),
      reason: z.enum(FAILURE_REASONS),
    }),
  ),
});

export type SearchResponse = z.infer<typeof searchResponseSchema>;
export type FailedSource = SearchResponse["failedSources"][number];

const SOURCE_LABELS: Record<string, string> = {
  "google-shopping": "Google Shopping",
};

export function sourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source;
}
