// @vitest-environment jsdom
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fixture from "../../../tests/fixtures/search/headphones-results.json";
import { installHistorySync } from "../../../tests/helpers/next-navigation";
import type { SearchContext } from "@/lib/search/search-context";
import { ResultsView } from "./ResultsView";

vi.mock(
  "next/navigation",
  () => import("../../../tests/helpers/next-navigation"),
);
// The cards' report action (#22) imports the sign-in server actions (Auth.js).
vi.mock("@/app/sign-in/actions", () => ({
  emailSignIn: vi.fn(),
  sendSignInLink: vi.fn(),
  googleSignIn: vi.fn(),
}));

const AURA = "AuraSound Q45 Wireless ANC Headphones";
const VELLUM = "Vellum H7 Noise Cancelling Headphones";
const KESTREL = "Kestrel Studio ANC Pro";
const BRIO = "Brio Lite ANC Over-Ear";
const NOVA = "Nova ANC Headphones";

function stubSearch() {
  const fetchMock = vi.fn<
    (url: unknown, init?: RequestInit) => Promise<Response>
  >(
    async () =>
      new Response(JSON.stringify(fixture), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// Counts only search requests: #18's debounced /api/explain call may also run.
const searchCalls = (fetchMock: ReturnType<typeof stubSearch>) =>
  fetchMock.mock.calls.filter(([url]) => url === "/api/search");

async function renderAt(
  search: string,
  budget?: number,
  context?: SearchContext,
) {
  window.history.replaceState(null, "", `/results${search}`);
  const fetchMock = stubSearch();
  render(
    <ResultsView
      query="wireless headphones"
      initialBudget={budget}
      context={context}
    />,
  );
  await screen.findByRole("list", { name: "Ranked listings" });
  return fetchMock;
}

// The toggle's name follows its visible label (WCAG 2.5.3), so it reads
// "Compare {title}" or "Comparing {title}" depending on the state.
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const toggle = (title: string) =>
  screen.getByRole("button", {
    name: new RegExp(`^Compar(e|ing) ${escape(title)}$`),
  });
const pressed = (title: string) => toggle(title).getAttribute("aria-pressed");
const tray = () => screen.getByRole("region", { name: "Compare tray" });
const idsParam = () => new URLSearchParams(window.location.search).get("ids");

beforeEach(() => installHistorySync());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("Results compare selection (US-5 AC1 / #19 AC1)", () => {
  it("US-5 AC1: every ranked card has a + Compare toggle with aria-pressed", async () => {
    await renderAt("?q=wireless+headphones");
    for (const title of [AURA, VELLUM, KESTREL, BRIO, NOVA]) {
      expect(pressed(title)).toBe("false");
      expect(toggle(title).textContent).toContain("Compare");
    }
    expect(screen.queryByRole("region", { name: "Compare tray" })).toBeNull();
  });

  it("US-5 AC1 / #19 AC1: the toggle's accessible name contains its visible label (WCAG 2.5.3)", async () => {
    const user = userEvent.setup();
    await renderAt("?q=wireless+headphones");
    expect(toggle(AURA).getAttribute("aria-label")).toBeNull();
    expect(
      screen.getByRole("button", { name: `Compare ${AURA}`, pressed: false }),
    ).toBeTruthy();

    await user.click(toggle(AURA));
    expect(
      screen.getByRole("button", { name: `Comparing ${AURA}`, pressed: true }),
    ).toBeTruthy();
  });

  it("US-5 AC1 / #19 AC1: compare buttons are disabled with 0 and 1 selections", async () => {
    const user = userEvent.setup();
    await renderAt("?q=wireless+headphones");
    const header = screen.getByRole("button", { name: "Select at least 2" });
    expect((header as HTMLButtonElement).disabled).toBe(true);

    await user.click(toggle(AURA));
    expect(pressed(AURA)).toBe("true");
    expect(toggle(AURA).textContent).toContain("Comparing");
    expect(
      within(tray()).getByRole("heading", {
        name: "1 selected for comparison",
      }),
    ).toBeTruthy();
    const trayButton = within(tray()).getByRole("button", {
      name: "Select at least 2 to compare",
    }) as HTMLButtonElement;
    expect(trayButton.disabled).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "Select at least 2",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      screen.queryByRole("link", { name: /Compare side by side/ }),
    ).toBeNull();
  });

  it("#16: the compare link keeps the Search page's queries and attributes", async () => {
    const user = userEvent.setup();
    await renderAt("?q=wireless+headphones", undefined, {
      extraQueries: ["sony headphones"],
      attributes: { color: "White", features: [] },
      platforms: null,
    });
    await user.click(toggle(AURA));
    await user.click(toggle(VELLUM));
    const href = screen
      .getByRole("link", { name: "Compare selected (2)" })
      .getAttribute("href");
    const params = new URL(href ?? "", "http://localhost").searchParams;
    expect(params.getAll("qs")).toEqual(["sony headphones"]);
    expect(JSON.parse(params.get("a") ?? "")).toEqual({
      color: "White",
      features: [],
    });
  });

  it("US-5 AC2 / #19 AC1: at 2 selections both compare buttons link to /compare with q, ids, budget and weights", async () => {
    const user = userEvent.setup();
    await renderAt("?q=wireless+headphones&budget=200", 200);
    await user.click(toggle(AURA));
    await user.click(toggle(VELLUM));

    const expected =
      "/compare?q=wireless+headphones&ids=aura-q45-amazon,vellum-h7-target&budget=200&w=30-45-25";
    expect(
      screen
        .getByRole("link", { name: "Compare selected (2)" })
        .getAttribute("href"),
    ).toBe(expected);
    expect(
      within(tray())
        .getByRole("link", { name: "Compare side by side" })
        .getAttribute("href"),
    ).toBe(expected);
  });

  it("#19 AC1: the maximum is 4 — other toggles are disabled and explained", async () => {
    const user = userEvent.setup();
    await renderAt("?q=wireless+headphones");
    for (const title of [AURA, VELLUM, KESTREL, BRIO])
      await user.click(toggle(title));

    expect(
      within(tray()).getByRole("heading", {
        name: "4 selected for comparison",
      }),
    ).toBeTruthy();
    const fifth = toggle(NOVA) as HTMLButtonElement;
    expect(fifth.disabled).toBe(true);
    const hintId = fifth.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(hintId)?.textContent).toBe(
      "You can compare up to 4 products.",
    );
    // Selected ones stay operable so the shopper can swap one out.
    expect((toggle(AURA) as HTMLButtonElement).disabled).toBe(false);
    await user.click(toggle(AURA));
    expect((toggle(NOVA) as HTMLButtonElement).disabled).toBe(false);
  });

  it("US-5 AC1: selection and removal work from the keyboard", async () => {
    const user = userEvent.setup();
    await renderAt("?q=wireless+headphones");
    toggle(AURA).focus();
    await user.keyboard("{Enter}");
    toggle(VELLUM).focus();
    await user.keyboard(" ");
    expect(pressed(AURA)).toBe("true");
    expect(pressed(VELLUM)).toBe("true");

    const remove = within(tray()).getByRole("button", {
      name: `Remove ${AURA} from comparison`,
    });
    remove.focus();
    await user.keyboard("{Enter}");
    expect(pressed(AURA)).toBe("false");
    expect(idsParam()).toBe("vellum-h7-target");
    // Focus is not lost when the removed chip disappears.
    expect(document.activeElement).toBe(
      within(tray()).getByRole("heading", {
        name: "1 selected for comparison",
      }),
    );
  });

  it("#19: Clear empties the selection and hides the tray", async () => {
    const user = userEvent.setup();
    await renderAt("?q=wireless+headphones");
    await user.click(toggle(AURA));
    await user.click(toggle(VELLUM));
    await user.click(within(tray()).getByRole("button", { name: "Clear" }));
    expect(pressed(AURA)).toBe("false");
    expect(idsParam()).toBeNull();
    expect(screen.queryByRole("region", { name: "Compare tray" })).toBeNull();
    // Review finding 3: focus is not dropped on <body> when the tray goes.
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Best deals for you" }),
    );
  });

  it("#19 AC1 (review finding 4): unknown ids in the URL do not use up the 4 slots", async () => {
    await renderAt(
      "?q=wireless+headphones&ids=gone-1,gone-2,gone-3,gone-4,aura-q45-amazon",
    );
    expect(pressed(AURA)).toBe("true");
    expect(
      within(tray()).getByRole("heading", {
        name: "1 selected for comparison",
      }),
    ).toBeTruthy();
  });

  it("#19: the selection is written to the URL in selection order, other params kept", async () => {
    const user = userEvent.setup();
    await renderAt("?q=wireless+headphones&budget=200", 200);
    await user.click(toggle(VELLUM));
    await user.click(toggle(AURA));
    expect(window.location.pathname).toBe("/results");
    expect(window.location.search).toBe(
      "?q=wireless+headphones&budget=200&ids=vellum-h7-target,aura-q45-amazon",
    );
  });

  it("#19 refresh / back: the selection is read from the URL; unknown and extra ids are ignored", async () => {
    const fetchMock = await renderAt(
      "?q=wireless+headphones&ids=kestrel-studio-walmart,gone-id,aura-q45-amazon,kestrel-studio-walmart",
    );
    expect(pressed(KESTREL)).toBe("true");
    expect(pressed(AURA)).toBe("true");
    expect(pressed(VELLUM)).toBe("false");
    expect(
      within(tray()).getByRole("heading", {
        name: "2 selected for comparison",
      }),
    ).toBeTruthy();
    expect(searchCalls(fetchMock)).toHaveLength(1);
  });

  it("#19: a back/forward URL change updates the selection", async () => {
    await renderAt("?q=wireless+headphones&ids=aura-q45-amazon");
    expect(pressed(AURA)).toBe("true");
    act(() => {
      window.history.pushState(null, "", "/results?q=wireless+headphones");
    });
    // The URL subscription can re-render after act() returns (CI flake).
    await waitFor(() => expect(pressed(AURA)).toBe("false"));
  });

  it("#19 AC1: toggles made before the URL update re-renders are all kept (browser check finding)", async () => {
    await renderAt("?q=wireless+headphones");
    // Next applies replaceState to useSearchParams asynchronously; two clicks
    // inside one act() see the same render, like fast clicks in the browser.
    act(() => {
      toggle(AURA).click();
      toggle(VELLUM).click();
      toggle(BRIO).click();
    });
    expect(idsParam()).toBe(
      "aura-q45-amazon,vellum-h7-target,brio-lite-amazon",
    );
    expect(pressed(BRIO)).toBe("true");
  });
});
