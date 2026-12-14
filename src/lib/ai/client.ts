import Anthropic from "@anthropic-ai/sdk";

// Server-only. The key is read from the environment on each request and never
// sent to the browser. Without it, AI routes answer from their fallbacks.
export function anthropicClient(): Anthropic | null {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  return apiKey ? new Anthropic({ apiKey }) : null;
}
