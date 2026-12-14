import { z } from "zod";
import { weightsSchema } from "@/lib/ranking/weights";
import { listingSchema } from "@/lib/sources/types";

const id = z.string().min(1).max(200);

// Listings come back from the browser, so they are re-validated here like any
// other input, and scores are recomputed from them on the server.
export const explainRequestSchema = z.object({
  listings: z.array(listingSchema).min(1).max(60),
  weights: weightsSchema,
  budget: z.number().nonnegative().max(100_000).optional(),
  explainIds: z.array(id).min(1).max(10),
  compareIds: z.array(id).min(2).max(4).optional(),
});

export type ExplainBody = z.infer<typeof explainRequestSchema>;
