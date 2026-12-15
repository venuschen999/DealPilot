import { readFileSync } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { searchHash } from "../src/lib/search/query-hash";
import { listingSchema } from "../src/lib/sources/types";
import { expectNoCriticalAxeViolations } from "./support/axe";
import { card } from "./support/results";
import {
  EXTRACTED,
  GENERATED_QUERIES,
  MODEL_FEATURES,
  SHOPPER,
  searchFromHomepage,
} from "./support/search-page";
import { expect, test } from "./support/test";
import {
  deleteTestUser,
  signInWithMagicLink,
  testDatabaseUrl,
  testDb,
  testEmail,
} from "./support/test-auth";

const EXTRA_FEATURE = "Folds flat for travel";
const LISTING_ID = "vellum-h7-target";
const NOTE = "This is the on-ear H7 Lite, not the over-ear H7.";

// The listing exactly as the browser received it from the recorded search.
const fixture = JSON.parse(
  readFileSync(
    path.join(__dirname, "../tests/fixtures/search/headphones-results.json"),
    "utf8",
  ),
) as { listings: unknown[] };
const expectedListing = listingSchema.parse(
  fixture.listings.find((l) => (l as { id?: unknown }).id === LISTING_ID),
);

const dbUrl = testDatabaseUrl();

// Cookies and the sign-in link stay out of playwright-report/.
test.use({ trace: "off" });

test.describe("US-2 AC4 (#22): report a wrong match", () => {
  // Never skips in CI, where the throwaway database exists (as saved-weights).
  test.skip(
    !dbUrl && !process.env.CI,
    "needs DATABASE_URL on a local *_test database",
  );

  let db: PrismaClient | undefined;
  let email: string;

  test.beforeEach(() => {
    expect(dbUrl, "DATABASE_URL must be a local *_test database").not.toBe(
      null,
    );
    db = testDb(dbUrl ?? "");
    email = testEmail();
  });

  // Only this test's own user: deleting it cascades its sessions and flags,
  // so parallel tests' rows are never touched.
  test.afterEach(async () => {
    if (!db) return;
    try {
      await deleteTestUser(db, email);
    } finally {
      await db.$disconnect();
    }
  });

  test("US-2 AC4, #22, #25: a report started from the homepage keeps the typed text, the search's queries and the confirmed attributes", async ({
    page,
    api,
  }, testInfo) => {
    if (!db) throw new Error("no test database");
    await signInWithMagicLink(page, db, email);
    const user = await db.user.findUniqueOrThrow({
      where: { email },
      select: { id: true },
    });

    await searchFromHomepage(page, { extraFeature: EXTRA_FEATURE });
    const sentQueries = api.searchQueries[0];
    expect(sentQueries).toEqual(GENERATED_QUERIES);
    expect(sentQueries).not.toContain(SHOPPER.product);

    const listingCard = card(page, expectedListing.title);
    await listingCard
      .getByRole("button", { name: "Not what you searched for?" })
      .click();

    const dialog = page.getByRole("dialog", { name: "Report a wrong match" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(expectedListing.title);
    await expect(
      dialog.getByRole("button", { name: "Submit report" }),
    ).toBeDisabled();
    await expectNoCriticalAxeViolations(
      page,
      testInfo,
      "results-report-dialog",
    );

    await dialog.getByRole("radio", { name: "Wrong color or size" }).check();
    await dialog.getByRole("textbox", { name: /Details/ }).fill(NOTE);
    const posted = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/flags" &&
        r.request().method() === "POST",
    );
    await dialog.getByRole("button", { name: "Submit report" }).click();
    expect((await posted).status()).toBe(201);
    await expect(dialog).toBeHidden();
    await expect(listingCard.getByRole("status")).toHaveText(
      "Thanks, we'll review this listing",
    );

    const rows = await db.matchFlag.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId: user.id,
      listingUrl: expectedListing.url,
      listing: JSON.parse(JSON.stringify(expectedListing)),
      // #22 (PR #66): the shopper's own words, not the generated query, and
      // the id of the exact array the browser sent to /api/search.
      query: SHOPPER.product,
      queryHash: searchHash(sentQueries),
      reason: "WRONG_COLOR_OR_SIZE",
      note: NOTE,
      status: "OPEN",
      resolution: null,
    });
    // Every confirmed attribute, including the feature added in Edit
    // attributes, plus the search's budget. Nothing else.
    expect(rows[0].attributes).toEqual({
      ...EXTRACTED,
      features: [...MODEL_FEATURES, EXTRA_FEATURE],
      budget: Number(SHOPPER.budget),
    });
    expect(api.flagReports).toBe(1);
    expect(api.searchCalls).toBe(1);
  });
});
