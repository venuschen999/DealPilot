import { z } from "zod";

export const MAX_BUDGET = 100_000;

// A blank form field means "any" (DESIGN.md: "leave blank for any").
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

const budget = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? Number(v) : undefined))
  .pipe(z.number().positive().max(MAX_BUDGET).optional());

export const extractFieldsSchema = z
  .object({
    product: optionalText(200),
    features: optionalText(1000),
    budget,
    brand: optionalText(200),
    size: optionalText(200),
    color: optionalText(200),
    image: z.instanceof(Uint8Array).optional(),
  })
  .refine((f) => f.product !== undefined || f.image !== undefined, {
    message: "Enter a product name or upload an image",
  })
  // Drop absent keys so the result holds only what the shopper gave.
  .transform(
    (f) =>
      Object.fromEntries(
        Object.entries(f).filter(([, v]) => v !== undefined),
      ) as typeof f,
  );

export type ExtractFields = z.output<typeof extractFieldsSchema>;
