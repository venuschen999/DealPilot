// Browser-side call to POST /api/extract (#15). Holds no keys: the route
// handler talks to the model. The response is an external boundary, so it is
// parsed with Zod like any other.
import { z } from "zod";

const text = z.string().min(1).max(200);

export const extractionSchema = z.object({
  attributes: z.object({
    category: text.optional(),
    brand: text.optional(),
    color: text.optional(),
    size: text.optional(),
    connectivity: text.optional(),
    useCase: text.optional(),
    budget: z.number().positive().optional(),
    features: z.array(text).max(20),
  }),
  queries: z.array(text).min(1).max(3),
  source: z.enum(["model", "fallback"]),
});

export type Extraction = z.infer<typeof extractionSchema>;
export type ExtractAttributes = Extraction["attributes"];

export type TypedFields = {
  product: string;
  features: string;
  budget: string;
  brand: string;
  size: string;
  color: string;
};

export type ExtractResult =
  | { ok: true; data: Extraction }
  | { ok: false; error: "invalid"; message: string }
  | { ok: false; error: "needs-product" }
  | { ok: false; error: "rate-limited"; retryAfterSeconds?: number }
  | { ok: false; error: "unavailable" };

const errorBody = z.object({ error: z.string().min(1).max(300) });

export async function requestExtraction(
  input: { fields: TypedFields; image?: Blob },
  {
    fetchImpl = fetch,
    signal,
  }: { fetchImpl?: typeof fetch; signal?: AbortSignal } = {},
): Promise<ExtractResult> {
  try {
    const res = await fetchImpl("/api/extract", {
      method: "POST",
      body: toFormData(input),
      signal,
    });
    return await readResponse(res);
  } catch (err) {
    if (signal?.aborted) throw err; // a newer request owns the state
    return { ok: false, error: "unavailable" };
  }
}

function toFormData({ fields, image }: { fields: TypedFields; image?: Blob }) {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    if (value.trim() !== "") body.append(name, value.trim());
  }
  if (image) body.append("image", image, "photo"); // the server reads the type from the bytes
  return body;
}

async function readResponse(res: Response): Promise<ExtractResult> {
  const json: unknown = await res.json().catch(() => null);
  if (res.ok) {
    const parsed = extractionSchema.safeParse(json);
    return parsed.success
      ? { ok: true, data: parsed.data }
      : { ok: false, error: "unavailable" };
  }
  if (res.status === 400) {
    const parsed = errorBody.safeParse(json);
    if (parsed.success) {
      return { ok: false, error: "invalid", message: parsed.data.error };
    }
  }
  if (res.status === 422) return { ok: false, error: "needs-product" };
  if (res.status === 429) {
    const wait = Number(res.headers.get("retry-after"));
    return Number.isInteger(wait) && wait > 0
      ? { ok: false, error: "rate-limited", retryAfterSeconds: wait }
      : { ok: false, error: "rate-limited" };
  }
  return { ok: false, error: "unavailable" };
}
