// One definition of a valid weight set (PRD §Ranking: Price, Quality,
// Popularity only), shared by PATCH /api/me/weights, the stored
// User.defaultWeights JSON and URL weights. Pure: zod has no I/O.
import { z } from "zod";
import type { Weights } from "./score";

const weight = z.number().int().min(0).max(100);

// strict: an unknown key (say a "value" factor) is an error, not ignored.
export const weightsSchema = z
  .object({ price: weight, quality: weight, popularity: weight })
  .strict() satisfies z.ZodType<Weights>;

export function parseWeights(value: unknown): Weights | null {
  const parsed = weightsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
