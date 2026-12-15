import { z } from "zod";

export const ADMIN_NOTE_MAX_LENGTH = 500;

// Mirrors `enum Resolution` in prisma/schema.prisma, plus REOPEN.
export const DECISIONS = [
  "RELABEL_SIMILAR",
  "REMOVE_FROM_SEARCH",
  "BLOCK_EVERYWHERE",
  "DISMISSED",
] as const;

// Strict: the admin comes from the session, never from this body.
export const decisionSchema = z.strictObject({
  action: z.enum([...DECISIONS, "REOPEN"]),
  adminNote: z
    .string()
    .max(ADMIN_NOTE_MAX_LENGTH)
    .optional()
    .transform((n) => n?.trim() || null),
});

export const flagIdSchema = z.string().min(1).max(64);
