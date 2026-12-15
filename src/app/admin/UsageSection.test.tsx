// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { UsageSection } from "./UsageSection";

afterEach(cleanup);

const usage = [
  {
    date: "2026-12-14",
    source: "google-shopping",
    calls: 4,
    estCostUsd: 0.06,
    timeouts: 0,
  },
  {
    date: "2026-12-13",
    source: "google-shopping",
    calls: 1200,
    estCostUsd: 18,
    timeouts: 0,
  },
];

describe("UsageSection (#23)", () => {
  it("US-9 AC3: shows calls and estimated cost per source per day", () => {
    render(<UsageSection usage={usage} />);
    const first = screen.getByRole("row", { name: /Dec 14/ });
    expect(within(first).getByText("Google Shopping (SerpApi)")).toBeTruthy();
    expect(within(first).getByText("4")).toBeTruthy();
    expect(within(first).getByText("$0.06")).toBeTruthy();
    const second = screen.getByRole("row", { name: /Dec 13/ });
    expect(within(second).getByText("1,200")).toBeTruthy();
    expect(within(second).getByText("$18.00")).toBeTruthy();
  });

  it("US-9 AC3: totals the last 7 days in two metric cards", () => {
    render(<UsageSection usage={usage} />);
    const calls = screen.getByRole("group", { name: "Provider API calls" });
    expect(within(calls).getByText("1,204")).toBeTruthy();
    const cost = screen.getByRole("group", { name: "Estimated cost" });
    expect(within(cost).getByText("$18.06")).toBeTruthy();
  });

  it("US-9 AC3: says so when there were no provider calls", () => {
    render(<UsageSection usage={[]} />);
    expect(
      screen.getByText("No provider calls in the last 7 days."),
    ).toBeTruthy();
    expect(screen.queryAllByRole("row")).toHaveLength(0);
  });
});
