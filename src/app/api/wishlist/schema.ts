import { z } from "zod";
import { listingSchema } from "@/lib/sources/types";

// The user comes from the session, never from this body (z.object strips
// unknown keys such as a userId).
export const saveRequestSchema = z.object({
  listing: listingSchema,
  // The score shown on the card when it was saved; display and sorting only.
  dealScore: z.number().int().min(0).max(100).optional(),
});

export type SaveRequest = z.infer<typeof saveRequestSchema>;

// DELETE /api/wishlist/:id. Ids are cuids; the cap only stops oversized input
// before it reaches the database.
export const itemIdSchema = z.string().min(1).max(64);
