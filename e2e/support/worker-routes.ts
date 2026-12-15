import { readFileSync } from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import type { Request as PwRequest } from "@playwright/test";
import { handleExplain } from "../../src/app/api/explain/handler";
import { handleExtract } from "../../src/app/api/extract/handler";
import { createMemoryRateLimiter } from "../../src/lib/search/rate-limit";

// The real route handlers for the two AI calls, run in the test worker with
// test dependencies. The routes themselves would need the server's database
// (rate limits) and, for extraction, a live model: the E2E server has no key,
// so it could only return the fallback (queries = the product name).

// The recorded model reply (#15), replayed through the SDK's fetch option:
// the SDK and the handler's parsing and typed-field merge all run, with no
// network call.
const MODEL_REPLY = readFileSync(
  path.join(__dirname, "../../tests/fixtures/anthropic/extract-valid.json"),
  "utf8",
);

const replayClient = () =>
  new Anthropic({
    apiKey: "replay-only-not-a-key", // never sent anywhere: fetch is replaced
    maxRetries: 0,
    fetch: async () =>
      new Response(MODEL_REPLY, {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  });

// One limiter per call: no test shares, or waits on, another's budget.
const deps = (client: Anthropic | null) => ({
  client,
  limiter: createMemoryRateLimiter(Number.MAX_SAFE_INTEGER),
  getUserId: async () => null,
  now: () => new Date(),
});

async function toFetchRequest(req: PwRequest): Promise<Request> {
  return new Request(req.url(), {
    method: req.method(),
    headers: { "content-type": (await req.headerValue("content-type")) ?? "" },
    body: new Uint8Array(req.postDataBuffer() ?? Buffer.alloc(0)),
  });
}

export type Answer = { status: number; body: string };

const answer = async (res: Response): Promise<Answer> => ({
  status: res.status,
  body: await res.text(),
});

// The text fields of the Search page's multipart form, for assertions.
export async function extractFields(
  req: PwRequest,
): Promise<Record<string, string>> {
  const form = await (await toFetchRequest(req)).formData();
  const fields: Record<string, string> = {};
  for (const [name, value] of form.entries()) {
    if (typeof value === "string") fields[name] = value;
  }
  return fields;
}

export async function answerExtract(req: PwRequest): Promise<Answer> {
  return answer(
    await handleExtract(await toFetchRequest(req), deps(replayClient())),
  );
}

// No client: the handler answers with its template explanations, as it does
// in production when the model is unavailable.
export async function answerExplain(req: PwRequest): Promise<Answer> {
  return answer(await handleExplain(await toFetchRequest(req), deps(null)));
}
