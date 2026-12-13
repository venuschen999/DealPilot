import { z } from "zod";
import { listingSchema } from "@/lib/sources/types";

// Mirrors `enum FlagReason` in prisma/schema.prisma (PRD US-2 AC4).
export const FLAG_REASONS = [
  "DIFFERENT_PRODUCT",
  "WRONG_COLOR_OR_SIZE",
  "WRONG_PRICE",
  "OTHER",
] as const;
export type FlagReason = (typeof FLAG_REASONS)[number];

export const NOTE_MAX_LENGTH = 500;
const QUERY_MAX_LENGTH = 200; // same cap as /results?q= (results-params.ts)
const MAX_ATTRIBUTES = 20;

const attributeValue = z.union([
  z.string().max(200),
  z.number().finite(),
  z.boolean(),
]);

// userId and queryHash are not accepted: the route takes the reporter from the
// session and hashes the query itself. z.object strips unknown keys.
export const flagRequestSchema = z.object({
  listing: listingSchema,
  query: z
    .string()
    .transform((q) => q.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(1).max(QUERY_MAX_LENGTH)),
  attributes: z
    .record(z.string().min(1).max(40), attributeValue)
    .refine((a) => Object.keys(a).length <= MAX_ATTRIBUTES, {
      message: `At most ${MAX_ATTRIBUTES} attributes`,
    })
    .default({}),
  reason: z.enum(FLAG_REASONS),
  note: z
    .string()
    .trim()
    .max(NOTE_MAX_LENGTH)
    .optional()
    .transform((n) => (n ? n : null)),
});

export type FlagRequest = z.infer<typeof flagRequestSchema>;
export type FlagRequestInput = z.input<typeof flagRequestSchema>;
