import { z } from "zod";

// GET /api/admin/usage?days=7|30 (default 7), as the Range select offers.
export const usageQuerySchema = z.object({
  days: z
    .enum(["7", "30"])
    .default("7")
    .transform((d) => Number(d)),
});
