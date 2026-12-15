import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeListing } from "../search/listing-fixture";
import {
  getFlagReview,
  listFlagGroups,
  readOverrides,
  reopenFlagGroup,
  resolveFlagGroup,
} from "./flag-review";

// Writes rows, so it only runs against a database whose name ends in "_test".
const url = process.env.DATABASE_URL;
const isTestDb = !!url && new URL(url).pathname.endsWith("_test");
const RUN = `review${Date.now()}`;
const HASH = "h".repeat(64);
const ADMIN = "admin@example.test";

describe.skipIf(!isTestDb)("#24 flag review queries (test database)", () => {
  let db: PrismaClient;
  const users: string[] = [];

  async function report(
    listingUrl: string,
    email: string,
    opts: { note?: string; at?: Date; queryHash?: string } = {},
  ) {
    const user = await db.user.upsert({
      where: { email },
      create: { email },
      update: {},
    });
    users.push(user.id);
    const listing = makeListing({ id: listingUrl, url: listingUrl });
    return db.matchFlag.create({
      data: {
        userId: user.id,
        listingUrl,
        listing,
        query: "black anc headphones",
        queryHash: opts.queryHash ?? HASH,
        attributes: { color: "Black" },
        reason: "WRONG_COLOR_OR_SIZE",
        note: opts.note ?? null,
        createdAt: opts.at,
      },
    });
  }

  const listingUrl = (n: string) => `https://example.com/${RUN}/${n}`;

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url });
  });

  afterAll(async () => {
    await db.listingOverride.deleteMany({
      where: { listingUrl: { startsWith: `https://example.com/${RUN}` } },
    });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  it("US-9 AC3: groups reports of one listing in one search and shows them with masked emails", async () => {
    const u = listingUrl("group");
    await report(u, `jane-${RUN}@gmail.com`, {
      note: "Silver, not black",
      at: new Date("2026-12-10T10:00:00Z"),
    });
    const newest = await report(u, `max-${RUN}@outlook.com`, {
      at: new Date("2026-12-11T10:00:00Z"),
    });
    await report(u, `other-${RUN}@example.test`, { queryHash: "o".repeat(64) });

    const groups = (await listFlagGroups(db)).filter((g) => g.listingUrl === u);
    expect(groups).toHaveLength(2);
    const grouped = groups.find((g) => g.reportCount === 2);
    expect(grouped).toMatchObject({ id: newest.id, status: "OPEN" });

    const review = await getFlagReview(db, newest.id);
    expect(review?.reports.map((r) => [r.email, r.note])).toEqual([
      ["j•••@gmail.com", "Silver, not black"],
      ["m•••@outlook.com", null],
    ]);
    expect(review?.listing?.url).toBe(u);
  });

  it("US-9 AC3: an unknown id has no review", async () => {
    expect(await getFlagReview(db, "nope")).toBeNull();
  });

  it("US-9 AC3: relabel resolves the whole group and writes a search-scoped override", async () => {
    const u = listingUrl("relabel");
    const first = await report(u, `a-${RUN}@example.test`);
    const second = await report(u, `b-${RUN}@example.test`);
    const result = await resolveFlagGroup(db, second.id, {
      action: "RELABEL_SIMILAR",
      adminNote: "Color missed",
      admin: ADMIN,
    });
    expect(result).toBe("resolved");
    const rows = await db.matchFlag.findMany({ where: { listingUrl: u } });
    expect(rows.map((r) => [r.status, r.resolution, r.resolvedBy])).toEqual([
      ["RESOLVED", "RELABEL_SIMILAR", ADMIN],
      ["RESOLVED", "RELABEL_SIMILAR", ADMIN],
    ]);
    expect(rows.find((r) => r.id === first.id)?.adminNote).toBe("Color missed");
    expect(await readOverrides(db, [u])).toEqual([
      { listingUrl: u, queryHash: HASH, action: "RELABEL_SIMILAR" },
    ]);
  });

  it("US-9 AC3: a resolved flag can't be resolved again until reopened", async () => {
    const u = listingUrl("twice");
    const flag = await report(u, `c-${RUN}@example.test`);
    const decision = {
      action: "DISMISSED" as const,
      adminNote: null,
      admin: ADMIN,
    };
    expect(await resolveFlagGroup(db, flag.id, decision)).toBe("resolved");
    expect(await resolveFlagGroup(db, flag.id, decision)).toBe(
      "already-resolved",
    );
    expect(await resolveFlagGroup(db, "nope", decision)).toBe("not-found");
  });

  it("US-9 AC3: dismiss writes no override", async () => {
    const u = listingUrl("dismiss");
    const flag = await report(u, `d-${RUN}@example.test`);
    await resolveFlagGroup(db, flag.id, {
      action: "DISMISSED",
      adminNote: null,
      admin: ADMIN,
    });
    expect(await readOverrides(db, [u])).toEqual([]);
  });

  it("US-9 AC3: block writes one global override, even when decided twice", async () => {
    const u = listingUrl("block");
    const one = await report(u, `e-${RUN}@example.test`);
    const two = await report(u, `f-${RUN}@example.test`, {
      queryHash: "z".repeat(64),
    });
    const block = {
      action: "BLOCK_EVERYWHERE" as const,
      adminNote: null,
      admin: ADMIN,
    };
    await resolveFlagGroup(db, one.id, block);
    await resolveFlagGroup(db, two.id, block);
    expect(await readOverrides(db, [u])).toEqual([
      { listingUrl: u, queryHash: null, action: "BLOCK_EVERYWHERE" },
    ]);
  });

  it("US-9 AC3: reopen restores the group and removes the override it wrote", async () => {
    const u = listingUrl("reopen");
    const flag = await report(u, `g-${RUN}@example.test`);
    await resolveFlagGroup(db, flag.id, {
      action: "REMOVE_FROM_SEARCH",
      adminNote: "x",
      admin: ADMIN,
    });
    expect(await reopenFlagGroup(db, flag.id)).toBe("reopened");
    const row = await db.matchFlag.findUnique({ where: { id: flag.id } });
    expect(row).toMatchObject({
      status: "OPEN",
      resolution: null,
      adminNote: null,
      resolvedBy: null,
      resolvedAt: null,
    });
    expect(await readOverrides(db, [u])).toEqual([]);
    expect(await reopenFlagGroup(db, flag.id)).toBe("not-resolved");
    expect(await reopenFlagGroup(db, "nope")).toBe("not-found");
  });
});
