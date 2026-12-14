import { z } from "zod";
import { weightsSchema } from "@/lib/ranking/weights";
import { listingSchema } from "@/lib/sources/types";

const id = z.string().min(1).max(200);

// Search has no listing cap, and price scores need the whole result set
// (min/max over every listing), so the client sends all of them. 300 covers
// three queries of Google Shopping results with room to spare.
const MAX_LISTINGS = 300;

// Listings come back from the browser, so they are re-validated here like any
// other input, and scores are recomputed from them on the server.
// Results asks for card sentences; Compare asks for the summary only.
export const explainRequestSchema = z
  .object({
    listings: z.array(listingSchema).min(1).max(MAX_LISTINGS),
    weights: weightsSchema,
    budget: z.number().nonnegative().max(100_000).optional(),
    explainIds: z.array(id).max(10),
    compareIds: z.array(id).min(2).max(4).optional(),
  })
  .refine((b) => b.explainIds.length > 0 || b.compareIds !== undefined, {
    message: "Ask for at least one card or a compare summary",
  });

export type ExplainBody = z.infer<typeof explainRequestSchema>;
