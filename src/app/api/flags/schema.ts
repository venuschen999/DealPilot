import { z } from "zod";
import { searchRequestSchema } from "@/app/api/search/schema";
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

export const FEATURES_MAX_ITEMS = 20;
export const FEATURE_MAX_LENGTH = 200;

const attributeValue = z.union([
  z.string().max(200),
  z.number().finite(),
  z.boolean(),
]);

// #16 contract: extracted features are a list (PRD, AI features). Blank items
// are dropped rather than rejected, since they carry no meaning.
const featuresValue = z
  .array(z.string().trim().max(FEATURE_MAX_LENGTH))
  .max(FEATURES_MAX_ITEMS)
  .transform((items) => items.filter((f) => f !== ""));

const attributesSchema = z
  .record(z.string().min(1).max(40), z.union([attributeValue, featuresValue]))
  .superRefine((attrs, ctx) => {
    if (Object.keys(attrs).length > MAX_ATTRIBUTES) {
      ctx.addIssue({
        code: "custom",
        message: `At most ${MAX_ATTRIBUTES} attributes`,
      });
    }
    // Only `features` is a list, and it is always a list.
    for (const [key, value] of Object.entries(attrs)) {
      if ((key === "features") !== Array.isArray(value)) {
        ctx.addIssue({ code: "custom", path: [key], message: "Invalid shape" });
      }
    }
  });

// userId and queryHash are not accepted: the route takes the reporter from the
// session and hashes the query itself. z.object strips unknown keys.
export const flagRequestSchema = z.object({
  listing: listingSchema,
  query: z
    .string()
    .transform((q) => q.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(1).max(QUERY_MAX_LENGTH)),
  // #16 contract: the exact array sent to POST /api/search, checked by that
  // route's own rule. Absent in today's single-query flow.
  queries: searchRequestSchema.shape.queries.optional(),
  attributes: attributesSchema.default({}),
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
export type FlagAttributes = FlagRequest["attributes"];
