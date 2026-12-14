import { createGoogleShoppingSource } from "@/lib/sources/google-shopping/google-shopping-source";
import type { ProductSource } from "@/lib/sources/types";

type Env = Partial<Record<string, string>>;

// Server-only: reads provider keys. A source without its key is left out, so
// a missing key shows up as a 503 rather than a crash at import time.
export function configuredSources(env: Env): ProductSource[] {
  const sources: ProductSource[] = [];
  if (env.SERPAPI_API_KEY) {
    sources.push(createGoogleShoppingSource({ apiKey: env.SERPAPI_API_KEY }));
  }
  return sources;
}
