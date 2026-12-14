import type { Weights } from "@/lib/ranking/score";
import { saveWeightsSchema } from "./schema";

export type SaveWeightsDeps = {
  // From the server session only; never from the request (CLAUDE.md).
  getUserId: () => Promise<string | null>;
  saveWeights: (userId: string, weights: Weights) => Promise<void>;
};

const error = (status: number, message: string) =>
  Response.json({ error: message }, { status });

// US-4 AC3: a signed-in shopper's weights become their Results defaults.
export async function handleSaveWeights(
  request: Request,
  deps: SaveWeightsDeps,
): Promise<Response> {
  const userId = await deps.getUserId();
  if (!userId) return error(401, "Sign in to save your weights");

  const body = await request.json().catch(() => undefined);
  const parsed = saveWeightsSchema.safeParse(body);
  if (!parsed.success) {
    return error(
      400,
      "Weights must be price, quality and popularity, each a whole number from 0 to 100",
    );
  }

  try {
    await deps.saveWeights(userId, parsed.data);
  } catch (e) {
    console.warn("saving weights failed", e instanceof Error ? e.message : e);
    return error(500, "Could not save your weights. Try again.");
  }
  return Response.json({ weights: parsed.data });
}
