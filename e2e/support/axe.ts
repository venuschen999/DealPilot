import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type TestInfo } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

// Issue #25 AC2: 0 critical violations. The full result is attached to the
// report so serious and moderate findings stay visible without gating.
export async function expectNoCriticalAxeViolations(
  page: Page,
  testInfo: TestInfo,
  label: string,
) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  await testInfo.attach(`axe-${label}.json`, {
    body: JSON.stringify(results, null, 2),
    contentType: "application/json",
  });
  const summary = results.violations.map(
    (v) =>
      `${v.impact ?? "unknown"} ${v.id} on ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
  );
  console.log(
    `[axe] ${testInfo.project.name} ${label}: ${summary.length ? summary.join("; ") : "no violations"}`,
  );
  const critical = results.violations.filter((v) => v.impact === "critical");
  expect(
    critical.map((v) => `${v.id}: ${v.help} (${v.nodes.length} nodes)`),
    `critical axe violations on ${label}`,
  ).toEqual([]);
}
