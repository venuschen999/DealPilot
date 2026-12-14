// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { announceWishlistChange } from "@/lib/wishlist/count-events";
import { WishlistNavLink } from "./WishlistNavLink";

const { pathname } = vi.hoisted(() => ({ pathname: { current: "/" } }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

afterEach(cleanup);

const link = () => screen.getByRole("link", { name: /Wishlist/ });
const heartFill = () => link().querySelector("svg")?.getAttribute("fill");

describe("WishlistNavLink (DESIGN §2, §4.6)", () => {
  it("DESIGN §2: shows the saved count with a filled heart", () => {
    render(<WishlistNavLink count={3} />);
    expect(link().textContent).toBe("Wishlist (3)");
    expect(link().getAttribute("href")).toBe("/wishlist");
    expect(heartFill()).toBe("currentColor");
  });

  it("DESIGN §4.6: an empty wishlist shows (0) with an outline heart", () => {
    render(<WishlistNavLink count={0} />);
    expect(link().textContent).toBe("Wishlist (0)");
    expect(heartFill()).toBe("none");
  });

  it("#20: without a count (the lookup failed) it is a plain Wishlist link", () => {
    render(<WishlistNavLink count={null} />);
    expect(link().textContent).toBe("Wishlist");
  });

  it("DESIGN §2: is the active pill on /wishlist", () => {
    pathname.current = "/wishlist";
    render(<WishlistNavLink count={1} />);
    expect(link().getAttribute("aria-current")).toBe("page");
    pathname.current = "/results";
    cleanup();
    render(<WishlistNavLink count={1} />);
    expect(link().getAttribute("aria-current")).toBeNull();
  });

  it("DESIGN §2: a save or removal elsewhere on the page moves the count at once", () => {
    const view = render(<WishlistNavLink count={0} />);
    act(() => announceWishlistChange(1));
    expect(link().textContent).toBe("Wishlist (1)");
    expect(heartFill()).toBe("currentColor");
    act(() => announceWishlistChange(-1));
    expect(link().textContent).toBe("Wishlist (0)");
    act(() => announceWishlistChange(1));
    // A fresh count from the server replaces the local adjustments.
    view.rerender(<WishlistNavLink count={5} />);
    expect(link().textContent).toBe("Wishlist (5)");
  });

  it("#20: announcements never push the count below zero or into a failed lookup", () => {
    const view = render(<WishlistNavLink count={0} />);
    act(() => announceWishlistChange(-1));
    expect(link().textContent).toBe("Wishlist (0)");
    view.rerender(<WishlistNavLink count={null} />);
    act(() => announceWishlistChange(1));
    expect(link().textContent).toBe("Wishlist");
  });
});
