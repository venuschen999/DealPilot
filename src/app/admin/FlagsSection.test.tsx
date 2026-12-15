// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { FlagGroup } from "@/lib/db/flag-review";
import { makeListing } from "@/lib/search/listing-fixture";
import { FlagsSection } from "./FlagsSection";

afterEach(cleanup);

const group = (over: Partial<FlagGroup>): FlagGroup => ({
  id: "f1",
  listingUrl: "https://example.com/q45",
  listing: makeListing({
    title: "AuraSound Q45 (Renewed)",
    platform: "EBAY",
    url: "https://example.com/q45",
  }),
  query: "black ANC headphones",
  reason: "WRONG_COLOR_OR_SIZE",
  status: "OPEN",
  reportCount: 1,
  reportedAt: new Date("2026-12-11T15:00:00Z"),
  ...over,
});

const rowFor = (title: string) =>
  screen.getByRole("row", { name: new RegExp(title.replace(/[()]/g, ".")) });

describe("FlagsSection (#24)", () => {
  it("US-9 AC3: lists each flagged match with its search, reason, date and status", () => {
    render(<FlagsSection groups={[group({ reportCount: 2 })]} />);
    const row = rowFor("AuraSound Q45 (Renewed)");
    expect(
      within(row).getByText("eBay · searched “black ANC headphones”"),
    ).toBeTruthy();
    expect(
      within(row).getByText("Wrong color or size · 2 reports"),
    ).toBeTruthy();
    expect(within(row).getByText("Dec 11")).toBeTruthy();
    expect(within(row).getByText("Open")).toBeTruthy();
    const review = within(row).getByRole("link", { name: "Review" });
    expect(review.getAttribute("href")).toBe("/admin/flags/f1");
    const view = within(row).getByRole("link", { name: /View listing/ });
    expect(view.getAttribute("href")).toBe("https://example.com/q45");
    expect(view.getAttribute("target")).toBe("_blank");
    expect(view.getAttribute("rel")).toContain("noopener");
  });

  it("US-9 AC3: a resolved flag links to its decision", () => {
    render(<FlagsSection groups={[group({ id: "f2", status: "RESOLVED" })]} />);
    const row = rowFor("AuraSound");
    expect(within(row).getByText("Resolved")).toBeTruthy();
    expect(
      within(row)
        .getByRole("link", { name: "View decision" })
        .getAttribute("href"),
    ).toBe("/admin/flags/f2");
  });

  it("US-9 AC3: counts open flags", () => {
    render(
      <FlagsSection
        groups={[
          group({ id: "a" }),
          group({ id: "b" }),
          group({ id: "c", status: "RESOLVED" }),
        ]}
      />,
    );
    expect(screen.getByText("2 open")).toBeTruthy();
  });

  it("US-9 AC3: a snapshot that no longer parses still shows a row", () => {
    render(<FlagsSection groups={[group({ listing: null })]} />);
    const row = rowFor("Listing details unavailable");
    expect(
      within(row).queryByRole("link", { name: /View listing/ }),
    ).toBeNull();
    expect(within(row).getByRole("link", { name: "Review" })).toBeTruthy();
  });

  it("US-9 AC3: says so when nothing has been flagged", () => {
    render(<FlagsSection groups={[]} />);
    expect(screen.getByText("No flagged matches yet.")).toBeTruthy();
  });
});
