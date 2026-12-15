// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FlagReview } from "@/lib/db/flag-review";
import { makeListing } from "@/lib/search/listing-fixture";
import { FlagReviewView } from "./FlagReviewView";

vi.mock(
  "next/navigation",
  () => import("../../../../../tests/helpers/next-navigation"),
);
afterEach(cleanup);

const review: FlagReview = {
  id: "f1",
  status: "OPEN",
  resolution: null,
  adminNote: null,
  resolvedAt: null,
  query: "black ANC headphones",
  listing: makeListing({
    title: "AuraSound Q45 Wireless ANC (Renewed)",
    platform: "EBAY",
    price: 128,
    matchType: "EXACT",
    url: "https://example.com/q45",
  }),
  attributes: { color: "Black" },
  reports: [
    {
      id: "r1",
      reason: "WRONG_COLOR_OR_SIZE",
      note: "This is the silver version.",
      email: "j•••@gmail.com",
      createdAt: new Date("2026-12-10T12:00:00Z"),
    },
    {
      id: "r2",
      reason: "WRONG_COLOR_OR_SIZE",
      note: null,
      email: "m•••@outlook.com",
      createdAt: new Date("2026-12-11T12:00:00Z"),
    },
  ],
};
const comparison = {
  rows: [
    {
      label: "Color",
      searched: "Black",
      fromListing: "Not in listing title",
      result: "MISMATCH" as const,
    },
    {
      label: "Brand",
      searched: "AuraSound",
      fromListing: "AuraSound",
      result: "MATCH" as const,
    },
  ],
  summary: "Color from the search doesn't appear in the listing.",
};

describe("FlagReviewView (#24)", () => {
  it("US-9 AC3: shows the status and a summary of the reports", () => {
    render(<FlagReviewView review={review} comparison={comparison} />);
    expect(
      screen.getByRole("heading", { level: 1, name: /Review flagged match/ }),
    ).toBeTruthy();
    expect(screen.getByText("Open")).toBeTruthy();
    expect(screen.getByText("2 reports · first reported Dec 10")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: /Back to flagged matches/ })
        .getAttribute("href"),
    ).toBe("/admin");
  });

  it("US-9 AC3: lists each shopper report with its reason, note and masked email", () => {
    render(<FlagReviewView review={review} comparison={comparison} />);
    const reports = screen.getByRole("list", { name: "Shopper reports" });
    const items = within(reports).getAllByRole("listitem");
    expect(items[0].textContent).toContain("“This is the silver version.”");
    expect(items[0].textContent).toContain("j•••@gmail.com · Dec 10");
    expect(items[1].textContent).toContain("No details added");
    expect(within(items[1]).getByText("Wrong color or size")).toBeTruthy();
  });

  it("US-9 AC3: compares the search with the returned listing attribute by attribute", () => {
    render(<FlagReviewView review={review} comparison={comparison} />);
    expect(screen.getByText("“black ANC headphones”")).toBeTruthy();
    expect(
      screen.getByText("AuraSound Q45 Wireless ANC (Renewed)"),
    ).toBeTruthy();
    expect(
      screen.getByText("eBay · $128.00 · labeled Exact match"),
    ).toBeTruthy();
    const open = screen.getByRole("link", { name: /Open listing on eBay/ });
    expect(open.getAttribute("href")).toBe("https://example.com/q45");
    expect(open.getAttribute("target")).toBe("_blank");
    const color = screen.getByRole("row", { name: /Color/ });
    expect(within(color).getByText("✕ Mismatch")).toBeTruthy();
    const brand = screen.getByRole("row", { name: /Brand/ });
    expect(within(brand).getByText("✓ Match")).toBeTruthy();
    expect(screen.getByText(comparison.summary)).toBeTruthy();
  });

  it("US-9 AC3: a listing snapshot that no longer parses is said plainly", () => {
    render(
      <FlagReviewView
        review={{ ...review, listing: null }}
        comparison={{ rows: [], summary: "x" }}
      />,
    );
    expect(screen.getByText("Listing details unavailable")).toBeTruthy();
  });
});
