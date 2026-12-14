import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeListing } from "../search/listing-fixture";
import {
  countItems,
  listItems,
  refreshPrices,
  removeItem,
  saveItem,
  savedUrls,
} from "./wishlist";

// These tests write rows, so they only run against a database whose name ends
// in "_test" (CI's throwaway dealpilot_test, or a local one).
const url = process.env.DATABASE_URL;
const isTestDb = !!url && new URL(url).pathname.endsWith("_test");

const RUN = `w${Date.now()}`;
const T0 = Date.UTC(2026, 10, 21, 15, 0, 0);
const at = (minutes: number) => new Date(T0 + minutes * 60_000);

const aura = makeListing({
  id: "aura",
  title: "AuraSound Q45",
  url: `https://www.amazon.com/dp/${RUN}-aura`,
  price: 189.99,
  matchType: "EXACT",
  storeName: "Amazon.com",
});
const vellum = makeListing({
  id: "vellum",
  title: "Vellum H7",
  platform: "TARGET",
  storeName: "Target",
  url: `https://www.target.com/p/${RUN}-vellum`,
  price: 139.5,
});

describe.skipIf(!isTestDb)("#20 wishlist (test database)", () => {
  let db: PrismaClient;
  let alice: string;
  let bob: string;

  beforeAll(async () => {
    db = new PrismaClient({ datasourceUrl: url });
    alice = (await db.user.create({ data: { email: `${RUN}-a@example.test` } }))
      .id;
    bob = (await db.user.create({ data: { email: `${RUN}-b@example.test` } }))
      .id;
  });

  afterAll(async () => {
    // Cascades to WishlistItem.
    await db.user.deleteMany({ where: { email: { startsWith: RUN } } });
    await db.$disconnect();
  });

  it("US-7 AC1: saves a listing snapshot with its price and the deal score seen", async () => {
    const saved = await saveItem(db, alice, {
      listing: aura,
      dealScore: 61,
      now: at(0),
    });
    expect(saved.created).toBe(true);
    const [row] = await listItems(db, alice);
    expect(row).toEqual({
      id: saved.id,
      platform: "AMAZON",
      storeName: "Amazon.com",
      url: aura.url,
      title: "AuraSound Q45",
      imageUrl: null,
      matchType: "EXACT",
      priceAtSave: 189.99,
      priceNow: null,
      dealScoreAtSave: 61,
      savedAt: at(0),
    });
  });

  it("#20 AC3: saving the same URL again returns the first save, unchanged", async () => {
    const first = (await listItems(db, alice))[0];
    const again = await saveItem(db, alice, {
      listing: { ...aura, price: 99 },
      now: at(5),
    });
    expect(again).toEqual({ id: first.id, created: false });
    const rows = await listItems(db, alice);
    expect(rows).toHaveLength(1);
    expect(rows[0].priceAtSave).toBe(189.99);
    expect(rows[0].savedAt).toEqual(at(0));
  });

  it("US-7 AC3: each shopper sees only their own items, newest first", async () => {
    await saveItem(db, alice, { listing: vellum, now: at(10) });
    await saveItem(db, bob, { listing: vellum, now: at(11) });
    expect((await listItems(db, alice)).map((r) => r.title)).toEqual([
      "Vellum H7",
      "AuraSound Q45",
    ]);
    expect((await listItems(db, bob)).map((r) => r.title)).toEqual([
      "Vellum H7",
    ]);
    expect(await countItems(db, alice)).toBe(2);
    expect(await countItems(db, bob)).toBe(1);
  });

  it("#20: savedUrls maps each of the shopper's saved URLs to its item id", async () => {
    const rows = await listItems(db, alice);
    expect(await savedUrls(db, alice)).toEqual(
      Object.fromEntries(rows.map((r) => [r.url, r.id])),
    );
  });

  it("US-7 AC3: another shopper can't remove an item that isn't theirs", async () => {
    const [aliceVellum] = await listItems(db, alice);
    expect(await removeItem(db, bob, aliceVellum.id)).toBe(false);
    expect(await countItems(db, alice)).toBe(2);
    expect(await removeItem(db, alice, "no-such-id")).toBe(false);
  });

  it("US-7 AC2: refreshPrices updates only that shopper's matching items", async () => {
    const updated = await refreshPrices(db, alice, [
      { url: vellum.url, price: 129 },
      { url: "https://example.com/not-saved", price: 1 },
    ]);
    expect(updated).toBe(1);
    const aliceVellum = (await listItems(db, alice)).find(
      (r) => r.title === "Vellum H7",
    );
    expect(aliceVellum?.priceNow).toBe(129);
    expect((await listItems(db, bob))[0].priceNow).toBeNull();
    expect(await refreshPrices(db, alice, [])).toBe(0);
  });

  it("US-7: the owner can remove their item", async () => {
    const [first] = await listItems(db, alice);
    expect(await removeItem(db, alice, first.id)).toBe(true);
    expect(await countItems(db, alice)).toBe(1);
  });
});
