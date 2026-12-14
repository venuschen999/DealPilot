import type { Page } from "@playwright/test";
import type { PrismaClient } from "@prisma/client";
import { expectNoCriticalAxeViolations } from "./support/axe";
import { expect, test } from "./support/test";
import {
  deleteTestUser,
  signInWithMagicLink,
  testDatabaseUrl,
  testDb,
  testEmail,
} from "./support/test-auth";

// No w= and no budget: the starting weights come only from the server
// (URL w= > saved > 30/45/25, #21).
const RESULTS_URL = "/results?q=wireless+headphones";
const LOWEST_PRICE = { price: 70, quality: 20, popularity: 10 };

const dbUrl = testDatabaseUrl();

// The session cookie and the sign-in link are credentials: keep the network
// log and cookies out of playwright-report/.
test.use({ trace: "off" });

test.describe("US-4 AC3 (#21): saved default weights", () => {
  // CI provides the throwaway database, so the scenario must never silently
  // skip there; locally it needs DATABASE_URL on a *_test database.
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

  const testDbOrThrow = (): PrismaClient => {
    if (!db) throw new Error("no test database");
    return db;
  };

  test.afterEach(async () => {
    // A failed guard in beforeEach leaves no client to clean up with.
    if (!db) return;
    try {
      await deleteTestUser(db, email);
    } finally {
      await db.$disconnect();
    }
  });

  test("US-4 AC3, #25: Lowest price saved as default is restored on a fresh Results URL", async ({
    page,
    api,
  }, testInfo) => {
    const db = testDbOrThrow();
    await signInWithMagicLink(page, db, email);
    await expectSignedInAsNewShopper(page, db, email);

    await page.goto(RESULTS_URL);
    await expectWeights(page, { price: 30, quality: 45, popularity: 25 });
    await page.getByRole("button", { name: "Lowest price" }).click();
    await expectWeights(page, LOWEST_PRICE);

    const saved = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/me/weights" &&
        r.request().method() === "PATCH",
    );
    await page.getByRole("button", { name: "Save as my default" }).click();
    expect((await saved).status()).toBe(200);
    await expect(page.getByText("Saved as your default.")).toBeVisible();
    await expect.poll(() => storedWeights(db, email)).toEqual(LOWEST_PRICE);

    // A fresh navigation: no client state survives, the server reads the row.
    await page.goto(RESULTS_URL);
    await expect(page).toHaveURL(/\/results\?q=wireless\+headphones$/);
    await expectWeights(page, LOWEST_PRICE);
    await expect(
      page.getByRole("button", { name: "Lowest price" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expectNoCriticalAxeViolations(page, testInfo, "results-signed-in");

    expect(api.weightSaves).toBe(1);
    expect(api.searchCalls).toBe(2);
  });
});

async function expectSignedInAsNewShopper(
  page: Page,
  db: PrismaClient,
  email: string,
) {
  // Only the cookie's flags are checked; its value is never read or printed.
  const cookie = (await page.context().cookies()).find(
    (c) => c.name === "authjs.session-token",
  );
  expect(cookie?.httpOnly, "HttpOnly session cookie").toBe(true);
  const user = await db.user.findUnique({
    where: { email },
    select: {
      role: true,
      defaultWeights: true,
      _count: { select: { sessions: true } },
    },
  });
  expect(user).toEqual({
    role: "SHOPPER",
    defaultWeights: null,
    _count: { sessions: 1 },
  });
}

async function storedWeights(db: PrismaClient, email: string) {
  const user = await db.user.findUnique({
    where: { email },
    select: { defaultWeights: true },
  });
  return user?.defaultWeights ?? null;
}

async function expectWeights(
  page: Page,
  w: { price: number; quality: number; popularity: number },
) {
  await expect(page.getByRole("slider", { name: "Price" })).toHaveValue(
    String(w.price),
  );
  await expect(page.getByRole("slider", { name: "Quality" })).toHaveValue(
    String(w.quality),
  );
  await expect(page.getByRole("slider", { name: "Popularity" })).toHaveValue(
    String(w.popularity),
  );
}
