import type { Page, TestInfo } from "@playwright/test";
import { expectNoCriticalAxeViolations } from "./axe";
import { expect } from "./test";

// What the shopper types on the Search page (#16). The product text is not
// one of the generated queries, so a test can tell the two apart (#22).
export const SHOPPER = {
  product: "comfy headphones for long-haul flights",
  features: "Strong noise cancelling, long battery life",
  budget: "200",
  color: "Midnight blue",
} as const;

// From the recorded model reply (tests/fixtures/anthropic/extract-valid.json)
// merged with the typed fields by the app's own extraction code: the typed
// color wins over the model's, the brand the model left null is dropped, and
// the budget is the typed one.
export const GENERATED_QUERIES = [
  "over-ear wireless ANC headphones black bluetooth",
  "noise cancelling travel headphones",
];
export const MODEL_FEATURES = ["Active noise cancelling", "Long battery life"];
export const EXTRACTED = {
  category: "Over-ear headphones",
  color: SHOPPER.color,
  connectivity: "Bluetooth",
  useCase: "Travel",
} as const;

type Options = {
  // A feature the shopper adds in Edit attributes before confirming.
  extraFeature?: string;
  axe?: TestInfo; // scan the homepage before and after extraction
};

// Fill the form, read the item (first Find deals), check the attributes
// panel, then confirm (second Find deals) and land on Results.
export async function searchFromHomepage(page: Page, options: Options = {}) {
  await page.goto("/");
  // The inputs are controlled: text typed before hydration is reset, so wait
  // for the page to settle and re-fill until every value sticks.
  await page.waitForLoadState("networkidle");
  const form = page.getByRole("form", { name: "What are you shopping for?" });
  const inputs = [
    [form.getByLabel("Product", { exact: true }), SHOPPER.product],
    [form.getByLabel(/^Features you/), SHOPPER.features],
    [form.getByLabel("Max budget"), SHOPPER.budget],
    [form.getByLabel("Color", { exact: true }), SHOPPER.color],
  ] as const;
  await expect(async () => {
    for (const [input, value] of inputs) await input.fill(value);
    for (const [input, value] of inputs) await expect(input).toHaveValue(value);
  }).toPass({ timeout: 10_000 });
  if (options.axe) {
    await expectNoCriticalAxeViolations(page, options.axe, "home");
  }
  await form.getByRole("button", { name: /Find deals/ }).click();

  const panel = form.getByRole("region", {
    name: "Attributes extracted from image + description",
  });
  await expect(panel).toBeVisible();
  const chips = panel.getByRole("list", { name: "Extracted attributes" });
  for (const feature of MODEL_FEATURES) {
    await expect(chips).toContainText(`Feature: ${feature}`);
  }
  await expect(chips).toContainText(`Color: ${SHOPPER.color}`);
  await expect(chips).toContainText(`Budget: ≤ $${SHOPPER.budget}`);
  await expect(panel.locator("code")).toHaveText(GENERATED_QUERIES);
  if (options.axe) {
    await expectNoCriticalAxeViolations(page, options.axe, "home-attributes");
  }

  if (options.extraFeature) {
    await panel.getByRole("button", { name: "Edit attributes" }).click();
    const features = panel.getByLabel("Features (one per line)");
    await features.fill([...MODEL_FEATURES, options.extraFeature].join("\n"));
    await panel.getByRole("button", { name: "Done editing" }).click();
    await expect(chips).toContainText(`Feature: ${options.extraFeature}`);
  }

  await form.getByRole("button", { name: /Find deals/ }).click();
  await expect(page).toHaveURL(/\/results\?/);
  await expect(
    page.getByRole("list", { name: "Ranked listings" }),
  ).toBeVisible();
}
