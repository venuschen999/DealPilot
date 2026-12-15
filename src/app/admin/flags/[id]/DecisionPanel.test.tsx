// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routerRefresh } from "../../../../../tests/helpers/next-navigation";
import { DecisionPanel } from "./DecisionPanel";

vi.mock(
  "next/navigation",
  () => import("../../../../../tests/helpers/next-navigation"),
);

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  routerRefresh.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = {
  id: "f1",
  status: "OPEN" as const,
  resolution: null,
  adminNote: null,
};
const save = () => screen.getByRole("button", { name: "Save decision" });

describe("DecisionPanel (#24)", () => {
  it("US-9 AC3: offers the four decisions and needs one before saving", async () => {
    render(<DecisionPanel {...open} />);
    const group = screen.getByRole("radiogroup", {
      name: "How should this listing be handled?",
    });
    expect(group).toBeTruthy();
    for (const name of [
      /Change label to “Similar” for this search/,
      /Remove from results for this search/,
      /Block this listing from all searches/,
      /Dismiss: the match is correct/,
    ]) {
      expect(screen.getByRole("radio", { name })).toBeTruthy();
    }
    expect(save().hasAttribute("disabled")).toBe(true);
    await userEvent.click(
      screen.getByRole("radio", { name: /Remove from results/ }),
    );
    expect(save().hasAttribute("disabled")).toBe(false);
  });

  it("US-9 AC3: saves the decision and note, then says it applies immediately", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        id: "f1",
        status: "RESOLVED",
        resolution: "RELABEL_SIMILAR",
      }),
    );
    render(<DecisionPanel {...open} />);
    await userEvent.click(screen.getByRole("radio", { name: /Change label/ }));
    await userEvent.type(
      screen.getByRole("textbox", { name: /Admin note/ }),
      "Color missed",
    );
    await userEvent.click(save());
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/flags/f1", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "RELABEL_SIMILAR",
        adminNote: "Color missed",
      }),
    });
    const banner = await screen.findByRole("status");
    expect(banner.textContent).toContain(
      "Decision saved: Change label to “Similar” for this search.",
    );
    expect(banner.textContent).toContain(
      "It applies immediately, including cached results.",
    );
    expect(routerRefresh).toHaveBeenCalled();
  });

  it("US-9 AC3: a failed save keeps the form and says so", async () => {
    fetchMock.mockResolvedValue(Response.json({ error: "x" }, { status: 500 }));
    render(<DecisionPanel {...open} />);
    await userEvent.click(screen.getByRole("radio", { name: /Dismiss/ }));
    await userEvent.click(save());
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Couldn't save the decision. Try again.",
    );
    expect(save()).toBeTruthy();
  });

  it("US-9 AC3: a flag resolved elsewhere asks for a reload", async () => {
    fetchMock.mockResolvedValue(Response.json({ error: "x" }, { status: 409 }));
    render(<DecisionPanel {...open} />);
    await userEvent.click(screen.getByRole("radio", { name: /Dismiss/ }));
    await userEvent.click(save());
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Someone already decided this flag. Reload to see the decision.",
    );
  });

  it("US-9 AC3: a resolved flag shows its decision and can be reopened", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ id: "f1", status: "OPEN", resolution: null }),
    );
    render(
      <DecisionPanel
        id="f1"
        status="RESOLVED"
        resolution="BLOCK_EVERYWHERE"
        adminNote="Counterfeit"
      />,
    );
    const banner = screen.getByRole("status");
    expect(banner.textContent).toContain(
      "Decision saved: Block this listing from all searches.",
    );
    expect(banner.textContent).toContain("Admin note: Counterfeit");
    await userEvent.click(screen.getByRole("button", { name: "Reopen" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/flags/f1", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "REOPEN" }),
    });
    await waitFor(() => expect(save()).toBeTruthy());
    expect(routerRefresh).toHaveBeenCalled();
  });

  it("US-9 AC3: Cancel goes back to the admin page", () => {
    render(<DecisionPanel {...open} />);
    expect(
      screen.getByRole("link", { name: "Cancel" }).getAttribute("href"),
    ).toBe("/admin");
  });

  const resolved = {
    id: "f1",
    status: "RESOLVED" as const,
    resolution: "RELABEL_SIMILAR" as const,
    adminNote: null,
  };

  it("US-9 AC3: a failed reopen keeps the decision and says so", async () => {
    fetchMock.mockResolvedValue(Response.json({ error: "x" }, { status: 409 }));
    render(<DecisionPanel {...resolved} />);
    await userEvent.click(screen.getByRole("button", { name: "Reopen" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Someone already changed this flag. Reload to see it.",
    );
    expect(screen.getByRole("button", { name: "Reopen" })).toBeTruthy();
  });

  it("US-9 AC3: a network error on reopen says so instead of failing silently", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    render(<DecisionPanel {...resolved} />);
    await userEvent.click(screen.getByRole("button", { name: "Reopen" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Couldn't reopen the flag. Try again.",
    );
  });

  it("US-9 AC3: ignores a second Reopen tap while the first is saving", async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    render(<DecisionPanel {...resolved} />);
    const reopen = screen.getByRole("button", { name: "Reopen" });
    await userEvent.click(reopen);
    await userEvent.click(reopen);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(reopen.getAttribute("aria-disabled")).toBe("true");
  });

  it("US-9 AC3: moves focus to the saved decision, and back to the choices after reopening", async () => {
    fetchMock
      .mockResolvedValueOnce(
        Response.json({
          id: "f1",
          status: "RESOLVED",
          resolution: "DISMISSED",
        }),
      )
      .mockResolvedValueOnce(
        Response.json({ id: "f1", status: "OPEN", resolution: null }),
      );
    render(<DecisionPanel {...open} />);
    await userEvent.click(screen.getByRole("radio", { name: /Dismiss/ }));
    await userEvent.click(save());
    const banner = await screen.findByRole("status");
    expect(document.activeElement).toBe(banner);
    await userEvent.click(screen.getByRole("button", { name: "Reopen" }));
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("radio", { name: /Change label/ }),
      ),
    );
  });

  it("US-9 AC3: does not grab focus when the page first loads", () => {
    render(<DecisionPanel {...resolved} />);
    expect(document.activeElement).toBe(document.body);
  });
});
