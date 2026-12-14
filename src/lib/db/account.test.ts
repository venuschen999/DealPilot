import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeListing } from "../search/listing-fixture";
import { deleteAccount } from "./account";
import { saveItem } from "./wishlist";

// Writes rows, so it only runs against a database whose name ends in "_test".
const url = process.env.DATABASE_URL;
const isTestDb = !!url && new URL(url).pathname.endsWith("_test");
const RUN = `acct${Date.now()}`;

describe.skipIf(!isTestDb)("#27 AC3 deleteAccount (test database)", () => {
  let db: PrismaClient;
  let gone: { id: string; email: string };
  let kept: { id: string; email: string };

  async function seed(email: string) {
    const user = await db.user.create({ data: { email } });
    await db.account.create({
      data: {
        userId: user.id,
        type: "oidc",
        provider: "google",
        providerAccountId: `${email}-google`,
      },
    });
    await db.session.create({
      data: {
        userId: user.id,
        sessionToken: `${email}-session`,
        expires: new Date(Date.now() + 86_400_000),
      },
    });
    await db.verificationToken.create({
      data: {
        identifier: email,
        token: `${email}-token`,
        expires: new Date(Date.now() + 86_400_000),
      },
    });
    await saveItem(db, user.id, {
      listing: makeListing({ url: `https://www.amazon.com/dp/${email}` }),
      now: new Date(),
    });
    await db.searchHistory.create({
      data: { userId: user.id, query: "headphones", attributes: {} },
    });
    await db.matchFlag.create({
      data: {
        userId: user.id,
        listingUrl: `https://www.amazon.com/dp/${email}`,
        listing: {},
        query: "headphones",
        queryHash: "h",
        attributes: {},
        reason: "OTHER",
      },
    });
    const windowStart = new Date(Date.UTC(2026, 11, 1));
    for (const prefix of ["", "explain:", "extract:"]) {
      await db.rateLimit.create({
        data: { key: `${prefix}user:${user.id}`, windowStart, count: 1 },
      });
    }
    return { id: user.id, email };
  }

  const counts = async (u: { id: string; email: string }) => ({
    user: await db.user.count({ where: { id: u.id } }),
    accounts: await db.account.count({ where: { userId: u.id } }),
    sessions: await db.session.count({ where: { userId: u.id } }),
    wishlist: await db.wishlistItem.count({ where: { userId: u.id } }),
    history: await db.searchHistory.count({ where: { userId: u.id } }),
    flags: await db.matchFlag.count({ where: { userId: u.id } }),
    tokens: await db.verificationToken.count({
      where: { identifier: u.email },
    }),
    rateLimits: await db.rateLimit.count({
      where: { key: { endsWith: `user:${u.id}` } },
    }),
  });

  beforeAll(async () => {
    db = new PrismaClient({ datasourceUrl: url });
    gone = await seed(`${RUN}-gone@example.test`);
    kept = await seed(`${RUN}-kept@example.test`);
  });

  afterAll(async () => {
    await db.verificationToken.deleteMany({
      where: { identifier: { startsWith: RUN } },
    });
    await db.rateLimit.deleteMany({
      where: { key: { endsWith: `user:${kept.id}` } },
    });
    await db.user.deleteMany({ where: { email: { startsWith: RUN } } });
    await db.$disconnect();
  });

  it("#27 AC3: removes the user and all their data", async () => {
    await deleteAccount(db, gone.id);
    expect(await counts(gone)).toEqual({
      user: 0,
      accounts: 0,
      sessions: 0,
      wishlist: 0,
      history: 0,
      flags: 0,
      tokens: 0,
      rateLimits: 0,
    });
  });

  it("#27 AC3: leaves every other user's data alone", async () => {
    expect(await counts(kept)).toEqual({
      user: 1,
      accounts: 1,
      sessions: 1,
      wishlist: 1,
      history: 1,
      flags: 1,
      tokens: 1,
      rateLimits: 3,
    });
  });

  it("#27: deleting an account that is already gone is not an error", async () => {
    await expect(deleteAccount(db, gone.id)).resolves.toBeUndefined();
  });
});
