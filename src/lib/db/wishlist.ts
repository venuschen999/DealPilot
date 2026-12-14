import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { Listing } from "@/lib/sources/types";
import { MATCH_TYPES } from "@/lib/sources/types";
import type { WishlistRow } from "@/lib/wishlist/rows";

// Every query is scoped by userId, which callers take from the server session
// (US-7 AC3: shoppers access only their own wishlist).

type NewItem = { listing: Listing; dealScore?: number; now: Date };

const ROW_SELECT = {
  id: true,
  platform: true,
  url: true,
  title: true,
  imageUrl: true,
  priceAtSave: true,
  priceNow: true,
  snapshot: true,
  savedAt: true,
} satisfies Prisma.WishlistItemSelect;

// The snapshot is our own JSON, but older rows or manual edits must never
// break the page, so each field falls back instead of throwing.
const snapshotFields = z.object({
  storeName: z.string().catch(""),
  matchType: z.enum(MATCH_TYPES).catch("SIMILAR"),
  dealScoreAtSave: z.number().int().min(0).max(100).nullable().catch(null),
});

const money = (d: Prisma.Decimal) => d.toNumber();

// First save wins: a second tap or a retry returns the existing row, keeping
// its price and date (a price change shows as "since saved").
export async function saveItem(
  db: PrismaClient,
  userId: string,
  { listing, dealScore, now }: NewItem,
): Promise<{ id: string; created: boolean }> {
  try {
    const row = await db.wishlistItem.create({
      data: {
        userId,
        platform: listing.platform,
        url: listing.url,
        title: listing.title,
        imageUrl: listing.imageUrl,
        priceAtSave: listing.price,
        snapshot: { ...listing, dealScoreAtSave: dealScore ?? null },
        savedAt: now,
      },
      select: { id: true },
    });
    return { id: row.id, created: true };
  } catch (error) {
    const duplicate =
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002";
    if (!duplicate) throw error;
    const existing = await db.wishlistItem.findUniqueOrThrow({
      where: { userId_url: { userId, url: listing.url } },
      select: { id: true },
    });
    return { id: existing.id, created: false };
  }
}

export async function listItems(
  db: PrismaClient,
  userId: string,
): Promise<WishlistRow[]> {
  const rows = await db.wishlistItem.findMany({
    where: { userId },
    orderBy: [{ savedAt: "desc" }, { id: "desc" }],
    select: ROW_SELECT,
  });
  return rows.map(({ snapshot, priceAtSave, priceNow, ...row }) => {
    const parsed = snapshotFields.safeParse(snapshot);
    const extra = parsed.success
      ? parsed.data
      : { storeName: "", matchType: "SIMILAR" as const, dealScoreAtSave: null };
    return {
      ...row,
      ...extra,
      priceAtSave: money(priceAtSave),
      priceNow: priceNow === null ? null : money(priceNow),
    };
  });
}

// deleteMany with both ids: another shopper's item id deletes nothing.
export async function removeItem(
  db: PrismaClient,
  userId: string,
  id: string,
): Promise<boolean> {
  const { count } = await db.wishlistItem.deleteMany({ where: { id, userId } });
  return count > 0;
}

export async function countItems(
  db: PrismaClient,
  userId: string,
): Promise<number> {
  return db.wishlistItem.count({ where: { userId } });
}

export async function savedUrls(
  db: PrismaClient,
  userId: string,
): Promise<Record<string, string>> {
  const rows = await db.wishlistItem.findMany({
    where: { userId },
    select: { id: true, url: true },
  });
  return Object.fromEntries(rows.map((r) => [r.url, r.id]));
}

// A search the shopper just ran is the freshest price we have for their saved
// listings with the same URL. Only their rows are read and written.
export async function refreshPrices(
  db: PrismaClient,
  userId: string,
  seen: readonly Pick<Listing, "url" | "price">[],
): Promise<number> {
  const priceByUrl = new Map<string, number>();
  for (const { url, price } of seen) {
    if (!priceByUrl.has(url)) priceByUrl.set(url, price);
  }
  if (priceByUrl.size === 0) return 0;
  const matches = await db.wishlistItem.findMany({
    where: { userId, url: { in: [...priceByUrl.keys()] } },
    select: { id: true, url: true },
  });
  await db.$transaction(
    matches.map((m) =>
      db.wishlistItem.update({
        where: { id: m.id },
        data: { priceNow: priceByUrl.get(m.url) },
      }),
    ),
  );
  return matches.length;
}
