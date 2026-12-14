import type { FlagReason, FlagStatus } from "@prisma/client";
import type { Listing } from "@/lib/sources/types";
import { prisma } from "./prisma";

export type NewMatchFlag = {
  userId: string;
  listing: Listing;
  query: string;
  queryHash: string;
  attributes: Record<string, string | number | boolean | string[]>;
  reason: FlagReason;
  note: string | null;
};

export type MatchFlagResult = {
  id: string;
  status: FlagStatus;
  created: boolean;
};

// A shopper who reports the same listing for the same search again (double
// click, retry after a lost response) gets their open flag back, not a second
// row. Once an admin resolves it, a new report opens a new flag.
export async function createMatchFlag(
  flag: NewMatchFlag,
): Promise<MatchFlagResult> {
  const existing = await prisma.matchFlag.findFirst({
    where: {
      userId: flag.userId,
      listingUrl: flag.listing.url,
      queryHash: flag.queryHash,
      status: "OPEN",
    },
    select: { id: true, status: true },
  });
  if (existing) return { ...existing, created: false };

  const row = await prisma.matchFlag.create({
    data: {
      userId: flag.userId,
      listingUrl: flag.listing.url,
      listing: flag.listing,
      query: flag.query,
      queryHash: flag.queryHash,
      attributes: flag.attributes,
      reason: flag.reason,
      note: flag.note,
    },
    select: { id: true, status: true },
  });
  return { ...row, created: true };
}
