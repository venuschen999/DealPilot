import { expectNoCriticalAxeViolations } from "./support/axe";
import { AURA, VELLUM, compareToggle } from "./support/results";
import {
  EXTRACTED,
  GENERATED_QUERIES,
  MODEL_FEATURES,
  SHOPPER,
  searchFromHomepage,
} from "./support/search-page";
import { expect, test } from "./support/test";

test("US-1, US-5 AC1, #25 AC1: homepage search → Results → Compare", async ({
  page,
  api,
}, testInfo) => {
  await searchFromHomepage(page, { axe: testInfo });

  // One read of the item, with exactly what the shopper typed.
  expect(api.extractCalls).toBe(1);
  expect(api.extractFields[0]).toEqual(SHOPPER);

  // Results carries the confirmed search: the first query as q, the others as
  // qs, the edited attributes as a, the typed budget as budget, the typed
  // product text as t.
  const url = new URL(page.url());
  expect(url.searchParams.get("q")).toBe(GENERATED_QUERIES[0]);
  expect(url.searchParams.getAll("qs")).toEqual(GENERATED_QUERIES.slice(1));
  expect(url.searchParams.get("budget")).toBe(SHOPPER.budget);
  // #22: the typed Product text travels as t, for wrong-match reports.
  expect(url.searchParams.get("t")).toBe(SHOPPER.product);
  expect(JSON.parse(url.searchParams.get("a") ?? "null")).toEqual({
    ...EXTRACTED,
    features: MODEL_FEATURES,
  });
  // POST /api/search got the generated queries, not the shopper's text.
  expect(api.searchQueries).toEqual([GENERATED_QUERIES]);

  await compareToggle(page, AURA).click();
  await compareToggle(page, VELLUM).click();
  const tray = page.getByRole("region", { name: "Compare tray" });
  await expect(
    tray.getByRole("heading", { name: "2 selected for comparison" }),
  ).toBeVisible();
  await tray.getByRole("link", { name: "Compare side by side" }).click();

  await expect(page).toHaveURL(
    /\/compare\?.*ids=aura-q45-amazon(%2C|,)vellum-h7-target/,
  );
  const table = page.getByRole("table", {
    name: "Side-by-side comparison of 2 products",
  });
  await expect(table).toBeVisible();
  for (const title of [AURA, VELLUM]) {
    await expect(
      table.getByRole("columnheader", { name: new RegExp(title) }),
    ).toBeVisible();
  }
  // Compare re-runs the same search (same queries) to find the ids.
  expect(api.searchQueries).toEqual([GENERATED_QUERIES, GENERATED_QUERIES]);
  // Explanations (#18) come from the real handler with no model: templates.
  await expect.poll(() => api.explainAnswers.length).toBeGreaterThan(0);
  for (const answer of api.explainAnswers) {
    expect(answer).toEqual({ status: 200, source: "fallback" });
  }
  await expectNoCriticalAxeViolations(page, testInfo, "compare-from-home");
});
