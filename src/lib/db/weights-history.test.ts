import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  HISTORY_LIMIT,
  listRecentSearches,
  recordSearch,
} from "./search-history";
import { loadDefaultWeights, saveDefaultWeights } from "./user-weights";

// These tests write rows, so they only run against a database whose name ends
// in "_test" (CI's throwaway dealpilot_test, or a local one).
const url = process.env.DATABASE_URL;
const isTestDb = !!url && new URL(url).pathname.endsWith("_test");

const RUN = `t${Date.now()}`;
const T0 = Date.UTC(2026, 11, 13, 12, 0, 0);
const at = (seconds: number) => new Date(T0 + seconds * 1000);

describe.skipIf(!isTestDb)("#21 weights and history (test database)", () => {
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
    // Cascades to SearchHistory.
    await db.user.deleteMany({ where: { email: { startsWith: RUN } } });
    await db.$disconnect();
  });

  describe("default weights", () => {
    it("US-4 AC3: a user with no saved weights loads null (Results then uses 30/45/25)", async () => {
      expect(await loadDefaultWeights(db, bob)).toBeNull();
    });

    it("#21 AC1: saved weights load back on the next visit, and a second save replaces them", async () => {
      await saveDefaultWeights(db, alice, {
        price: 70,
        quality: 20,
        popularity: 10,
      });
      expect(await loadDefaultWeights(db, alice)).toEqual({
        price: 70,
        quality: 20,
        popularity: 10,
      });
      await saveDefaultWeights(db, alice, {
        price: 15,
        quality: 65,
        popularity: 20,
      });
      expect(await loadDefaultWeights(db, alice)).toEqual({
        price: 15,
        quality: 65,
        popularity: 20,
      });
      expect(await loadDefaultWeights(db, bob)).toBeNull();
    });

    it("US-4 AC3: a corrupt stored value loads as null instead of breaking Results", async () => {
      await db.user.update({
        where: { id: bob },
        data: { defaultWeights: { price: "lots" } },
      });
      expect(await loadDefaultWeights(db, bob)).toBeNull();
    });
  });

  describe("search history", () => {
    it(`#21 AC2: an 11th search leaves the newest ${HISTORY_LIMIT}, newest first`, async () => {
      for (let i = 1; i <= 11; i++) {
        await recordSearch(db, alice, { query: `q${i}`, now: at(i) });
      }
      const rows = await listRecentSearches(db, alice);
      expect(rows.map((r) => r.query)).toEqual([
        "q11",
        "q10",
        "q9",
        "q8",
        "q7",
        "q6",
        "q5",
        "q4",
        "q3",
        "q2",
      ]);
      expect(rows[0]).toMatchObject({ attributes: {}, createdAt: at(11) });
      // Trimmed rows are deleted, not just hidden (PRD privacy).
      expect(await db.searchHistory.count({ where: { userId: alice } })).toBe(
        HISTORY_LIMIT,
      );
    });

    it("#21 AC2: repeating a search moves it to the top instead of adding a row", async () => {
      await recordSearch(db, alice, { query: "q5", now: at(20) });
      await recordSearch(db, alice, { query: "q5", now: at(21) });
      const rows = await listRecentSearches(db, alice);
      expect(rows.map((r) => r.query).slice(0, 3)).toEqual([
        "q5",
        "q11",
        "q10",
      ]);
      expect(rows).toHaveLength(HISTORY_LIMIT);
      expect(rows.filter((r) => r.query === "q5")).toHaveLength(1);
      expect(rows[0].createdAt).toEqual(at(21));
    });

    it("#21 AC2: concurrent duplicates (dev Strict Mode's second request) leave one row", async () => {
      await Promise.all([
        recordSearch(db, bob, { query: "same", now: at(30) }),
        recordSearch(db, bob, { query: "same", now: at(30) }),
        recordSearch(db, bob, { query: "same", now: at(30) }),
      ]);
      const rows = await listRecentSearches(db, bob);
      expect(rows.map((r) => r.query)).toEqual(["same"]);
    });

    it("#21 AC2: concurrent different searches still leave at most 10", async () => {
      await Promise.all(
        Array.from({ length: 15 }, (_, i) =>
          recordSearch(db, bob, { query: `c${i}`, now: at(40 + i) }),
        ),
      );
      expect(await db.searchHistory.count({ where: { userId: bob } })).toBe(
        HISTORY_LIMIT,
      );
    });

    it("#21 AC2: equal timestamps order deterministically by id, descending", async () => {
      const carol = (
        await db.user.create({ data: { email: `${RUN}-c@example.test` } })
      ).id;
      for (const q of ["x", "y", "z"]) {
        await recordSearch(db, carol, { query: q, now: at(100) });
      }
      const rows = await listRecentSearches(db, carol);
      const ids = rows.map((r) => r.id);
      expect(ids).toEqual([...ids].sort().reverse());
    });

    it("#21 AC3: users never see one another's history", async () => {
      const aliceRows = await listRecentSearches(db, alice);
      const bobRows = await listRecentSearches(db, bob);
      expect(aliceRows.every((r) => r.query.startsWith("q"))).toBe(true);
      expect(bobRows.some((r) => r.query.startsWith("q"))).toBe(false);
      const aliceIds = new Set(aliceRows.map((r) => r.id));
      expect(bobRows.some((r) => aliceIds.has(r.id))).toBe(false);
    });
  });
});
