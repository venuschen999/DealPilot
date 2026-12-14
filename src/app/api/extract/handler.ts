import type Anthropic from "@anthropic-ai/sdk";
import { extractAttributes } from "@/lib/ai/extract-attributes";
import { type ImageMediaType, sniffImage } from "@/lib/ai/image";
import {
  type RateLimiter,
  rateLimitKey,
  retryAfter,
} from "@/lib/search/rate-limit";
import { type ExtractFields, extractFieldsSchema } from "./schema";

// No database or file store on purpose: uploaded images live only in memory
// for this request (PRD, Privacy: uploaded images are not retained).
export type ExtractDeps = {
  client: Anthropic | null;
  limiter: RateLimiter;
  getUserId: () => Promise<string | null>; // server session only
  now: () => Date;
};

const TEXT_FIELDS = ["product", "features", "budget", "brand", "size", "color"];

const IMAGE_ERRORS = {
  type: "Images must be JPG, PNG or WEBP",
  size: "Images must be 10 MB or smaller",
  empty: "The uploaded image is empty",
} as const;

const error = (status: number, message: string, headers?: HeadersInit) =>
  Response.json({ error: message }, { status, headers });

export async function handleExtract(
  request: Request,
  deps: ExtractDeps,
): Promise<Response> {
  const form = await request.formData().catch(() => null);
  if (!form) return error(400, "Send the search as multipart form data");

  const read = await readForm(form);
  if ("error" in read) return error(400, read.error);
  const parsed = extractFieldsSchema.safeParse(read.fields);
  if (!parsed.success) {
    return error(400, parsed.error.issues[0]?.message ?? "Invalid search");
  }

  // Its own budget per requester, separate from /api/search.
  const key = `extract:${rateLimitKey(await deps.getUserId().catch(() => null), request.headers)}`;
  const wait = await retryAfter(deps.limiter, key, deps.now());
  if (wait !== null) {
    return error(429, `Too many searches. Try again in ${wait} seconds.`, {
      "Retry-After": String(wait),
    });
  }

  const extraction = await extractAttributes(
    toExtractInput(parsed.data, read.mediaType),
    deps.client,
  );
  if (!extraction) {
    return error(
      422,
      "We couldn't read that photo. Type a product name to search.",
    );
  }
  return Response.json(extraction);
}

type ReadForm =
  | { fields: Record<string, unknown>; mediaType?: ImageMediaType }
  | { error: string };

async function readForm(form: FormData): Promise<ReadForm> {
  const fields: Record<string, unknown> = {};
  for (const name of TEXT_FIELDS) {
    const value = form.get(name);
    if (typeof value === "string") fields[name] = value;
  }
  const file = form.get("image");
  // Browsers send an empty, nameless part when no file was chosen.
  if (!(file instanceof File) || (file.size === 0 && file.name === "")) {
    return { fields };
  }
  const data = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffImage(data);
  if (!sniffed.ok) return { error: IMAGE_ERRORS[sniffed.reason] };
  return { fields: { ...fields, image: data }, mediaType: sniffed.mediaType };
}

function toExtractInput(fields: ExtractFields, mediaType?: ImageMediaType) {
  const { image, ...typed } = fields;
  return image && mediaType
    ? { ...typed, image: { data: image, mediaType } }
    : typed;
}
