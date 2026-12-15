import { readFileSync } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { listingSchema } from "../src/lib/sources/types";
import { expectNoCriticalAxeViolations } from "./support/axe";
import { card } from "./support/results";
import { expect, test } from "./support/test";
import {
  deleteTestUser,
  signInWithMagicLink,
  testDatabaseUrl,
  testDb,
  testEmail,
} from "./support/test-auth";

const RESULTS_URL = "/results?q=wireless+headphones&budget=200";
const LISTING_ID = "vellum-h7-target";

const fixture = JSON.parse(
  readFileSync(
    path.join(__dirname, "../tests/fixtures/search/headphones-results.json"),
    "utf8",
  ),
) as { listings: unknown[] };
const listing = listingSchema.parse(
  fixture.listings.find((l) => (l as { id?: unknown }).id === LISTING_ID),
);
const PRICE = `$${listing.price.toFixed(2)}`; // $139.50

const dbUrl = testDatabaseUrl();

// Cookies and the sign-in link stay out of playwright-report/.
test.use({ trace: "off" });

test.describe("US-7 (#20): wishlist", () => {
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

  // Only this test's own user: deleting it cascades its sessions and
  // wishlist items, so parallel tests' rows are never touched.
  test.afterEach(async () => {
    if (!db) return;
    try {
      await deleteTestUser(db, email);
    } finally {
      await db.$disconnect();
    }
  });

  test("US-7 AC1–AC2, US-8 AC2, #25 AC1: guest taps the heart → signs in → the item is saved → Wishlist row", async ({
    page,
    api,
  }, testInfo) => {
    if (!db) throw new Error("no test database");

    // As a guest: the heart opens the sign-in dialog in place.
    await page.goto(RESULTS_URL);
    await card(page, listing.title)
      .getByRole("button", { name: `Save ${listing.title} to wishlist` })
      .click();
    const dialog = page.getByRole("dialog", {
      name: `Sign in to save ${listing.title} to your wishlist`,
    });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: /email/i })).toBeVisible();
    await expectNoCriticalAxeViolations(page, testInfo, "sign-in-dialog");

    // The dialog's own return address carries the pending save.
    const callbackUrl = await dialog
      .locator('input[name="callbackUrl"]')
      .first()
      .inputValue();
    const back = new URL(callbackUrl, "http://e2e.invalid");
    expect(back.pathname).toBe("/results");
    expect(back.searchParams.get("save")).toBe(LISTING_ID);
    expect(back.searchParams.get("budget")).toBe("200");

    // Opening the link returns to Results, where the save completes through
    // the real POST /api/wishlist.
    const saved = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/wishlist" &&
        r.request().method() === "POST",
    );
    await signInWithMagicLink(page, db, email, callbackUrl);
    expect((await saved).status()).toBe(201);
    await expect(
      page.getByRole("status").filter({ hasText: "saved to your wishlist" }),
    ).toContainText(`${listing.title} was saved to your wishlist.`);
    await expect(
      card(page, listing.title).getByRole("button", {
        name: `Save ${listing.title} to wishlist`,
      }),
    ).toHaveAttribute("aria-pressed", "true");
    // The pending action leaves the URL, so a reload can't repeat it.
    await expect(page).not.toHaveURL(/[?&]save=/);

    const user = await db.user.findUniqueOrThrow({
      where: { email },
      select: { id: true, wishlist: true },
    });
    expect(user.wishlist).toHaveLength(1);
    expect(user.wishlist[0]).toMatchObject({
      userId: user.id,
      url: listing.url,
      title: listing.title,
      platform: listing.platform,
      snapshot: JSON.parse(JSON.stringify(listing)),
    });
    expect(Number(user.wishlist[0].priceAtSave)).toBe(listing.price);

    // US-7 AC2: current price, price when saved, Open listing in a new tab.
    await page.goto("/wishlist");
    const row = page.getByRole("article", { name: listing.title, exact: true });
    await expect(row).toBeVisible();
    await expect(row).toContainText(PRICE);
    await expect(row).toContainText(`${PRICE} when saved`);
    const open = row.getByRole("link", { name: /^Open listing/ });
    await expect(open).toHaveAttribute("href", listing.url);
    await expect(open).toHaveAttribute("target", "_blank");
    await expectNoCriticalAxeViolations(page, testInfo, "wishlist");

    // Remove goes through the real DELETE /api/wishlist/:id.
    const removed = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname.startsWith("/api/wishlist/") &&
        r.request().method() === "DELETE",
    );
    await row.getByRole("button", { name: `Remove ${listing.title}` }).click();
    expect((await removed).ok()).toBe(true);
    await expect(
      page.getByRole("heading", { name: "Your wishlist is empty" }),
    ).toBeVisible();
    expect(await db.wishlistItem.count({ where: { userId: user.id } })).toBe(0);
    expect(api.wishlistCalls).toBe(2);
  });

  test("US-7, #25 AC1: a new shopper's Wishlist shows the empty state", async ({
    page,
    api,
  }, testInfo) => {
    if (!db) throw new Error("no test database");
    await signInWithMagicLink(page, db, email, "/wishlist");
    await expect(
      page.getByRole("heading", { level: 1, name: "Wishlist" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Your wishlist is empty" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Start a new search" }),
    ).toHaveAttribute("href", "/");
    await expect(page.getByRole("article")).toHaveCount(0);
    await expectNoCriticalAxeViolations(page, testInfo, "wishlist-empty");
    expect(api.searchCalls).toBe(0);
  });
});
