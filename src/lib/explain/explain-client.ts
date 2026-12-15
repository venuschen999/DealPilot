// Browser side of POST /api/explain (#18). Every failure returns null: the
// cards already show template text, so the shopper never sees an error here.
import { z } from "zod";
import type { Weights } from "../ranking/score";
import type { Listing } from "../sources/types";

export type ExplainBody = {
  listings: readonly Listing[];
  weights: Weights;
  budget?: number;
  explainIds: string[];
  compareIds?: string[];
};

const source = z.enum(["model", "template"]);
const bullet = z.object({
  listingId: z.string().nullable(),
  name: z.string().nullable(),
  reason: z.string(),
  source,
});

export const explainResponseSchema = z.object({
  cards: z.array(z.object({ id: z.string(), text: z.string(), source })),
  summary: z
    .object({ bestOverall: bullet, bestPrice: bullet, bestQuality: bullet })
    .nullable(),
  source: z.enum(["model", "fallback"]),
});
export type ExplainResponse = z.infer<typeof explainResponseSchema>;

export async function requestExplanations(
  body: ExplainBody,
  opts: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {},
): Promise<ExplainResponse | null> {
  const { signal, fetchImpl = fetch } = opts;
  try {
    const res = await fetchImpl("/api/explain", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) return null;
    const parsed = explainResponseSchema.safeParse(await res.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null; // offline or aborted
  }
}
