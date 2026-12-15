import { readFileSync } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { searchHash } from "../src/lib/search/query-hash";
import { listingSchema } from "../src/lib/sources/types";
import { expectNoCriticalAxeViolations } from "./support/axe";
import { expect, test } from "./support/test";
import {
  deleteTestUser,
  signInWithMagicLink,
  testDatabaseUrl,
  testDb,
  testEmail,
} from "./support/test-auth";

// Cookies and the sign-in link stay out of playwright-report/.
test.use({ trace: "off" });

// #25 AC2: the pages no other spec reaches (/sign-in, /account,
// /account-deleted, /admin, /admin/flags/:id). The homepage, Results,
// Compare, the report and sign-in dialogs and Wishlist are scanned in their
// flows.

test("US-8 AC1, #25 AC2: a guest opening /wishlist lands on /sign-in; /sign-in and /account-deleted pass axe", async ({
  page,
}, testInfo) => {
  await page.goto("/wishlist");
  await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Fwishlist$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Sign in to DealPilot" }),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: /email/i })).toBeVisible();
  await expectNoCriticalAxeViolations(page, testInfo, "sign-in");

  await page.goto("/account-deleted");
  await expect(
    page.getByRole("heading", { level: 1, name: "Your account was deleted" }),
  ).toBeVisible();
  await expectNoCriticalAxeViolations(page, testInfo, "account-deleted");
});

const dbUrl = testDatabaseUrl();

const fixture = JSON.parse(
  readFileSync(
    path.join(__dirname, "../tests/fixtures/search/headphones-results.json"),
    "utf8",
  ),
) as { listings: unknown[] };
const listing = listingSchema.parse(fixture.listings[0]);

test.describe("US-9 AC1: /account and /admin", () => {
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

  test.afterEach(async () => {
    if (!db) return;
    try {
      await deleteTestUser(db, email);
    } finally {
      await db.$disconnect();
    }
  });

  test("US-9 AC1, #25 AC2: a shopper sees the 403 screen; the same user made ADMIN in the database sees /admin, and /admin/flags/:id, which pass axe; /account passes axe", async ({
    page,
  }, testInfo) => {
    if (!db) throw new Error("no test database");
    await signInWithMagicLink(page, db, email);
    const user = await db.user.findUniqueOrThrow({
      where: { email },
      select: { id: true },
    });

    await page.goto("/account");
    await expect(
      page.getByRole("heading", { level: 1, name: "Account" }),
    ).toBeVisible();
    await expectNoCriticalAxeViolations(page, testInfo, "account");

    // The forbidden screen, with no admin content. Not the HTTP status: the
    // role check runs inside Suspense after the 200 shell has streamed
    // (cacheComponents), so the response says 200 (reported as a follow-up).
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "You don't have access to this page" }),
    ).toBeVisible();
    await expect(page.getByText("403", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 1, name: "Admin" }),
    ).toHaveCount(0);

    // ADMIN is set only in the database (CLAUDE.md), on this test's own user.
    await db.user.update({ where: { email }, data: { role: "ADMIN" } });
    const admin = await page.goto("/admin");
    expect(admin?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: "Admin" }),
    ).toBeVisible();
    await expectNoCriticalAxeViolations(page, testInfo, "admin");

    // One flag of this test's own user (deleted with it), to review.
    const flag = await db.matchFlag.create({
      data: {
        userId: user.id,
        listingUrl: listing.url,
        listing: JSON.parse(JSON.stringify(listing)),
        query: "wireless headphones",
        queryHash: searchHash(["wireless headphones"]),
        attributes: { budget: 200 },
        reason: "DIFFERENT_PRODUCT",
      },
    });
    await page.goto(`/admin/flags/${flag.id}`);
    await expect(
      page.getByRole("heading", { level: 1, name: /Review flagged match/ }),
    ).toBeVisible();
    await expectNoCriticalAxeViolations(page, testInfo, "admin-flag-review");
  });
});
