// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fixture from "../../../tests/fixtures/search/headphones-results.json";
import { DEFAULT_WEIGHTS } from "@/lib/ranking/score";
import type { WishlistRow } from "@/lib/wishlist/rows";
import { onWishlistChange } from "@/lib/wishlist/count-events";
import { WishlistView } from "./WishlistView";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const row = (over: Partial<WishlistRow>): WishlistRow => ({
  id: "w1",
  platform: "AMAZON",
  storeName: "Amazon.com",
  url: "https://www.amazon.com/dp/fixture-aura-q45",
  title: "AuraSound Q45 Wireless ANC Headphones",
  imageUrl: null,
  matchType: "EXACT",
  priceAtSave: 189.99,
  priceNow: 179.99,
  dealScoreAtSave: 61,
  savedAt: new Date("2026-11-21T15:00:00Z"),
  ...over,
});
const aura = row({});
const vellum = row({
  id: "w2",
  platform: "TARGET",
  storeName: "Target",
  url: "https://www.target.com/p/fixture-vellum-h7",
  title: "Vellum H7 Noise Cancelling Headphones",
  matchType: "SIMILAR",
  priceAtSave: 139.5,
  priceNow: null,
  dealScoreAtSave: 55,
  savedAt: new Date("2026-11-21T16:00:00Z"),
});
const kestrel = row({
  id: "w3",
  platform: "WALMART",
  storeName: "Walmart",
  url: "https://www.walmart.com/ip/fixture-kestrel-studio",
  title: "Kestrel Studio ANC Pro",
  matchType: "SIMILAR",
  priceAtSave: 219,
  priceNow: 229,
  dealScoreAtSave: 50,
  savedAt: new Date("2026-11-22T10:00:00Z"),
});

type Reply = { body: unknown; status?: number };
function stubFetch(routes: Record<string, Reply>) {
  const fetchMock = vi.fn<
    (url: unknown, init?: RequestInit) => Promise<Response>
  >(async (url) => {
    const reply = typeof url === "string" ? routes[url] : undefined;
    if (!reply) throw new Error(`unexpected fetch ${String(url)}`);
    return new Response(
      reply.body === null ? null : JSON.stringify(reply.body),
      {
        status: reply.status ?? 200,
        headers: { "content-type": "application/json" },
      },
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderView(
  items: WishlistRow[],
  opts: { sort?: "recent" | "price" | "score"; lastQuery?: string | null } = {},
) {
  return render(
    <WishlistView
      items={items}
      initialSort={opts.sort ?? "recent"}
      lastQuery={opts.lastQuery ?? null}
      weights={DEFAULT_WEIGHTS}
    />,
  );
}

const rowTitles = () =>
  within(screen.getByRole("list", { name: "Saved products" }))
    .getAllByRole("heading", { level: 2 })
    .map((h) => h.textContent);
const rowFor = (title: string) => screen.getByRole("article", { name: title });

beforeEach(() => {
  refresh.mockReset();
  window.history.replaceState(null, "", "/wishlist");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("WishlistView — rows (US-7 AC2)", () => {
  it("US-7 AC2: each row shows current price, price when saved, the change and Open listing in a new tab", () => {
    renderView([aura]);
    const r = within(rowFor(aura.title));
    expect(r.getByText("Amazon")).toBeTruthy();
    expect(r.getByText("Exact match")).toBeTruthy();
    expect(r.getByText("Saved Nov 21 · Deal score 61")).toBeTruthy();
    expect(r.getByText("$179.99")).toBeTruthy();
    expect(r.getByText("$189.99 when saved")).toBeTruthy();
    expect(r.getByText("↓ $10.00 since saved")).toBeTruthy();
    const open = r.getByRole("link", { name: /Open listing/ });
    expect(open.getAttribute("href")).toBe(aura.url);
    expect(open.getAttribute("target")).toBe("_blank");
    expect(open.getAttribute("rel")).toContain("noopener");
  });

  it("US-7 AC2: an item no later search has seen shows No change", () => {
    renderView([vellum]);
    const r = within(rowFor(vellum.title));
    expect(r.getByText("$139.50")).toBeTruthy();
    expect(r.getByText("$139.50 when saved")).toBeTruthy();
    expect(r.getByText("No change")).toBeTruthy();
  });

  it("DESIGN §4.5: says how many are saved and how prices update", () => {
    renderView([aura, vellum, kestrel]);
    expect(
      screen.getByText("3 saved products · prices update when you search"),
    ).toBeTruthy();
  });
});

describe("WishlistView — sort (DESIGN §4.5)", () => {
  it("DESIGN §4.5: Sort by reorders the rows and writes ?sort= to the URL", async () => {
    const user = userEvent.setup();
    renderView([aura, vellum, kestrel]);
    expect(rowTitles()).toEqual([kestrel.title, vellum.title, aura.title]);

    const select = screen.getByLabelText("Sort by");
    await user.selectOptions(select, "Price: low to high");
    expect(rowTitles()).toEqual([vellum.title, aura.title, kestrel.title]);
    expect(window.location.search).toBe("?sort=price");

    await user.selectOptions(select, "Deal score");
    expect(rowTitles()).toEqual([aura.title, vellum.title, kestrel.title]);
    await user.selectOptions(select, "Recently saved");
    expect(window.location.search).toBe("");
  });

  it("#20: starts in the sort the URL asked for", () => {
    renderView([aura, vellum, kestrel], { sort: "score" });
    expect(rowTitles()[0]).toBe(aura.title);
    expect((screen.getByLabelText("Sort by") as HTMLSelectElement).value).toBe(
      "score",
    );
  });
});

describe("WishlistView — remove", () => {
  it("US-7: Remove deletes the item, drops the row and lowers the header count", async () => {
    const user = userEvent.setup();
    const changes: number[] = [];
    const stop = onWishlistChange((d) => changes.push(d));
    const fetchMock = stubFetch({
      "/api/wishlist/w1": { body: null, status: 204 },
    });
    renderView([aura, vellum]);
    await user.click(
      within(rowFor(aura.title)).getByRole("button", {
        name: `Remove ${aura.title}`,
      }),
    );
    stop();
    expect(fetchMock.mock.calls[0][1]?.method).toBe("DELETE");
    expect(screen.queryByRole("article", { name: aura.title })).toBeNull();
    expect(screen.getByText(/^1 saved product ·/)).toBeTruthy();
    expect(changes).toEqual([-1]);
  });

  it("#20: a failed remove keeps the row and says so", async () => {
    const user = userEvent.setup();
    stubFetch({ "/api/wishlist/w1": { body: { error: "x" }, status: 500 } });
    renderView([aura]);
    await user.click(
      within(rowFor(aura.title)).getByRole("button", {
        name: `Remove ${aura.title}`,
      }),
    );
    expect(
      (await within(rowFor(aura.title)).findByRole("alert")).textContent,
    ).toContain("Couldn't remove it");
  });
});

describe("WishlistView — empty state (US-7 AC4, DESIGN §4.6)", () => {
  it("DESIGN §4.6: shows the empty card with Browse results and Start a new search", () => {
    stubFetch({ "/api/search": { body: fixture } });
    renderView([], { lastQuery: "wireless headphones" });
    expect(screen.getByText("0 saved products")).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Your wishlist is empty" }),
    ).toBeTruthy();
    expect(screen.getByText(/on any product to save it/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Browse results" }).getAttribute("href"),
    ).toBe("/results?q=wireless+headphones");
    expect(
      screen
        .getByRole("link", { name: "Start a new search" })
        .getAttribute("href"),
    ).toBe("/");
  });

  it("DESIGN §4.6: with no search history there are no top picks and Browse results opens Results", () => {
    renderView([], { lastQuery: null });
    expect(
      screen.getByRole("link", { name: "Browse results" }).getAttribute("href"),
    ).toBe("/results");
    expect(screen.queryByText("Top picks from your last search")).toBeNull();
  });

  it("DESIGN §4.6: top picks are the last search's best 3 by your weights, without recording history", async () => {
    const fetchMock = stubFetch({ "/api/search": { body: fixture } });
    renderView([], { lastQuery: "wireless headphones" });
    const picks = await screen.findByRole("list", {
      name: "Top picks from your last search",
    });
    // Hand-worked with 30/45/25 and no budget: Aura 61, Vellum (Target) 54,
    // Brio 53 (see docs/plans/20-wishlist.md).
    expect(
      within(picks)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent),
    ).toEqual([
      "AuraSound Q45 Wireless ANC Headphones",
      "Vellum H7 Noise Cancelling Headphones",
      "Brio Lite ANC Over-Ear",
    ]);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body).toEqual({ queries: ["wireless headphones"] });
  });

  it("US-7 AC1: a top-pick heart saves it and refreshes the page into the list", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch({
      "/api/search": { body: fixture },
      "/api/wishlist": { body: { id: "w9" }, status: 201 },
    });
    renderView([], { lastQuery: "wireless headphones" });
    const save = await screen.findByRole("button", {
      name: "Save AuraSound Q45 Wireless ANC Headphones to wishlist",
    });
    await user.click(save);
    expect(save.getAttribute("aria-pressed")).toBe("true");
    const post = fetchMock.mock.calls.find(([u]) => u === "/api/wishlist");
    expect(JSON.parse(String(post?.[1]?.body)).dealScore).toBe(61);
    expect(refresh).toHaveBeenCalled();
  });
});

describe("WishlistView — top picks re-renders (#20 review)", () => {
  it("#20: a server re-render with equal weights does not search again", async () => {
    const fetchMock = stubFetch({ "/api/search": { body: fixture } });
    const view = renderView([], { lastQuery: "wireless headphones" });
    await screen.findByRole("list", {
      name: "Top picks from your last search",
    });
    view.rerender(
      <WishlistView
        items={[]}
        initialSort="recent"
        lastQuery="wireless headphones"
        weights={{ ...DEFAULT_WEIGHTS }}
      />,
    );
    await new Promise((r) => setTimeout(r, 50));
    expect(
      fetchMock.mock.calls.filter(([u]) => u === "/api/search"),
    ).toHaveLength(1);
  });
});
