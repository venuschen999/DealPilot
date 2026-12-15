// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

import { RangeSelect } from "./RangeSelect";

afterEach(() => {
  cleanup();
  replace.mockReset();
});

describe("RangeSelect (#53, DESIGN §4.7)", () => {
  it("US-9: offers the three ranges with the current one selected", () => {
    render(<RangeSelect value="30d" />);
    const select = screen.getByRole("combobox", { name: "Range" });
    expect((select as HTMLSelectElement).value).toBe("30d");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Last 7 days",
      "Last 30 days",
      "This month",
    ]);
  });

  it("US-9: choosing a range reloads the page for it", async () => {
    render(<RangeSelect value="7d" />);
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Range" }),
      "month",
    );
    expect(replace).toHaveBeenCalledWith("/admin?range=month", {
      scroll: false,
    });
  });

  it("#53 review: shows the chosen range while its figures load", async () => {
    // replace never re-renders with a new value here: the load is pending.
    replace.mockImplementation(() => new Promise(() => {}));
    render(<RangeSelect value="7d" />);
    const select = screen.getByRole("combobox", { name: "Range" });
    await userEvent.selectOptions(select, "30d");
    expect((select as HTMLSelectElement).value).toBe("30d");
  });
});
