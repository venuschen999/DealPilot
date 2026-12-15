import Anthropic from "@anthropic-ai/sdk";
import { vi } from "vitest";

// Test helper. Replays recorded API responses through the real SDK: no live
// calls, but request building and structured-output parsing are exercised.
export type Reply = { body: unknown; status?: number };

export const ok = (body: unknown): Reply => ({ body });

export function replay(...replies: Reply[]) {
  const queue = [...replies];
  const fetch = vi.fn<(url: unknown, init?: RequestInit) => Promise<Response>>(
    async () => {
      const next = queue.shift();
      if (!next) throw new Error("unexpected extra API call");
      return new Response(JSON.stringify(next.body), {
        status: next.status ?? 200,
        headers: { "content-type": "application/json" },
      });
    },
  );
  const client = new Anthropic({
    apiKey: "test-key-not-real",
    maxRetries: 0,
    fetch: fetch as unknown as typeof globalThis.fetch,
  });
  return { client, fetch };
}

// The request fields tests read; content is a string or an array of blocks.
export type SentBody = {
  model: string;
  system: unknown;
  output_config: unknown;
  messages: {
    role: string;
    content:
      string | ({ type: string; text?: string } & Record<string, unknown>)[];
  }[];
};

export function sentBody(
  fetch: ReturnType<typeof replay>["fetch"],
  call = 0,
): SentBody {
  return JSON.parse(String(fetch.mock.calls[call][1]?.body));
}
