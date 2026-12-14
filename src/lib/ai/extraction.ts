import { z } from "zod";

const MAX_TEXT = 200;
const MAX_FEATURES = 10;
const MAX_QUERIES = 3;

// What the shopper typed, already validated by the route.
export type ShopperInput = {
  product?: string;
  features?: string;
  budget?: number;
  brand?: string;
  size?: string;
  color?: string;
  image?: Uint8Array;
};

// Matches the `attributes` record /api/flags accepts (#22): flat scalars plus
// a `features` list.
// The typed fields only; callers may pass their own image shape alongside.
export type TypedFields = Omit<ShopperInput, "image"> & { image?: unknown };

export type Attributes = {
  category?: string;
  brand?: string;
  color?: string;
  size?: string;
  connectivity?: string;
  useCase?: string;
  budget?: number;
  features: string[];
};

export type Extraction = {
  attributes: Attributes;
  queries: string[];
  source: "model" | "fallback";
};

// The shape the model is asked for (structured outputs). Kept free of length
// limits, which the output format may not support; parseModelOutput enforces
// them afterwards.
export const modelOutputFormatSchema = z.object({
  category: z.string().nullable(),
  brand: z.string().nullable(),
  color: z.string().nullable(),
  size: z.string().nullable(),
  connectivity: z.string().nullable(),
  useCase: z.string().nullable(),
  features: z.array(z.string()),
  queries: z.array(z.string()),
});

const attribute = z
  .string()
  .trim()
  .max(MAX_TEXT)
  .nullable()
  .transform((v) => (v ? v : null));

const strictModelOutput = z.object({
  category: attribute,
  brand: attribute,
  color: attribute,
  size: attribute,
  connectivity: attribute,
  useCase: attribute,
  features: z
    .array(z.string().trim().max(MAX_TEXT))
    .max(MAX_FEATURES)
    .transform((list) => list.filter(Boolean)),
  queries: z
    .array(z.string().trim().max(MAX_TEXT))
    .transform((list) => list.filter(Boolean))
    .pipe(z.array(z.string()).min(1).max(MAX_QUERIES)),
});

export type ModelOutput = z.output<typeof strictModelOutput>;

// Model output is untrusted: anything outside these limits counts as invalid
// and triggers the retry, then the fallback (PRD, AI features).
export function parseModelOutput(value: unknown): ModelOutput | null {
  const parsed = strictModelOutput.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function mergeAttributes(
  model: ModelOutput,
  input: TypedFields,
): Extraction {
  const { features, queries, ...extracted } = model;
  const attributes: Attributes = { features };
  for (const [key, value] of Object.entries(extracted)) {
    if (value) Object.assign(attributes, { [key]: value });
  }
  // Explicit entries win; the budget is never taken from the model.
  return {
    attributes: { ...attributes, ...typedDetails(input) },
    queries,
    source: "model",
  };
}

export function fallbackExtraction(input: TypedFields): Extraction | null {
  if (!input.product) return null;
  return {
    attributes: {
      ...typedDetails(input),
      features: splitFeatures(input.features),
    },
    queries: [input.product],
    source: "fallback",
  };
}

function typedDetails({ brand, size, color, budget }: TypedFields) {
  const details: Partial<Attributes> = {};
  if (brand) details.brand = brand;
  if (color) details.color = color;
  if (size) details.size = size;
  if (budget !== undefined) details.budget = budget;
  return details;
}

function splitFeatures(text = ""): string[] {
  return text
    .split(/[,\n]/)
    .map((f) => f.trim().slice(0, MAX_TEXT))
    .filter(Boolean)
    .slice(0, MAX_FEATURES);
}
