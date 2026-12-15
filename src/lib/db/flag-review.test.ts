import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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

  it("US-9 AC3: a repeat report's decision can't overwrite another group's override", async () => {
    const u = listingUrl("repeat-conflict");
    const a = await report(u, `h-${RUN}@example.test`);
    await resolveFlagGroup(db, a.id, {
      action: "REMOVE_FROM_SEARCH",
      adminNote: null,
      admin: ADMIN,
    });
    const b = await report(u, `i-${RUN}@example.test`);
    expect(
      await resolveFlagGroup(db, b.id, {
        action: "RELABEL_SIMILAR",
        adminNote: null,
        admin: ADMIN,
      }),
    ).toBe("conflict");
    expect(await readOverrides(db, [u])).toEqual([
      { listingUrl: u, queryHash: HASH, action: "REMOVE_FROM_SEARCH" },
    ]);
    const row = await db.matchFlag.findUnique({ where: { id: b.id } });
    expect(row?.status).toBe("OPEN");
  });

  it("US-9 AC3: reopening one group keeps an override another resolved group relies on", async () => {
    const u = listingUrl("repeat-reopen");
    const relabel = {
      action: "RELABEL_SIMILAR" as const,
      adminNote: null,
      admin: ADMIN,
    };
    const a = await report(u, `j-${RUN}@example.test`);
    await resolveFlagGroup(db, a.id, relabel);
    const b = await report(u, `k-${RUN}@example.test`);
    expect(await resolveFlagGroup(db, b.id, relabel)).toBe("resolved");
    await reopenFlagGroup(db, b.id);
    expect(await readOverrides(db, [u])).toEqual([
      { listingUrl: u, queryHash: HASH, action: "RELABEL_SIMILAR" },
    ]);
    await reopenFlagGroup(db, a.id);
    expect(await readOverrides(db, [u])).toEqual([]);
  });

  it("US-9 AC3: reopening one search's block keeps a block another search decided", async () => {
    const u = listingUrl("block-reopen");
    const block = {
      action: "BLOCK_EVERYWHERE" as const,
      adminNote: null,
      admin: ADMIN,
    };
    const a = await report(u, `l-${RUN}@example.test`);
    const b = await report(u, `m-${RUN}@example.test`, {
      queryHash: "y".repeat(64),
    });
    await resolveFlagGroup(db, a.id, block);
    await resolveFlagGroup(db, b.id, block);
    await reopenFlagGroup(db, a.id);
    expect(await readOverrides(db, [u])).toEqual([
      { listingUrl: u, queryHash: null, action: "BLOCK_EVERYWHERE" },
    ]);
  });
});

// A second admin's transaction can pass the OPEN check, then wait on the
// first's row lock and update nothing (#24 review). Simulated with a fake
// transaction so the race is deterministic.
describe("resolveFlagGroup when another admin got there first", () => {
  it("US-9 AC3: updates nothing, writes no override and reports it as already resolved", async () => {
    const flag = {
      id: "f1",
      listingUrl: "https://example.com/x",
      queryHash: HASH,
      status: "OPEN",
      resolvedAt: null,
    };
    const upsert = vi.fn();
    const create = vi.fn();
    const tx = {
      matchFlag: {
        findUnique: vi.fn(async () => flag),
        findFirst: vi.fn(async () => null),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      listingOverride: { upsert, create, findFirst: vi.fn(async () => null) },
    };
    const db = {
      $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    } as unknown as PrismaClient;
    for (const action of ["RELABEL_SIMILAR", "BLOCK_EVERYWHERE"] as const) {
      expect(
        await resolveFlagGroup(db, "f1", {
          action,
          adminNote: null,
          admin: ADMIN,
        }),
      ).toBe("already-resolved");
    }
    expect(upsert).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});
