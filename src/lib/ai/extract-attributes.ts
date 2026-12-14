import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  type Extraction,
  fallbackExtraction,
  mergeAttributes,
  type ModelOutput,
  modelOutputFormatSchema,
  parseModelOutput,
} from "./extraction";
import { EXTRACTION_SYSTEM, type ExtractInput, shopperText } from "./prompts";

export const EXTRACTION_MODEL = "claude-opus-5-5";
const ATTEMPTS = 2; // PRD: one retry, then the fallback

// Server-only. Returns null when the model gave nothing usable and there is
// no product name to fall back to (an image-only search).
export async function extractAttributes(
  input: ExtractInput,
  client: Anthropic | null,
): Promise<Extraction | null> {
  if (client) {
    const output = await callWithRetry(input, client);
    if (output) return mergeAttributes(output, input);
  }
  return fallbackExtraction(input);
}

async function callWithRetry(
  input: ExtractInput,
  client: Anthropic,
): Promise<ModelOutput | null> {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const output = await callModel(input, client);
      if (output) return output;
      console.warn(`extract: unusable model output (attempt ${attempt})`);
    } catch (error) {
      // The SDK already retried transport and 5xx errors; a second call would
      // only add latency before the same fallback.
      if (error instanceof Anthropic.APIError) {
        console.warn(`extract: API error ${error.status ?? ""}`.trim());
        return null;
      }
      // Anything else is the structured-output parser rejecting the text.
      console.warn(`extract: unparseable model output (attempt ${attempt})`);
    }
  }
  return null;
}

async function callModel(
  input: ExtractInput,
  client: Anthropic,
): Promise<ModelOutput | null> {
  const response = await client.beta.messages.parse({
    model: EXTRACTION_MODEL,
    max_tokens: 2000,
    thinking: { type: "adaptive" },
    output_config: {
      effort: "low",
      format: betaZodOutputFormat(modelOutputFormatSchema),
    },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: EXTRACTION_SYSTEM,
    messages: [{ role: "user", content: userContent(input) }],
  });
  if (response.stop_reason !== "end_turn") return null;
  return parseModelOutput(response.parsed_output);
}

function userContent(
  input: ExtractInput,
): Anthropic.Beta.BetaContentBlockParam[] {
  const text: Anthropic.Beta.BetaTextBlockParam = {
    type: "text",
    text: shopperText(input),
  };
  if (!input.image) return [text];
  const image: Anthropic.Beta.BetaImageBlockParam = {
    type: "image",
    source: {
      type: "base64",
      media_type: input.image.mediaType,
      data: Buffer.from(input.image.data).toString("base64"),
    },
  };
  return [image, text];
}
