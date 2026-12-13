import type { Page } from "@playwright/test";
import { expectNoCriticalAxeViolations } from "./support/axe";
import { expect, test } from "./support/test";

// Starts at /results?q=… because the Search page (#16) is still a placeholder.
const RESULTS_URL = "/results?q=wireless+headphones&budget=200";
const AURA = "AuraSound Q45 Wireless ANC Headphones";
const VELLUM = "Vellum H7 Noise Cancelling Headphones";

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The toggle's name follows its visible label: "Compare {title}" when off,
// "Comparing {title}" when pressed (WCAG 2.5.3 Label in Name).
const compareToggle = (page: Page, title: string) =>
  page.getByRole("button", {
    name: new RegExp(`^Compar(e|ing) ${escapeRegExp(title)}$`),
  });

async function selectTwoOnResults(page: Page) {
  await page.goto(RESULTS_URL);
  await expect(
    page.getByRole("list", { name: "Ranked listings" }),
  ).toBeVisible();
  const tray = page.getByRole("region", { name: "Compare tray" });
  await compareToggle(page, AURA).click();
  await expect(compareToggle(page, AURA)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    tray.getByRole("button", { name: "Select at least 2 to compare" }),
  ).toBeDisabled();
  await compareToggle(page, VELLUM).click();
  await expect(compareToggle(page, VELLUM)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    tray.getByRole("heading", { name: "2 selected for comparison" }),
  ).toBeVisible();
  return tray;
}

async function expectComparisonOf(page: Page, titles: string[]) {
  const table = page.getByRole("table", {
    name: `Side-by-side comparison of ${titles.length} products`,
  });
  await expect(table).toBeVisible();
  for (const title of titles) {
    await expect(
      table.getByRole("columnheader", { name: new RegExp(title) }),
    ).toBeVisible();
  }
  // DESIGN §4.3: the best value per row is marked.
  await expect(table.getByText("BEST", { exact: true }).first()).toBeVisible();
}

test("US-5 AC1, #25 AC1: Results → select two → Compare side by side", async ({
  page,
  api,
}, testInfo) => {
  await page.goto(RESULTS_URL);
  await expect(
    page.getByRole("list", { name: "Ranked listings" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Select at least 2", exact: true }),
  ).toBeDisabled();

  const tray = await selectTwoOnResults(page);
  await expect(page).toHaveURL(/ids=aura-q45-amazon(%2C|,)vellum-h7-target/);
  await expectNoCriticalAxeViolations(page, testInfo, "results-two-selected");

  const searchesBefore = api.searchCalls;
  await tray.getByRole("link", { name: "Compare side by side" }).click();
  await expect(page).toHaveURL(
    /\/compare\?.*ids=aura-q45-amazon(%2C|,)vellum-h7-target/,
  );
  await expectComparisonOf(page, [AURA, VELLUM]);
  // /compare re-runs the (cached, per #14) search once to find the ids.
  expect(api.searchCalls - searchesBefore).toBe(1);
  await expectNoCriticalAxeViolations(page, testInfo, "compare-two");
});

test("US-5 AC2, #25 AC1: refreshing the comparison URL keeps both products", async ({
  page,
}) => {
  const tray = await selectTwoOnResults(page);
  await tray.getByRole("link", { name: "Compare side by side" }).click();
  await expectComparisonOf(page, [AURA, VELLUM]);
  const url = page.url();

  await page.reload();
  expect(page.url()).toBe(url);
  await expectComparisonOf(page, [AURA, VELLUM]);

  await page.getByRole("link", { name: "Back to results" }).click();
  await expect(
    page.getByRole("list", { name: "Ranked listings" }),
  ).toBeVisible();
  await expect(compareToggle(page, AURA)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(compareToggle(page, VELLUM)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("US-5 AC2, #25 AC1: /compare with no ids shows the empty state without searching", async ({
  page,
  api,
}, testInfo) => {
  await page.goto("/compare");
  await expect(
    page.getByRole("heading", { level: 1, name: "Compare products" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "No products selected yet" }),
  ).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  expect(api.searchCalls).toBe(0);
  await expectNoCriticalAxeViolations(page, testInfo, "compare-empty");
});

test("#25: the app has no built-in sample listings when search fails", async ({
  page,
}) => {
  // Answer the search with an error instead of passing it through, so this
  // test can never reach the real route (and a live provider) once #14 lands.
  await page.route("**/api/search", (route) =>
    route.fulfill({ status: 503, body: "" }),
  );
  await page.goto(RESULTS_URL);
  await expect(page.getByText("Search is unavailable right now")).toBeVisible();
  await expect(page.getByText(AURA)).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Ranked listings" })).toHaveCount(
    0,
  );
});
