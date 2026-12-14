import { afterAll, describe, expect, it } from "vitest";
import fixture from "../../../tests/fixtures/search/headphones-results.json";
import {
  hasTestDatabase,
  isLocalTestDatabase,
} from "../../../tests/helpers/test-database";
import { listingSchema } from "../sources/types";
import { prisma } from "./prisma";
import { createMatchFlag } from "./match-flags";

describe("isLocalTestDatabase", () => {
  it("allows only a *_test database on this machine", () => {
    expect(
      isLocalTestDatabase("postgresql://u:p@localhost:5432/dealpilot_test"),
    ).toBe(true);
    expect(
      isLocalTestDatabase("postgresql://u:p@127.0.0.1:54352/dealpilot_test"),
    ).toBe(true);
    expect(isLocalTestDatabase("postgresql://u:p@localhost/dealpilot")).toBe(
      false,
    );
    expect(
      isLocalTestDatabase(
        "postgresql://u:p@ep-x-pooler.us-east-2.aws.neon.tech/dealpilot_test",
      ),
    ).toBe(false);
    expect(isLocalTestDatabase(undefined)).toBe(false);
    expect(isLocalTestDatabase("not a url")).toBe(false);
  });
});

// Real PostgreSQL: CI's service database, or locally
// DATABASE_URL=postgresql://…@127.0.0.1:<port>/dealpilot_test.
describe.skipIf(!hasTestDatabase)("createMatchFlag (integration)", () => {
  const listing = listingSchema.parse(fixture.listings[4]); // eBay renewed Q45
  const base = {
    listing,
    query: "wireless headphones",
    queryHash: "a".repeat(64),
    attributes: { budget: 200 },
    reason: "WRONG_COLOR_OR_SIZE" as const,
    note: "Renewed, not new",
  };
  const emails: string[] = [];

  async function shopper() {
    const email = `flag-${crypto.randomUUID()}@example.test`;
    emails.push(email);
    return prisma.user.create({ data: { email } });
  }

  // Only this file's users: other DB test files (#21) run in parallel on the
  // same database, and deleting their users cascades to their rows mid-test.
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await prisma.$disconnect();
  });

  it("US-2 AC4: stores the listing snapshot, query, queryHash, attributes, reason and note as an OPEN flag", async () => {
    const user = await shopper();
    const result = await createMatchFlag({ ...base, userId: user.id });

    expect(result).toMatchObject({ created: true, status: "OPEN" });
    const row = await prisma.matchFlag.findUniqueOrThrow({
      where: { id: result.id },
    });
    expect(row).toMatchObject({
      userId: user.id,
      listingUrl: listing.url,
      listing,
      query: "wireless headphones",
      queryHash: base.queryHash,
      attributes: { budget: 200 },
      reason: "WRONG_COLOR_OR_SIZE",
      note: "Renewed, not new",
      status: "OPEN",
      resolution: null,
    });
  });

  it("US-2 AC4: a repeat report of the same listing and search by the same shopper returns the open flag instead of a second row", async () => {
    const user = await shopper();
    const first = await createMatchFlag({ ...base, userId: user.id });
    const again = await createMatchFlag({
      ...base,
      userId: user.id,
      reason: "OTHER",
      note: null,
    });

    expect(again).toEqual({ id: first.id, status: "OPEN", created: false });
    expect(await prisma.matchFlag.count({ where: { userId: user.id } })).toBe(
      1,
    );
  });

  it("US-2 AC4: other shoppers and other searches get their own flags", async () => {
    const [a, b] = [await shopper(), await shopper()];
    const fromA = await createMatchFlag({ ...base, userId: a.id });
    const fromB = await createMatchFlag({ ...base, userId: b.id });
    const otherSearch = await createMatchFlag({
      ...base,
      userId: a.id,
      queryHash: "b".repeat(64),
    });

    expect(new Set([fromA.id, fromB.id, otherSearch.id]).size).toBe(3);
  });
});
