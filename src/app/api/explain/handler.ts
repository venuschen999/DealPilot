import type Anthropic from "@anthropic-ai/sdk";
import { explainListings } from "@/lib/ai/explain-listings";
import {
  type RateLimiter,
  rateLimitKey,
  retryAfter,
} from "@/lib/search/rate-limit";
import { explainRequestSchema } from "./schema";

export type ExplainDeps = {
  client: Anthropic | null;
  limiter: RateLimiter;
  getUserId: () => Promise<string | null>; // server session only
  now: () => Date;
};

const error = (status: number, message: string, headers?: HeadersInit) =>
  Response.json({ error: message }, { status, headers });

export async function handleExplain(
  request: Request,
  deps: ExplainDeps,
): Promise<Response> {
  const body: unknown = await request.json().catch(() => undefined);
  if (body === undefined) return error(400, "Send the request as JSON");
  const parsed = explainRequestSchema.safeParse(body);
  if (!parsed.success) {
    return error(400, parsed.error.issues[0]?.message ?? "Invalid request");
  }

  // Its own budget per requester, separate from search and extract.
  const key = `explain:${rateLimitKey(await deps.getUserId().catch(() => null), request.headers)}`;
  const wait = await retryAfter(deps.limiter, key, deps.now());
  if (wait !== null) {
    return error(429, `Too many requests. Try again in ${wait} seconds.`, {
      "Retry-After": String(wait),
    });
  }

  return Response.json(await explainListings(parsed.data, deps.client));
}
