import { z } from "zod";
import { SELECTABLE_PLATFORMS } from "@/lib/search/platforms";

// Only the five retailer platforms have a switch; OTHER always stays on.
export const platformSchema = z.enum(SELECTABLE_PLATFORMS);

// Strict: a body carrying anything else (a role, a user id) is refused.
export const sourceUpdateSchema = z.strictObject({ enabled: z.boolean() });
