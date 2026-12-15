// @vitest-environment jsdom
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SourceRow } from "@/lib/admin/sources";
import { SourcesTable } from "./SourcesTable";

const rows: SourceRow[] = [
  { platform: "AMAZON", enabled: true },
  { platform: "EBAY", enabled: true },
  { platform: "WALMART", enabled: true },
  { platform: "BEST_BUY", enabled: true },
  { platform: "TARGET", enabled: false },
];

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const row = (name: string) =>
  screen.getByRole("row", { name: new RegExp(name) });
const toggle = (name: string) =>
  screen.getByRole("switch", { name: `${name} source` });

describe("SourcesTable (#23)", () => {
  it("US-9 AC2: shows each platform with its state and a switch", () => {
    render(<SourcesTable rows={rows} />);
    expect(within(row("Amazon")).getByText("Enabled")).toBeTruthy();
    expect(within(row("Target")).getByText("Disabled")).toBeTruthy();
    expect(toggle("Amazon").getAttribute("aria-checked")).toBe("true");
    expect(toggle("Target").getAttribute("aria-checked")).toBe("false");
    expect(screen.getAllByRole("switch")).toHaveLength(5);
    expect(screen.getByRole("columnheader", { name: "On/off" })).toBeTruthy();
  });

  it("US-9 AC2: turning a platform off saves it and updates the row", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ platform: "AMAZON", enabled: false }),
    );
    render(<SourcesTable rows={rows} />);
    await userEvent.click(toggle("Amazon"));
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/sources/AMAZON", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ enabled: false }),
    });
    await waitFor(() =>
      expect(toggle("Amazon").getAttribute("aria-checked")).toBe("false"),
    );
    expect(within(row("Amazon")).getByText("Disabled")).toBeTruthy();
  });

  it("US-9 AC2: ignores taps while a change is being saved", async () => {
    let finish: (r: Response) => void = () => {};
    fetchMock.mockReturnValue(new Promise<Response>((r) => (finish = r)));
    render(<SourcesTable rows={rows} />);
    await userEvent.click(toggle("Target"));
    // aria-disabled, not disabled: a natively disabled button drops focus.
    expect(toggle("Target").getAttribute("aria-disabled")).toBe("true");
    expect(toggle("Target").hasAttribute("disabled")).toBe(false);
    expect(document.activeElement).toBe(toggle("Target"));
    await userEvent.click(toggle("Target"));
    expect(fetchMock).toHaveBeenCalledOnce();
    finish(Response.json({ platform: "TARGET", enabled: true }));
    await waitFor(() =>
      expect(toggle("Target").getAttribute("aria-checked")).toBe("true"),
    );
    expect(toggle("Target").hasAttribute("aria-disabled")).toBe(false);
  });

  it("US-9 AC2: a failed save keeps the old state and says so", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ error: "Admins only" }, { status: 403 }),
    );
    render(<SourcesTable rows={rows} />);
    await userEvent.click(toggle("eBay"));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Couldn't update eBay. Try again.",
    );
    expect(toggle("eBay").getAttribute("aria-checked")).toBe("true");
  });

  it("US-9 AC2: a network error keeps the old state and says so", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    render(<SourcesTable rows={rows} />);
    await userEvent.click(toggle("Walmart"));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Couldn't update Walmart. Try again.",
    );
    expect(toggle("Walmart").getAttribute("aria-checked")).toBe("true");
  });
});
