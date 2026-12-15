// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { rangeWindow } from "@/lib/usage/range";
import { UsageSection } from "./UsageSection";

afterEach(cleanup);

const NOW = new Date("2026-12-14T15:30:00Z");
const WEEK = rangeWindow(NOW, "7d"); // Dec 8–14, previous Dec 1–7

const usage = [
  {
    date: "2026-12-14",
    source: "google-shopping",
    calls: 4,
    estCostUsd: 0.06,
    timeouts: 1,
  },
  {
    date: "2026-12-13",
    source: "google-shopping",
    calls: 1200,
    estCostUsd: 18,
    timeouts: 0,
  },
];
const stats = [
  { date: "2026-12-05", searches: 100, cacheHits: 10 },
  { date: "2026-12-13", searches: 80, cacheHits: 20 },
  { date: "2026-12-14", searches: 40, cacheHits: 20 },
];

function renderSection(
  props: Partial<Parameters<typeof UsageSection>[0]> = {},
) {
  return render(
    <UsageSection
      usage={usage}
      stats={stats}
      window={WEEK}
      budget={250}
      monthCost={44.8}
      {...props}
    />,
  );
}

const card = (name: string) => within(screen.getByRole("group", { name }));

describe("UsageSection metric cards (#23, #53)", () => {
  it("US-9: searches in the range with the change vs the previous period", () => {
    renderSection();
    const searches = card("Searches");
    expect(searches.getByText("120")).toBeTruthy();
    expect(searches.getByText("+20% vs previous 7 days")).toBeTruthy();
  });

  it("US-9: says so when the previous period had no searches", () => {
    renderSection({ stats: stats.slice(1) });
    expect(
      card("Searches").getByText("No searches in the previous 7 days"),
    ).toBeTruthy();
  });

  it("US-9 AC3: provider calls and estimated cost with the monthly budget", () => {
    renderSection();
    expect(card("Provider API calls").getByText("1,204")).toBeTruthy();
    const cost = card("Estimated cost");
    expect(cost.getByText("$18.06")).toBeTruthy();
    expect(
      cost.getByText("Budget $250.00 / month · 18% used this month"),
    ).toBeTruthy();
  });

  it("US-9: cache hit rate is the share served without a provider call", () => {
    renderSection();
    const rate = card("Cache hit rate");
    expect(rate.getByText("33%")).toBeTruthy();
    expect(rate.getByText("Served without a provider call")).toBeTruthy();
  });

  it("shows a dash for the hit rate before any search", () => {
    renderSection({ stats: [] });
    expect(card("Cache hit rate").getByText("No searches yet")).toBeTruthy();
  });
});

describe("UsageSection searches per day (#53)", () => {
  it("#53: a month labels every fifth day, ending today, so it fits the card", () => {
    const { container } = renderSection({ window: rangeWindow(NOW, "30d") });
    const [values, dates] = container.querySelectorAll(
      'section[aria-labelledby="searches-title"] ol[aria-hidden="true"]',
    );
    const labelled = (list: Element | undefined) =>
      [...(list?.querySelectorAll("li") ?? [])].filter(
        (li) => li.textContent?.trim() !== "",
      );
    expect(labelled(dates).map((li) => li.textContent)).toEqual([
      "Nov 19",
      "Nov 24",
      "Nov 29",
      "Dec 4",
      "Dec 9",
      "Dec 14",
    ]);
    expect(values?.querySelectorAll("svg")).toHaveLength(30);
  });

  it("#53 review: keyboard users can scroll the chart", () => {
    renderSection({ window: rangeWindow(NOW, "30d") });
    const box = screen.getByRole("region", { name: "Searches per day chart" });
    expect(box.getAttribute("tabindex")).toBe("0");
  });

  it("US-9: one value per day in the range, readable as a table", () => {
    renderSection();
    const table = screen.getByRole("table", { name: "Searches per day" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(7);
    expect(rows[0]?.textContent).toContain("Dec 8");
    expect(rows[0]?.textContent).toContain("0");
    expect(rows[6]?.textContent).toContain("Dec 14");
    expect(rows[6]?.textContent).toContain("40");
  });
});

describe("UsageSection usage per day (#23, #53)", () => {
  it("US-9 AC3: calls, cost and timeout rate per source per day", () => {
    renderSection();
    const table = screen.getByRole("table", { name: "Usage per day" });
    const first = within(table).getByRole("row", { name: /Dec 14/ });
    expect(within(first).getByText("Google Shopping (SerpApi)")).toBeTruthy();
    expect(within(first).getByText("4")).toBeTruthy();
    expect(within(first).getByText("$0.06")).toBeTruthy();
    // 1 timeout in 20 uncached searches that day.
    expect(within(first).getByText("5%")).toBeTruthy();
    const second = within(table).getByRole("row", { name: /Dec 13/ });
    expect(within(second).getByText("1,200")).toBeTruthy();
    expect(within(second).getByText("0%")).toBeTruthy();
  });

  it("#53 review: the column is named for what it shows, a rate", () => {
    renderSection();
    const table = screen.getByRole("table", { name: "Usage per day" });
    expect(
      within(table).getByRole("columnheader", { name: "Timeout rate" }),
    ).toBeTruthy();
  });

  it("names the range when there were no provider calls", () => {
    renderSection({ usage: [] });
    expect(
      screen.getByText("No provider calls in the last 7 days."),
    ).toBeTruthy();
  });
});
