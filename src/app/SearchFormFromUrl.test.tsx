// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ params: new URLSearchParams() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => nav.params,
}));

import { SearchFormFromUrl } from "./SearchFormFromUrl";

afterEach(cleanup);

const value = (name: string) =>
  (screen.getByRole("textbox", { name, exact: true }) as HTMLInputElement)
    .value;
const checked = () =>
  within(screen.getByRole("group", { name: "Platforms" }))
    .getAllByRole("checkbox")
    .filter((b) => (b as HTMLInputElement).checked)
    .map((b) => (b as HTMLInputElement).labels?.[0]?.textContent);

describe("SearchFormFromUrl (#50)", () => {
  it("US-1 / #43: seeds the form from the address bar", () => {
    nav.params = new URLSearchParams(
      "q=wireless+headphones&budget=200&platforms=AMAZON&qs=a&qs=b",
    );
    render(<SearchFormFromUrl />);
    expect(value("Product")).toBe("wireless headphones");
    expect(value("Max budget")).toBe("200");
    expect(checked()).toEqual(["Amazon"]);
  });

  it("#50 review: a different URL (logo → /) starts a fresh form", () => {
    nav.params = new URLSearchParams("q=tv&platforms=AMAZON");
    const { rerender } = render(<SearchFormFromUrl />);
    expect(value("Product")).toBe("tv");
    nav.params = new URLSearchParams();
    rerender(<SearchFormFromUrl />);
    expect(value("Product")).toBe("");
    expect(checked()).toHaveLength(5);
  });
});
