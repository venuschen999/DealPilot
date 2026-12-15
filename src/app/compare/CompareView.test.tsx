// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { polyfillDialog } from "../../../tests/helpers/dialog";
import fixture from "../../../tests/fixtures/search/headphones-results.json";
import { DEFAULT_WEIGHTS, type Weights } from "@/lib/ranking/score";
import type { SearchContext } from "@/lib/search/search-context";
import { onWishlistChange } from "@/lib/wishlist/count-events";
import { CompareView } from "./CompareView";

// The guest heart opens SignInDialog, which imports the sign-in server
// actions (Auth.js, Prisma).
vi.mock("@/app/sign-in/actions", () => ({
  sendSignInLink: vi.fn(),
  googleSignIn: vi.fn(),
}));

beforeAll(polyfillDialog);

const AURA = "AuraSound Q45 Wireless ANC Headphones";
const VELLUM = "Vellum H7 Noise Cancelling Headphones";
const KESTREL = "Kestrel Studio ANC Pro";
const Q = "wireless headphones";

function stubSearch(body: unknown = fixture, status = 200) {
  const fetchMock = vi.fn<
    (url: unknown, init?: RequestInit) => Promise<Response>
  >(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// Counts only search requests: #18's debounced /api/explain call may also run.
const searchCalls = (fetchMock: ReturnType<typeof stubSearch>) =>
  fetchMock.mock.calls.filter(([url]) => url === "/api/search");

function renderCompare(
  ids: string,
  opts: {
    query?: string | null;
    budget?: number;
    weights?: Weights;
    context?: SearchContext;
  } = {},
) {
  const { query = Q, budget, weights = DEFAULT_WEIGHTS, context } = opts;
  return render(
    <CompareView
      query={query}
      rawIds={ids}
      budget={budget}
      weights={weights}
      context={context}
    />,
  );
}

const table = () =>
  screen.findByRole("table", { name: /Side-by-side comparison/ });

// Column titles, in order, from the header row. Titles are plain text in the
// header cell, so match the longest known title each header contains.
const KNOWN_TITLES = [
  ...fixture.listings.map((l) => l.title),
  "Listing x",
  "Listing y",
  "Listing z",
].sort((a, b) => b.length - a.length);

function columnTitles(t: HTMLElement) {
  return within(t)
    .getAllByRole("columnheader")
    .slice(1)
    .map(
      (th) =>
        KNOWN_TITLES.find((title) => th.textContent?.includes(title)) ?? null,
    );
}

function row(t: HTMLElement, name: string) {
  const header = within(t).getByRole("rowheader", { name });
  const tr = header.closest("tr");
  if (!tr) throw new Error(`no row ${name}`);
  return within(tr).getAllByRole("cell");
}

// Titles of the columns whose cell in this row carries the BEST tag.
function bestIn(t: HTMLElement, name: string) {
  const titles = columnTitles(t);
  return row(t, name).flatMap((cell, i) =>
    within(cell).queryByText("BEST") ? [titles[i]] : [],
  );
}

const cellText = (t: HTMLElement, name: string) =>
  row(t, name).map((c) => c.textContent);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("/compare empty state (#19 AC3 / US-5 AC2)", () => {
  it("#19 AC3: no ids shows the empty state and searches nothing", () => {
    const fetchMock = stubSearch();
    renderCompare("");
    expect(
      screen.getByRole("heading", { level: 1, name: "Compare products" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "No products selected yet" }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Pick at least 2 products from your results to see their price, quality and popularity side by side.",
      ),
    ).toBeTruthy();
    const steps = screen.getByRole("list", { name: "How to compare" });
    expect(within(steps).getAllByRole("listitem")).toHaveLength(3);
    expect(
      screen
        .getByRole("link", { name: "Choose from results" })
        .getAttribute("href"),
    ).toBe("/results?q=wireless+headphones");
    expect(
      screen
        .getByRole("link", { name: "Start a new search" })
        .getAttribute("href"),
    ).toBe("/");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("#19 AC3: a single id also shows the empty state (fewer than 2)", () => {
    const fetchMock = stubSearch();
    renderCompare("aura-q45-amazon");
    expect(
      screen.getByRole("heading", { name: "No products selected yet" }),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("#19: ids without a search query show the empty state pointing at /results", () => {
    const fetchMock = stubSearch();
    renderCompare("aura-q45-amazon,vellum-h7-target", { query: null });
    expect(
      screen.getByRole("heading", { name: "No products selected yet" }),
    ).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(
      "This compare link doesn't say which search it came from. Choose products from your results again.",
    );
    expect(
      screen
        .getByRole("link", { name: "Choose from results" })
        .getAttribute("href"),
    ).toBe("/results");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("#19 AC3 (review finding 8): the empty state still reports ignored duplicate ids", () => {
    stubSearch();
    renderCompare("aura-q45-amazon,aura-q45-amazon");
    expect(
      screen.getByRole("heading", { name: "No products selected yet" }),
    ).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(
      "1 duplicate was ignored.",
    );
  });

  it("#19: when every selected id is stale, the empty state says so", async () => {
    stubSearch();
    renderCompare("gone-1,gone-2");
    expect(
      await screen.findByRole("heading", { name: "No products selected yet" }),
    ).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(
      "2 selected listings are no longer in these results. Search again to pick new ones.",
    );
  });
});

describe("/compare platform filter (#43)", () => {
  it("#43: compares only listings from the chosen platforms, ranked among them", async () => {
    stubSearch();
    renderCompare("kestrel-studio-walmart,vellum-h7-target,aura-q45-amazon", {
      context: {
        extraQueries: [],
        attributes: null,
        platforms: ["AMAZON", "TARGET"],
      },
    });
    const t = await table();
    // Kestrel (Walmart) is not in the chosen platforms, so it drops out.
    expect(columnTitles(t)).toEqual([AURA, VELLUM]);
    expect(screen.getByRole("status").textContent).toContain(
      "1 selected listing is no longer in these results.",
    );
  });
});

describe("/compare table (#19 AC2 / US-5 AC2)", () => {
  it("US-5 AC2: re-runs the search once and shows the selected listings side by side, top pick first", async () => {
    const fetchMock = stubSearch();
    renderCompare("kestrel-studio-walmart,vellum-h7-target,aura-q45-amazon", {
      budget: 200,
    });
    const t = await table();
    expect(searchCalls(fetchMock)).toHaveLength(1);
    expect(
      screen.getByRole("heading", { level: 1, name: "Compare 3 products" }),
    ).toBeTruthy();
    // In-budget columns by rank, then over-budget ones.
    expect(columnTitles(t)).toEqual([AURA, VELLUM, KESTREL]);
    const headers = within(t).getAllByRole("columnheader").slice(1);
    expect(within(headers[0]).getByText("BEST OVERALL · #1")).toBeTruthy();
    expect(within(headers[1]).getByText("#2")).toBeTruthy();
    expect(within(headers[2]).getByText("OVER BUDGET")).toBeTruthy();
  });

  it("#19 AC2: marks the best value per comparable row", async () => {
    stubSearch();
    renderCompare("aura-q45-amazon,vellum-h7-target,kestrel-studio-walmart", {
      budget: 200,
    });
    const t = await table();
    // Scores come from rankListings with the URL weights (hand-checked in
    // docs/plans/19-compare.md): 61, 54, 49.
    expect(cellText(t, "Deal score")).toEqual(["61", "54", "49"]);
    expect(bestIn(t, "Price")).toEqual([VELLUM]);
    expect(bestIn(t, "Return window")).toEqual([KESTREL]);
    expect(bestIn(t, "Rating")).toEqual([KESTREL]);
    expect(bestIn(t, "Reviews")).toEqual([AURA]);
    // Free-text and label rows are shown but not ranked.
    expect(bestIn(t, "Shipping")).toEqual([]);
    expect(bestIn(t, "Image match")).toEqual([]);
    expect(cellText(t, "Image match")).toEqual([
      "Exact match",
      "Similar",
      "Similar",
    ]);
  });

  it("#19 AC2 ties and missing data: tied best values are all marked, missing never wins", async () => {
    const base = fixture.listings[0];
    const listing = (id: string, over: Record<string, unknown>) => ({
      ...base,
      id,
      title: `Listing ${id}`,
      url: `https://example.test/${id}`,
      ...over,
    });
    stubSearch({
      failedSources: [],
      listings: [
        listing("x", {
          price: 100,
          rating: null,
          reviewCount: null,
          returnDays: 30,
        }),
        listing("y", {
          price: 100,
          rating: 4.5,
          reviewCount: 2000,
          returnDays: 30,
        }),
        listing("z", {
          price: 120,
          rating: 4.5,
          reviewCount: 5000,
          returnDays: 14,
        }),
      ],
    });
    renderCompare("x,y,z");
    const t = await table();
    const byTitle = (names: (string | null)[]) => [...names].sort();
    expect(byTitle(bestIn(t, "Price"))).toEqual(["Listing x", "Listing y"]);
    expect(byTitle(bestIn(t, "Return window"))).toEqual([
      "Listing x",
      "Listing y",
    ]);
    // Present ratings all tie and x has none: nothing stands out.
    expect(bestIn(t, "Rating")).toEqual([]);
    expect(bestIn(t, "Reviews")).toEqual(["Listing z"]);
    const titles = columnTitles(t);
    const x = titles.indexOf("Listing x");
    expect(cellText(t, "Rating")[x]).toBe("No rating");
    expect(cellText(t, "Reviews")[x]).toBe("Not listed");
  });

  it("#19: the weights from the URL drive scores and order, and are stated", async () => {
    stubSearch();
    renderCompare("aura-q45-amazon,vellum-h7-target", {
      weights: { price: 70, quality: 20, popularity: 10 },
    });
    const t = await table();
    expect(columnTitles(t)).toEqual([VELLUM, AURA]);
    expect(cellText(t, "Deal score")).toEqual(["53", "42"]);
    expect(
      screen.getByText(
        "Scored with your weights: Price 70% · Quality 20% · Popularity 10%",
      ),
    ).toBeTruthy();
  });

  it("#16: re-runs the same multi-query search and links back with it", async () => {
    const fetchMock = stubSearch();
    const context = {
      extraQueries: ["sony headphones"],
      attributes: { color: "White", features: [] },
      platforms: null,
    };
    renderCompare("aura-q45-amazon,vellum-h7-target", { context });
    await table();
    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(JSON.parse(String(init.body)).queries).toEqual([
      Q,
      "sony headphones",
    ]);
    const back = screen
      .getByRole("link", { name: "Back to results" })
      .getAttribute("href");
    const params = new URL(back ?? "", "http://localhost").searchParams;
    expect(params.getAll("qs")).toEqual(["sony headphones"]);
    expect(JSON.parse(params.get("a") ?? "")).toEqual(context.attributes);
  });

  it("#19: states weights and budget, links back to results with the selection, and links each listing", async () => {
    stubSearch();
    renderCompare("aura-q45-amazon,vellum-h7-target", { budget: 200 });
    await table();
    expect(
      screen.getByText(
        "Scored with your weights: Price 30% · Quality 45% · Popularity 25% · Budget $200.00",
      ),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Back to results" })
        .getAttribute("href"),
    ).toBe(
      "/results?q=wireless+headphones&budget=200&w=30-45-25&ids=aura-q45-amazon,vellum-h7-target",
    );
    const view = screen.getByRole("link", { name: /^View on Amazon/ });
    expect(view.getAttribute("href")).toBe(fixture.listings[0].url);
    expect(view.getAttribute("target")).toBe("_blank");
    expect(screen.queryByText(/Sample listings/)).toBeNull();
  });

  it("#19: stale, duplicate, invalid and extra ids are reported and the rest compared", async () => {
    stubSearch();
    renderCompare(
      `aura-q45-amazon,gone,aura-q45-amazon,vellum-h7-target,${"x".repeat(600)},kestrel-studio-walmart,brio-lite-amazon,nova-anc-other`,
    );
    const t = await table();
    // Review finding 4: the stale id does not take one of the 4 columns.
    expect(columnTitles(t)).toHaveLength(4);
    const notes = within(screen.getByRole("status"))
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(notes).toEqual([
      "1 selected listing is no longer in these results.",
      "1 duplicate was ignored.",
      "1 invalid id was ignored.",
      "Only 4 products can be compared; 1 more was ignored.",
    ]);
  });

  it("#19: a failed search shows the error panel with Try again", async () => {
    stubSearch({ error: "boom" }, 500);
    renderCompare("aura-q45-amazon,vellum-h7-target");
    expect(
      await screen.findByRole("heading", {
        name: "Search is unavailable right now",
      }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});

describe("/compare and search history (#21)", () => {
  it("#21 AC2: re-running the search on load never asks to record history", async () => {
    const fetchMock = stubSearch();
    renderCompare("aura-q45-amazon,vellum-h7-target");
    await table();
    expect(searchCalls(fetchMock)).toHaveLength(1);
    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({
      queries: ["wireless headphones"],
    });
  });
});

describe("/compare recommendation summary (#18 / US-6 AC2)", () => {
  // Hand-worked from the PRD formula for this fixture (price range $59–$229,
  // budget $200, weights 30/45/25): Aura 61 is the top pick, Vellum (Target)
  // is cheapest, and over-budget Kestrel has the highest rating.
  const IDS = "kestrel-studio-walmart,vellum-h7-target,aura-q45-amazon";
  const BULLETS = [
    "Best overall: AuraSound Q45 Wireless ANC Headphones (Amazon). Highest deal score, 61, under your weights.",
    "Best price: Vellum H7 Noise Cancelling Headphones (Target). Lowest price at $139.50.",
    "Best quality: Kestrel Studio ANC Pro (Walmart). Highest rating at 4.8 from 3,400 reviews.",
  ];
  const MODEL_PRICE = "The cheapest of the three, at $139.50.";
  const bullet = (reason: string, listingId: string, name: string) => ({
    listingId,
    name,
    reason,
    source: "model",
  });

  const items = () =>
    within(screen.getByRole("list", { name: "Recommendation summary" }))
      .getAllByRole("listitem")
      .map((li) => li.textContent);

  it("US-6 AC2: shows Best overall, Best price and Best quality at once, from templates", async () => {
    stubSearch();
    renderCompare(IDS, { budget: 200 });
    await table();
    expect(items()).toEqual(BULLETS);
    const labels = within(
      screen.getByRole("list", { name: "Recommendation summary" }),
    )
      .getAllByText(/^Best (overall|price|quality):/)
      .map((el) => el.tagName);
    expect(labels).toEqual(["STRONG", "STRONG", "STRONG"]);
  });

  it("US-6 AC2: the model's reason replaces a template once settled, asking for the summary only", async () => {
    const fetchMock = vi.fn<
      (url: unknown, init?: RequestInit) => Promise<Response>
    >(async (url) => {
      const body =
        url === "/api/explain"
          ? {
              cards: [],
              summary: {
                bestOverall: {
                  ...bullet(
                    "Highest deal score, 61, under your weights.",
                    "aura-q45-amazon",
                    "AuraSound Q45 Wireless ANC Headphones (Amazon)",
                  ),
                  source: "template",
                },
                bestPrice: bullet(
                  MODEL_PRICE,
                  "vellum-h7-target",
                  "Vellum H7 Noise Cancelling Headphones (Target)",
                ),
                bestQuality: {
                  ...bullet(
                    "Highest rating at 4.8 from 3,400 reviews.",
                    "kestrel-studio-walmart",
                    "Kestrel Studio ANC Pro (Walmart)",
                  ),
                  source: "template",
                },
              },
              source: "model",
            }
          : fixture;
      return new Response(JSON.stringify(body), {
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    renderCompare(IDS, { budget: 200 });
    await table();
    // The 1 s settle delay is waited out for real (see ResultsView.test.tsx).
    await screen.findByText(MODEL_PRICE, {}, { timeout: 3000 });
    expect(items()[1]).toBe(
      `Best price: Vellum H7 Noise Cancelling Headphones (Target). ${MODEL_PRICE}`,
    );
    expect(items()[0]).toBe(BULLETS[0]);

    const call = fetchMock.mock.calls.find(([url]) => url === "/api/explain");
    const body = JSON.parse(String(call?.[1]?.body));
    expect(body).toMatchObject({
      weights: DEFAULT_WEIGHTS,
      budget: 200,
      explainIds: [],
      compareIds: [
        "kestrel-studio-walmart",
        "vellum-h7-target",
        "aura-q45-amazon",
      ],
    });
    expect(body.listings).toHaveLength(fixture.listings.length);
  });
});

describe("/compare Saved heart per column (#47, US-5 / US-7)", () => {
  const AURA_URL = "https://www.amazon.com/dp/fixture-aura-q45";
  const IDS = "aura-q45-amazon,vellum-h7-target";
  type Reply = { body: unknown; status: number };

  // /api/search gets the fixture; other routes their reply; /api/explain 503.
  function stubRoutes(others: Record<string, Reply> = {}) {
    const fetchMock = vi.fn<
      (url: unknown, init?: RequestInit) => Promise<Response>
    >(async (url) => {
      const key = String(url);
      const reply =
        key === "/api/search"
          ? { body: fixture, status: 200 }
          : (others[key] ?? { body: { error: "off" }, status: 503 });
      return new Response(
        reply.body === null ? null : JSON.stringify(reply.body),
        {
          status: reply.status,
          headers: { "content-type": "application/json" },
        },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }
  const callsTo = (m: ReturnType<typeof stubRoutes>, url: string) =>
    m.mock.calls.filter(([u]) => u === url);

  function renderWishlist(
    props: Partial<Parameters<typeof CompareView>[0]> = {},
  ) {
    return render(
      <CompareView
        query={Q}
        rawIds={IDS}
        weights={DEFAULT_WEIGHTS}
        budget={200}
        {...props}
      />,
    );
  }

  const heart = (title: string) =>
    screen.getByRole("button", { name: `Save ${title} to wishlist` });

  let stops: (() => void)[] = [];
  const listen = (deltas: number[]) => {
    stops.push(onWishlistChange((d) => deltas.push(d)));
  };
  beforeEach(() => window.history.replaceState(null, "", "/compare"));
  afterEach(() => {
    stops.forEach((stop) => stop());
    stops = [];
  });

  it("US-7 AC1: each column shows whether it is saved", async () => {
    stubRoutes();
    renderWishlist({ signedIn: true, savedItems: { [AURA_URL]: "w1" } });
    await table();
    expect(heart(AURA).getAttribute("aria-pressed")).toBe("true");
    expect(heart(VELLUM).getAttribute("aria-pressed")).toBe("false");
  });

  it("US-7 AC1: a signed-in heart saves and updates the header count", async () => {
    const user = userEvent.setup();
    const fetchMock = stubRoutes({
      "/api/wishlist": { body: { id: "w2" }, status: 201 },
    });
    const deltas: number[] = [];
    listen(deltas);
    renderWishlist({ signedIn: true });
    await table();
    await user.click(heart(VELLUM));
    expect(heart(VELLUM).getAttribute("aria-pressed")).toBe("true");
    const [[, init]] = callsTo(fetchMock, "/api/wishlist");
    expect(JSON.parse(String(init?.body)).listing.id).toBe("vellum-h7-target");
    expect(deltas).toEqual([1]);
  });

  it("US-7 AC1: tapping a saved heart removes it", async () => {
    const user = userEvent.setup();
    const fetchMock = stubRoutes({
      "/api/wishlist/w1": { body: null, status: 204 },
    });
    const deltas: number[] = [];
    listen(deltas);
    renderWishlist({ signedIn: true, savedItems: { [AURA_URL]: "w1" } });
    await table();
    await user.click(heart(AURA));
    expect(heart(AURA).getAttribute("aria-pressed")).toBe("false");
    expect(callsTo(fetchMock, "/api/wishlist/w1")[0]?.[1]?.method).toBe(
      "DELETE",
    );
    expect(deltas).toEqual([-1]);
  });

  it("US-8 AC2: a guest heart opens the sign-in dialog with the save in the return URL", async () => {
    window.history.replaceState(null, "", `/compare?q=headphones&ids=${IDS}`);
    const user = userEvent.setup();
    const fetchMock = stubRoutes();
    renderWishlist();
    await table();
    await user.click(heart(AURA));
    const dialog = screen.getByRole("dialog", {
      name: `Sign in to save ${AURA} to your wishlist`,
    });
    expect(
      dialog.querySelector<HTMLInputElement>('input[name="callbackUrl"]')
        ?.value,
    ).toBe(
      "/compare?q=headphones&ids=aura-q45-amazon%2Cvellum-h7-target&budget=200&save=aura-q45-amazon",
    );
    expect(callsTo(fetchMock, "/api/wishlist")).toHaveLength(0);
  });

  it("US-7 AC1: back from sign-in, save= saves once and confirms on Compare", async () => {
    window.history.replaceState(
      null,
      "",
      `/compare?q=headphones&ids=${IDS}&save=aura-q45-amazon`,
    );
    const fetchMock = stubRoutes({
      "/api/wishlist": { body: { id: "w1" }, status: 201 },
    });
    renderWishlist({
      signedIn: true,
      userEmail: "you@example.com",
      pendingSave: "aura-q45-amazon",
    });
    expect(
      await screen.findByText(
        `Signed in as you@example.com. ${AURA} was saved to your wishlist.`,
      ),
    ).toBeTruthy();
    expect(callsTo(fetchMock, "/api/wishlist")).toHaveLength(1);
    expect(heart(AURA).getAttribute("aria-pressed")).toBe("true");
    expect(window.location.search).not.toContain("save=");
  });

  it("US-7 AC1: a save= that is not a column says it wasn't saved", async () => {
    const fetchMock = stubRoutes();
    renderWishlist({ signedIn: true, pendingSave: "kestrel-studio-walmart" });
    expect(
      await screen.findByText(
        "That product isn't in these results any more, so it wasn't saved.",
      ),
    ).toBeTruthy();
    expect(callsTo(fetchMock, "/api/wishlist")).toHaveLength(0);
  });
  it("US-7 AC1: each column labels its heart Save or Saved (DESIGN §4.3)", async () => {
    stubRoutes();
    renderWishlist({ signedIn: true, savedItems: { [AURA_URL]: "w1" } });
    await table();
    expect(heart(AURA).textContent).toBe("Saved");
    expect(heart(VELLUM).textContent).toBe("Save");
  });

  it("US-7 AC1: a pending save still confirms when Compare falls back to its empty state", async () => {
    window.history.replaceState(
      null,
      "",
      "/compare?q=headphones&ids=aura-q45-amazon,gone-id&save=aura-q45-amazon",
    );
    const fetchMock = stubRoutes({
      "/api/wishlist": { body: { id: "w1" }, status: 201 },
    });
    renderWishlist({
      rawIds: "aura-q45-amazon,gone-id",
      signedIn: true,
      userEmail: "you@example.com",
      pendingSave: "aura-q45-amazon",
    });
    expect(
      await screen.findByText(
        `Signed in as you@example.com. ${AURA} was saved to your wishlist.`,
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "No products selected yet" }),
    ).toBeTruthy();
    expect(callsTo(fetchMock, "/api/wishlist")).toHaveLength(1);
  });
});
