// Production wiring for the magic-link throttle (#56): counters in
// PostgreSQL, so every serverless instance shares them.
import { prisma } from "@/lib/db/prisma";
import { createPrismaRateLimiter } from "@/lib/search/prisma-stores";
import {
  LINK_MAX_PER_EMAIL,
  LINK_MAX_PER_IP,
  mayEmailLink as decideLink,
} from "./link-rate-limit";

const limiters = {
  email: createPrismaRateLimiter(prisma, LINK_MAX_PER_EMAIL),
  ip: createPrismaRateLimiter(prisma, LINK_MAX_PER_IP),
};

export function mayEmailLink(email: string, headers: Headers) {
  return decideLink(limiters, email, headers, new Date());
}
