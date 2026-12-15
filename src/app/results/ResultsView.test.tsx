// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import fixture from "../../../tests/fixtures/search/headphones-results.json";
import { searchResponseSchema } from "@/lib/search/response";
import { polyfillDialog } from "../../../tests/helpers/dialog";
import { routerRefresh } from "../../../tests/helpers/next-navigation";
import { onWishlistChange } from "@/lib/wishlist/count-events";
import { parseResultsParams } from "./results-params";
import { ResultsView } from "./ResultsView";

// ReportMatch (#22) imports the sign-in server actions (Auth.js, Prisma).
vi.mock("@/app/sign-in/actions", () => ({
  emailSignIn: vi.fn(),
  sendSignInLink: vi.fn(),
  googleSignIn: vi.fn(),
}));
// ResultsView reads the compare selection from the URL (#19).
vi.mock(
  "next/navigation",
  () => import("../../../tests/helpers/next-navigation"),
);

// Expected values below were worked out by hand from the PRD formula for this
// fixture (price range $59–$229); see docs/plans/17-results-page.md.
const response = searchResponseSchema.parse(fixture);

// A null body stays null: a 204 may not carry one (Fetch spec).
const jsonResponse = (body: unknown, status = 200) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

type Reply = { body: unknown; status?: number };

// /api/search replies come from the queue; /api/explain (#18) has its own
// reply (templates by default) so the debounced call never eats a search reply.
function stubSearch(...bodies: Reply[]) {
  return stubRoutes(bodies, { body: { error: "off" }, status: 503 });
}

function stubRoutes(
  searches: Reply[],
  explain: Reply,
  others: Record<string, Reply> = {},
) {
  const queue = [...searches];
  const fetchMock = vi.fn<
    (url: unknown, init?: RequestInit) => Promise<Response>
  >(async (url) => {
    if (url === "/api/explain")
      return jsonResponse(explain.body, explain.status);
    const other = typeof url === "string" ? others[url] : undefined;
    if (other) return jsonResponse(other.body, other.status);
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (!next) throw new Error("no stubbed response");
    return jsonResponse(next.body, next.status);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const callsTo = (fetchMock: ReturnType<typeof stubSearch>, path: string) =>
  fetchMock.mock.calls.filter(([url]) => url === path);

async function renderReady(budget?: number) {
  const fetchMock = stubSearch({ body: response });
  render(<ResultsView query="wireless headphones" initialBudget={budget} />);
  await screen.findByRole("list", { name: "Ranked listings" });
  return fetchMock;
}

const rankedTitles = () =>
  within(screen.getByRole("list", { name: "Ranked listings" }))
    .getAllByRole("heading", { level: 3 })
    .map((h) => h.textContent);

const BUDGET_ERROR = "Enter a dollar amount of 0 or more, like 150.";

const card = (title: string) => screen.getByRole("article", { name: title });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ResultsView — listing cards (AC1)", () => {
  it("US-2 AC1 / #17 AC1: shows every card field for a complete listing", async () => {
    await renderReady(200);
    const c = within(card("AuraSound Q45 Wireless ANC Headphones"));

    expect(c.getByText("#1")).toBeTruthy();
    expect(c.getByText("BEST OVERALL")).toBeTruthy();
    expect(c.getByText("Exact match")).toBeTruthy();
    expect(c.getByText("Amazon")).toBeTruthy();
    expect(c.getByText("$179.99")).toBeTruthy();
    expect(c.getByText("4.6")).toBeTruthy();
    expect(c.getByText("12,840 reviews")).toBeTruthy();
    expect(c.getByText("Free shipping · 30-day returns")).toBeTruthy();
    expect(c.getByText("Deal score")).toBeTruthy();
    expect(c.getByText("61")).toBeTruthy();
    expect(c.getByRole("img", { name: /AuraSound Q45/ })).toBeTruthy();

    const link = c.getByRole("link", { name: /View on Amazon/ });
    expect(link.getAttribute("href")).toBe(
      "https://www.amazon.com/dp/fixture-aura-q45",
    );
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("US-2 AC1: says what is missing and flags Limited data instead of inventing values", async () => {
    await renderReady(200);
    const c = within(card("Nova ANC Headphones"));

    expect(c.getByText("Limited data")).toBeTruthy();
    expect(c.getByText("No rating")).toBeTruthy();
    expect(c.getByText("Review count not listed")).toBeTruthy();
    expect(
      c.getByText("Shipping not listed · Returns not listed"),
    ).toBeTruthy();
    expect(c.getByText("Nova Audio Store")).toBeTruthy();
    expect(c.queryByRole("img")).toBeNull();
    expect(
      c.getByRole("link", { name: /View on Nova Audio Store/ }),
    ).toBeTruthy();
  });

  it("US-3 AC2: shows LOWEST PRICE on the cheapest in-budget listing", async () => {
    await renderReady(200);
    expect(
      within(card("Nova ANC Headphones")).getByText("LOWEST PRICE"),
    ).toBeTruthy();
  });

  // Compare controls arrived with #19 (see CompareSelection.test.tsx) and the
  // report action with #22 (see ReportMatch.test.tsx).
  it("DESIGN §3: every card has a 44 px heart button (#20 replaces the no-heart placeholder)", async () => {
    await renderReady(200);
    const hearts = screen.getAllByRole("button", { name: /to wishlist$/ });
    expect(hearts).toHaveLength(screen.getAllByRole("article").length);
    for (const h of hearts) expect(h.className).toContain("size-11");
  });
});

describe("ResultsView — weights and presets (AC2)", () => {
  it("US-3 AC1: ranks by the default 30/45/25 weights", async () => {
    await renderReady(200);
    expect(rankedTitles()).toEqual([
      "AuraSound Q45 Wireless ANC Headphones",
      "Vellum H7 Noise Cancelling Headphones",
      "Brio Lite ANC Over-Ear",
      "Vellum H7 Noise Cancelling Headphones (Open Box)",
      "Nova ANC Headphones",
      "AuraSound Q45 Wireless ANC (Renewed)",
    ]);
  });

  it("DESIGN §6: shows the four PRD presets and none is pressed at the default weights", async () => {
    await renderReady(200);
    const presets = within(screen.getByRole("group", { name: "Presets" }))
      .getAllByRole("button")
      .map((b) => [b.textContent, b.getAttribute("aria-pressed")]);
    expect(presets).toEqual([
      ["Balanced", "false"],
      ["Lowest price", "false"],
      ["Best quality", "false"],
      ["Most popular", "false"],
    ]);
  });

  it("US-4 AC1: sliders start at the 30/45/25 defaults", async () => {
    await renderReady(200);
    const value = (name: string) =>
      (screen.getByRole("slider", { name }) as HTMLInputElement).value;
    expect([value("Price"), value("Quality"), value("Popularity")]).toEqual([
      "30",
      "45",
      "25",
    ]);
  });

  it("DESIGN §6: the pressed preset follows the weights as sliders move", async () => {
    const user = userEvent.setup();
    await renderReady(200);
    const pressed = () =>
      within(screen.getByRole("group", { name: "Presets" }))
        .getAllByRole("button")
        .filter((b) => b.getAttribute("aria-pressed") === "true")
        .map((b) => b.textContent);

    await user.click(screen.getByRole("button", { name: "Lowest price" }));
    expect(pressed()).toEqual(["Lowest price"]);

    // Off-preset weights release the chip...
    fireEvent.change(screen.getByRole("slider", { name: "Price" }), {
      target: { value: "65" },
    });
    expect(pressed()).toEqual([]);

    // ...and dragging onto another preset's exact weights presses that one.
    fireEvent.change(screen.getByRole("slider", { name: "Price" }), {
      target: { value: "35" },
    });
    fireEvent.change(screen.getByRole("slider", { name: "Quality" }), {
      target: { value: "35" },
    });
    fireEvent.change(screen.getByRole("slider", { name: "Popularity" }), {
      target: { value: "30" },
    });
    expect(pressed()).toEqual(["Balanced"]);
  });

  it("US-4 AC1: moving sliders re-ranks and updates deal scores", async () => {
    await renderReady(200);
    fireEvent.change(screen.getByRole("slider", { name: "Quality" }), {
      target: { value: "0" },
    });
    fireEvent.change(screen.getByRole("slider", { name: "Popularity" }), {
      target: { value: "0" },
    });

    // Price only: cheapest first, and the cheapest scores 100.
    expect(rankedTitles()[0]).toBe("Nova ANC Headphones");
    expect(within(card("Nova ANC Headphones")).getByText("100")).toBeTruthy();
    expect(screen.getByText("100% of score")).toBeTruthy();
  });

  it("US-4 AC1: the Lowest price preset applies 70/20/10 and re-ranks", async () => {
    const user = userEvent.setup();
    await renderReady(200);
    await user.click(screen.getByRole("button", { name: "Lowest price" }));

    expect(
      (screen.getByRole("slider", { name: "Price" }) as HTMLInputElement).value,
    ).toBe("70");
    expect(
      (screen.getByRole("slider", { name: "Quality" }) as HTMLInputElement)
        .value,
    ).toBe("20");
    expect(
      (screen.getByRole("slider", { name: "Popularity" }) as HTMLInputElement)
        .value,
    ).toBe("10");
    expect(
      screen
        .getByRole("button", { name: "Lowest price" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen
        .getByRole("button", { name: "Balanced" })
        .getAttribute("aria-pressed"),
    ).toBe("false");
    expect(rankedTitles()[0]).toBe("Brio Lite ANC Over-Ear");
    expect(within(card("Brio Lite ANC Over-Ear")).getByText("75")).toBeTruthy();
  });

  it("US-3 AC1: equal deal scores break ties by lower price (Best quality, no budget)", async () => {
    const user = userEvent.setup();
    await renderReady();
    await user.click(screen.getByRole("button", { name: "Best quality" }));

    // AuraSound and Kestrel both score 63; AuraSound is cheaper.
    expect(rankedTitles().slice(0, 2)).toEqual([
      "AuraSound Q45 Wireless ANC Headphones",
      "Kestrel Studio ANC Pro",
    ]);
    expect(within(card("Kestrel Studio ANC Pro")).getByText("63")).toBeTruthy();
  });

  it("US-3 AC1: ranking is deterministic when the same weights are reapplied", async () => {
    const user = userEvent.setup();
    await renderReady(200);
    await user.click(screen.getByRole("button", { name: "Balanced" }));
    const before = rankedTitles();
    await user.click(screen.getByRole("button", { name: "Most popular" }));
    await user.click(screen.getByRole("button", { name: "Balanced" }));
    expect(rankedTitles()).toEqual(before);
  });

  it("DESIGN §6: all-zero weights score 0 and fall back to the price tie-break", async () => {
    await renderReady(200);
    for (const name of ["Price", "Quality", "Popularity"]) {
      fireEvent.change(screen.getByRole("slider", { name }), {
        target: { value: "0" },
      });
    }
    expect(rankedTitles()[0]).toBe("Nova ANC Headphones");
    expect(screen.getByText(/All weights are 0/)).toBeTruthy();
  });
});

describe("ResultsView — budget (AC3)", () => {
  it("US-4 AC2: the budget slider speaks dollars, or “No limit” when unset", async () => {
    const user = userEvent.setup();
    await renderReady();
    const range = screen.getByRole("slider", { name: "Max budget" });
    expect(range.getAttribute("aria-valuetext")).toBe("No limit");

    await user.type(screen.getByLabelText("Max budget in dollars"), "150");
    expect(range.getAttribute("aria-valuetext")).toBe("$150.00");
  });

  it("US-4 AC2: the within/over-budget count is announced politely as it changes", async () => {
    await renderReady(200);
    const count = screen.getByText("6 within budget · 1 over budget");
    expect(count.getAttribute("aria-live")).toBe("polite");
  });

  it("US-4 AC2: lists over-budget listings under “Over your budget”", async () => {
    await renderReady(200);
    expect(screen.getByText("6 within budget · 1 over budget")).toBeTruthy();
    const over = screen.getByRole("region", {
      name: "Over your $200.00 budget",
    });
    expect(within(over).getByText(/Kestrel Studio ANC Pro/)).toBeTruthy();
    expect(rankedTitles()).not.toContain("Kestrel Studio ANC Pro");
  });

  it("US-4 AC2: a listing priced exactly at the budget stays in the ranked list", async () => {
    const user = userEvent.setup();
    await renderReady(200);
    const input = screen.getByLabelText("Max budget in dollars");
    await user.clear(input);
    await user.type(input, "179.99");
    expect(rankedTitles()).toContain("AuraSound Q45 Wireless ANC Headphones");

    await user.clear(input);
    await user.type(input, "179.98");
    expect(rankedTitles()).not.toContain(
      "AuraSound Q45 Wireless ANC Headphones",
    );
    const over = screen.getByRole("region", {
      name: "Over your $179.98 budget",
    });
    expect(
      within(over).getByText(/AuraSound Q45 Wireless ANC Headphones/),
    ).toBeTruthy();
  });

  it("US-3 AC2: badges follow the budget (TOP RATED moves with Kestrel)", async () => {
    const user = userEvent.setup();
    await renderReady();
    expect(
      within(card("Kestrel Studio ANC Pro")).getByText("TOP RATED"),
    ).toBeTruthy();

    await user.type(screen.getByLabelText("Max budget in dollars"), "200");
    expect(screen.queryByText("TOP RATED")).toBeNull();
  });

  it("treats an empty or negative budget as no budget", async () => {
    const user = userEvent.setup();
    await renderReady(200);
    const input = screen.getByLabelText("Max budget in dollars");
    await user.clear(input);
    expect(rankedTitles()).toContain("Kestrel Studio ANC Pro");
    expect(screen.queryByRole("region", { name: /Over your/ })).toBeNull();

    await user.type(input, "-5");
    expect(rankedTitles()).toHaveLength(7);
    expect(screen.getByText(BUDGET_ERROR)).toBeTruthy();
  });

  it("explains the expected format when a budget uses exponent notation", async () => {
    const user = userEvent.setup();
    await renderReady();
    await user.type(screen.getByLabelText("Max budget in dollars"), "1e3");
    expect(rankedTitles()).toHaveLength(7);
    expect(screen.getByText(BUDGET_ERROR)).toBeTruthy();
  });
});

describe("ResultsView — network (AC2)", () => {
  it("US-4 AC1: sliders, presets and budget never send another search request", async () => {
    const user = userEvent.setup();
    const fetchMock = await renderReady(200);
    expect(callsTo(fetchMock, "/api/search")).toHaveLength(1);

    fireEvent.change(screen.getByRole("slider", { name: "Price" }), {
      target: { value: "80" },
    });
    await user.click(screen.getByRole("button", { name: "Most popular" }));
    await user.type(screen.getByLabelText("Max budget in dollars"), "0");

    expect(callsTo(fetchMock, "/api/search")).toHaveLength(1);
  });
});

describe("ResultsView — sources and states (AC4)", () => {
  it("#17 AC4: names a failed source and keeps the other listings (partial success)", async () => {
    stubSearch({
      body: {
        ...response,
        failedSources: [{ source: "google-shopping", reason: "timeout" }],
      },
    });
    render(<ResultsView query="wireless headphones" initialBudget={200} />);

    const notice = await screen.findByRole("status", { name: /source/i });
    expect(notice.textContent).toContain("Google Shopping");
    expect(notice.textContent).toContain("timed out");
    expect(rankedTitles()).toHaveLength(6);
  });

  it("#17 AC4: when every source failed and nothing came back, says so and names them", async () => {
    stubSearch({
      body: {
        listings: [],
        failedSources: [
          { source: "google-shopping", reason: "error" },
          { source: "ebay-api", reason: "timeout" },
        ],
      },
    });
    render(<ResultsView query="wireless headphones" />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("No source responded");
    expect(alert.textContent).toContain("Google Shopping");
    expect(alert.textContent).toContain("ebay-api");
  });

  it("shows an empty state when the search found nothing", async () => {
    stubSearch({ body: { listings: [], failedSources: [] } });
    render(<ResultsView query="unobtainium headphones" />);
    expect(
      await screen.findByText(/No listings found for “unobtainium headphones”/),
    ).toBeTruthy();
  });

  it("shows a loading state while searching", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
    render(<ResultsView query="wireless headphones" />);
    expect(screen.getByRole("status").textContent).toContain("Searching");
  });

  it("shows an error with Try again when search is unavailable, then recovers", async () => {
    const user = userEvent.setup();
    const fetchMock = stubSearch(
      { body: { error: "Not found" }, status: 404 },
      { body: response },
    );
    render(<ResultsView query="wireless headphones" />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Search is unavailable right now");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("list", { name: "Ranked listings" });
    expect(callsTo(fetchMock, "/api/search")).toHaveLength(2);
  });

  it("explains rate limiting", async () => {
    stubSearch({ body: { error: "Too many searches" }, status: 429 });
    render(<ResultsView query="wireless headphones" />);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Too many searches",
    );
  });

  it("asks for a search when there is no query, without calling the API", () => {
    const fetchMock = stubSearch({ body: response });
    render(<ResultsView query={null} />);
    expect(
      screen.getByRole("link", { name: "Start a search" }).getAttribute("href"),
    ).toBe("/");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("ResultsView — report a wrong match (#22)", () => {
  it("US-2 AC4: every ranked card offers Not what you searched for?", async () => {
    await renderReady(200);
    const cards = within(
      screen.getByRole("list", { name: "Ranked listings" }),
    ).getAllByRole("article");
    for (const c of cards) {
      expect(
        within(c).getByRole("button", { name: "Not what you searched for?" }),
      ).toBeTruthy();
    }
  });

  it("US-2 AC4: a signed-in report sends this search's query and budget with the card's listing", async () => {
    polyfillDialog();
    const fetchMock = stubSearch({ body: response });
    render(
      <ResultsView
        query="wireless headphones"
        initialBudget={200}
        signedIn
        googleEnabled={false}
      />,
    );
    await screen.findByRole("list", { name: "Ranked listings" });
    const user = userEvent.setup();
    await user.click(
      within(card("AuraSound Q45 Wireless ANC Headphones")).getByRole(
        "button",
        { name: "Not what you searched for?" },
      ),
    );
    await user.click(screen.getByRole("radio", { name: "Other" }));
    await user.click(screen.getByRole("button", { name: "Submit report" }));

    const [url, init] = callsTo(fetchMock, "/api/flags").at(-1) as [
      unknown,
      RequestInit,
    ];
    expect(url).toBe("/api/flags");
    expect(JSON.parse(String(init.body))).toMatchObject({
      listing: { id: "aura-q45-amazon" },
      query: "wireless headphones",
      attributes: { budget: 200 },
      reason: "OTHER",
    });
    // #16 contract: queries is the exact array this page sent to /api/search.
    const searchInit = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    const searchBody = JSON.parse(String(searchInit.body)) as {
      queries: string[];
    };
    expect(JSON.parse(String(init.body)).queries).toEqual(searchBody.queries);
  });

  it("#16 US-1 AC3: searches with the Search page's queries and reports them with the edited attributes", async () => {
    polyfillDialog();
    const fetchMock = stubSearch({ body: response });
    render(
      <ResultsView
        query="white ANC headphones"
        context={{
          extraQueries: ["sony headphones", "travel headphones"],
          attributes: { color: "White", features: ["ANC"] },
          platforms: null,
        }}
        initialBudget={200}
        signedIn
        googleEnabled={false}
      />,
    );
    await screen.findByRole("list", { name: "Ranked listings" });
    const searchInit = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(JSON.parse(String(searchInit.body)).queries).toEqual([
      "white ANC headphones",
      "sony headphones",
      "travel headphones",
    ]);

    const user = userEvent.setup();
    await user.click(
      within(card("AuraSound Q45 Wireless ANC Headphones")).getByRole(
        "button",
        { name: "Not what you searched for?" },
      ),
    );
    await user.click(screen.getByRole("radio", { name: "Other" }));
    await user.click(screen.getByRole("button", { name: "Submit report" }));
    const [, init] = callsTo(fetchMock, "/api/flags").at(-1) as [
      unknown,
      RequestInit,
    ];
    expect(JSON.parse(String(init.body))).toMatchObject({
      query: "white ANC headphones",
      queries: ["white ANC headphones", "sony headphones", "travel headphones"],
      attributes: { color: "White", features: ["ANC"], budget: 200 },
    });
  });

  it("#22: reports the shopper's typed text (t=) as query and the searched array as queries", async () => {
    polyfillDialog();
    const fetchMock = stubSearch({ body: response });
    render(
      <ResultsView
        query="anc over-ear headphones"
        context={{
          extraQueries: ["travel headphones"],
          attributes: { features: [] },
          platforms: null,
          typedText: "comfy headphones for long-haul flights",
        }}
        signedIn
        googleEnabled={false}
      />,
    );
    await screen.findByRole("list", { name: "Ranked listings" });
    const searchInit = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    const searched = JSON.parse(String(searchInit.body)).queries as string[];
    expect(searched).toEqual(["anc over-ear headphones", "travel headphones"]);

    const user = userEvent.setup();
    await user.click(
      within(card("AuraSound Q45 Wireless ANC Headphones")).getByRole(
        "button",
        { name: "Not what you searched for?" },
      ),
    );
    await user.click(screen.getByRole("radio", { name: "Other" }));
    await user.click(screen.getByRole("button", { name: "Submit report" }));
    const [, init] = callsTo(fetchMock, "/api/flags").at(-1) as [
      unknown,
      RequestInit,
    ];
    const body = JSON.parse(String(init.body));
    expect(body.query).toBe("comfy headphones for long-haul flights");
    expect(body.queries).toEqual(searched);
  });

  it("US-8: report=<id> reopens the report dialog for that card once signed in", async () => {
    polyfillDialog();
    stubSearch({ body: response });
    render(
      <ResultsView
        query="wireless headphones"
        signedIn
        googleEnabled={false}
        pendingReport="vellum-h7-target"
      />,
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Report a wrong match",
    });
    expect(
      within(dialog).getByText(
        "Vellum H7 Noise Cancelling Headphones · Target",
      ),
    ).toBeTruthy();
  });
});

describe("ResultsView — pending report and the budget (#22 review 1)", () => {
  it("US-8: the sign-in return URL carries the budget on screen, so the reported card is in budget again", async () => {
    polyfillDialog();
    window.history.replaceState(
      null,
      "",
      "/results?q=wireless+headphones&budget=100",
    );
    stubSearch({ body: response });
    render(<ResultsView query="wireless headphones" initialBudget={100} />);
    await screen.findByRole("list", { name: "Ranked listings" });
    fireEvent.change(
      screen.getByRole("spinbutton", { name: "Max budget in dollars" }),
      {
        target: { value: "250" },
      },
    );
    await userEvent
      .setup()
      .click(
        within(card("AuraSound Q45 Wireless ANC Headphones")).getByRole(
          "button",
          { name: "Not what you searched for?" },
        ),
      );
    const callback = screen
      .getByRole("dialog", { name: "Sign in to report this listing" })
      .querySelector<HTMLInputElement>('input[name="callbackUrl"]')?.value;
    expect(callback).toBe(
      "/results?q=wireless+headphones&budget=250&report=aura-q45-amazon",
    );
  });

  it("US-8: report= is dropped from the URL even when that listing is not among the ranked cards", async () => {
    window.history.replaceState(
      null,
      "",
      "/results?q=wireless+headphones&budget=60&report=aura-q45-amazon",
    );
    stubSearch({ body: response });
    render(
      <ResultsView
        query="wireless headphones"
        initialBudget={60}
        signedIn
        pendingReport="aura-q45-amazon"
      />,
    );
    await screen.findByRole("list", { name: "Ranked listings" });
    // The drop happens in a passive effect, which can run just after the list
    // appears (flaked on CI under load), so wait for it.
    await waitFor(() =>
      expect(window.location.search).toBe("?q=wireless+headphones&budget=60"),
    );
  });
});

describe("ResultsView — a pending report whose listing is gone (#61)", () => {
  const MISSING =
    "That product isn't in these results any more, so it wasn't reported.";

  function renderPending(
    pendingReport: string,
    signedIn = true,
    props: Partial<Parameters<typeof ResultsView>[0]> = {},
  ) {
    window.history.replaceState(
      null,
      "",
      `/results?q=wireless+headphones&budget=60&report=${pendingReport}`,
    );
    stubSearch({ body: response });
    render(
      <ResultsView
        query="wireless headphones"
        initialBudget={60}
        signedIn={signedIn}
        pendingReport={pendingReport}
        {...props}
      />,
    );
  }

  it("US-2 AC4, US-8: a listing hidden by the platform filter counts as gone", async () => {
    renderPending("kestrel-studio-walmart", true, {
      context: {
        extraQueries: [],
        attributes: null,
        platforms: ["AMAZON", "TARGET"],
      },
    });
    await screen.findByRole("list", { name: "Ranked listings" });
    expect(await screen.findByText(MISSING)).toBeTruthy();
  });

  it("US-2 AC4, US-8: a report= listing missing from non-empty results says it wasn't reported", async () => {
    renderPending("gone-id");
    await screen.findByRole("list", { name: "Ranked listings" });
    expect(await screen.findByText(MISSING)).toBeTruthy();
    await waitFor(() =>
      expect(window.location.search).toBe("?q=wireless+headphones&budget=60"),
    );
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(MISSING)).toBeNull();
  });

  it("US-2 AC4, US-8: an over-budget card still counts as present, so no notice", async () => {
    polyfillDialog();
    // Over the $60 budget. The sign-in return URL carries the budget on
    // screen, so normally the card is back in budget (#22); this only
    // happens with a stale link, and the card is still listed below.
    renderPending("aura-q45-amazon");
    await screen.findByRole("list", { name: "Ranked listings" });
    await waitFor(() =>
      expect(window.location.search).toBe("?q=wireless+headphones&budget=60"),
    );
    expect(screen.queryByText(MISSING)).toBeNull();
  });

  it("US-8: a guest with a stale report= link sees no notice", async () => {
    renderPending("gone-id", false);
    await screen.findByRole("list", { name: "Ranked listings" });
    await waitFor(() =>
      expect(window.location.search).toBe("?q=wireless+headphones&budget=60"),
    );
    expect(screen.queryByText(MISSING)).toBeNull();
  });
});

describe("ResultsView — platform filter (#43)", () => {
  const amazonAndTarget = {
    extraQueries: [],
    attributes: null,
    platforms: ["AMAZON", "TARGET"] as ["AMAZON", "TARGET"],
  };

  it("#43: ranks only the chosen platforms, with prices scored among them", async () => {
    const fetchMock = stubSearch({ body: response });
    render(
      <ResultsView query="wireless headphones" context={amazonAndTarget} />,
    );
    await screen.findByRole("list", { name: "Ranked listings" });
    // Hand-worked with 30/45/25 over Amazon + Target only (price range
    // $69.99–$179.99): Brio 55, Aura 52, Vellum 49. Unfiltered, Aura leads
    // with 61, so the price range really is recomputed.
    expect(rankedTitles()).toEqual([
      "Brio Lite ANC Over-Ear",
      "AuraSound Q45 Wireless ANC Headphones",
      "Vellum H7 Noise Cancelling Headphones",
    ]);
    expect(within(card("Brio Lite ANC Over-Ear")).getByText("55")).toBeTruthy();
    expect(
      screen.getByText("2 platforms · 3 listings found · 1 exact match"),
    ).toBeTruthy();
    // Same search request as without a filter: no new API call.
    expect(
      JSON.parse(String(callsTo(fetchMock, "/api/search")[0][1]?.body)),
    ).toEqual({ queries: ["wireless headphones"], recordHistory: true });
  });

  it("#43: says so when none of the chosen platforms had listings", async () => {
    stubSearch({
      body: {
        ...response,
        listings: response.listings.filter((l) => l.platform === "AMAZON"),
      },
    });
    render(
      <ResultsView
        query="wireless headphones"
        context={{ ...amazonAndTarget, platforms: ["EBAY", "BEST_BUY"] }}
      />,
    );
    expect(
      await screen.findByRole("heading", {
        name: "No listings from eBay or Best Buy for “wireless headphones”",
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Refine search" }).getAttribute("href"),
    ).toBe("/?q=wireless+headphones&platforms=EBAY%2CBEST_BUY");
  });

  it("#50: the summary bar's Refine search carries the whole search", async () => {
    stubSearch({ body: response });
    render(
      <ResultsView
        query="wireless headphones"
        initialBudget={200}
        context={{ ...amazonAndTarget, extraQueries: ["anc headphones"] }}
      />,
    );
    await screen.findByRole("list", { name: "Ranked listings" });
    expect(
      screen.getByRole("link", { name: "Refine search" }).getAttribute("href"),
    ).toBe(
      "/?q=wireless+headphones&budget=200&qs=anc+headphones&platforms=AMAZON%2CTARGET",
    );
  });

  it("#43 review: a failed source is still named when the chosen platforms have nothing", async () => {
    stubSearch({
      body: {
        ...response,
        listings: response.listings.filter((l) => l.platform === "AMAZON"),
        failedSources: [{ source: "google-shopping", reason: "timeout" }],
      },
    });
    render(
      <ResultsView
        query="wireless headphones"
        context={{ ...amazonAndTarget, platforms: ["EBAY"] }}
      />,
    );
    await screen.findByRole("heading", {
      name: "No listings from eBay for “wireless headphones”",
    });
    expect(
      screen.getByRole("status", { name: "Some sources didn't respond" }),
    ).toBeTruthy();
  });
});

describe("ResultsView — search history (#21)", () => {
  it("#21 AC2: the Results search asks the server to record it in history", async () => {
    const fetchMock = await renderReady();
    expect(callsTo(fetchMock, "/api/search")).toHaveLength(1);
    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({
      queries: ["wireless headphones"],
      recordHistory: true,
    });
  });
});

describe("ResultsView — Why this rank (#18)", () => {
  // Worked out from the PRD formula: AuraSound adds most through quality
  // (45·0.6) and popularity (25·1); its price score (0.29) is the trade-off.
  const AURA = "AuraSound Q45 Wireless ANC Headphones";
  const AURA_TEMPLATE =
    "Scores highest on quality (rated 4.6) and popularity (12,840 reviews) under your current weights. Trade-off: weaker on price ($179.99). Exact match for your search.";
  const MODEL =
    "A 4.6 rating and 12,840 reviews carry it under your weights, though the price is a trade-off. Exact match for your search.";
  const explained = {
    body: {
      cards: [{ id: "aura-q45-amazon", text: MODEL, source: "model" }],
      summary: null,
      source: "model",
    },
  };

  // Real timers on purpose: the settle delay (1 s) is waited out for real.
  // Fake timers passed locally but not on CI's Node 24, and a real wait also
  // proves the request is stable once the page is still.
  const SETTLED = { timeout: 3000 };

  async function renderSettling(explain: Reply = explained) {
    const fetchMock = stubRoutes([{ body: response }], explain);
    render(<ResultsView query="wireless headphones" initialBudget={200} />);
    await screen.findByRole("list", { name: "Ranked listings" });
    return fetchMock;
  }

  it("US-6 AC1: every card explains its rank at once, from the template", async () => {
    const fetchMock = await renderReady(200);
    const c = within(card(AURA));
    expect(c.getByText("Why this rank")).toBeTruthy();
    expect(c.getByText(AURA_TEMPLATE)).toBeTruthy();
    for (const article of screen.getAllByRole("article")) {
      expect(within(article).getByText("Why this rank")).toBeTruthy();
    }
    expect(callsTo(fetchMock, "/api/explain")).toHaveLength(0);
  });

  it("US-6 AC1: the model's sentence replaces the template once the weights settle", async () => {
    const fetchMock = await renderSettling();
    expect(callsTo(fetchMock, "/api/explain")).toHaveLength(0);
    expect(
      await within(card(AURA)).findByText(MODEL, {}, SETTLED),
    ).toBeTruthy();

    const [[, init]] = callsTo(fetchMock, "/api/explain");
    const body = JSON.parse(String(init?.body));
    expect(body.weights).toEqual({ price: 30, quality: 45, popularity: 25 });
    expect(body.budget).toBe(200);
    expect(body.listings).toHaveLength(response.listings.length);
    expect(body.explainIds[0]).toBe("aura-q45-amazon");
    expect(body.explainIds.length).toBeLessThanOrEqual(10);
    expect(body.compareIds).toBeUndefined();
  });

  it("US-4 AC1: a slider move shows the templates again at once and asks again after settling", async () => {
    const fetchMock = await renderSettling();
    await within(card(AURA)).findByText(MODEL, {}, SETTLED);

    fireEvent.change(screen.getByRole("slider", { name: "Price" }), {
      target: { value: "80" },
    });
    expect(within(card(AURA)).queryByText(MODEL)).toBeNull();
    expect(within(card(AURA)).getByText(AURA_TEMPLATE)).toBeTruthy();
    expect(callsTo(fetchMock, "/api/explain")).toHaveLength(1);

    await within(card(AURA)).findByText(MODEL, {}, SETTLED);
    const [, init] = callsTo(fetchMock, "/api/explain")[1];
    expect(JSON.parse(String(init?.body)).weights.price).toBe(80);
  });

  it("#18 AC3: a failed explain request keeps the templates and shows no error", async () => {
    const fetchMock = await renderSettling({
      body: { error: "Too many requests" },
      status: 429,
    });
    await vi.waitFor(
      () => expect(callsTo(fetchMock, "/api/explain")).toHaveLength(1),
      SETTLED,
    );
    expect(within(card(AURA)).getByText(AURA_TEMPLATE)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("ResultsView — wishlist hearts (#20)", () => {
  const AURA = "AuraSound Q45 Wireless ANC Headphones";
  const AURA_URL = "https://www.amazon.com/dp/fixture-aura-q45";
  const heart = (title: string) =>
    within(card(title)).getByRole("button", {
      name: `Save ${title} to wishlist`,
    });

  function renderSignedIn(
    others: Record<string, Reply>,
    props: Partial<Parameters<typeof ResultsView>[0]> = {},
  ) {
    const fetchMock = stubRoutes(
      [{ body: response }],
      { body: { error: "off" }, status: 503 },
      others,
    );
    render(
      <ResultsView
        query="wireless headphones"
        initialBudget={200}
        signedIn
        userEmail="you@example.com"
        {...props}
      />,
    );
    return fetchMock;
  }

  it("US-7 AC1: a signed-in heart saves the listing with the deal score shown", async () => {
    const user = userEvent.setup();
    const fetchMock = renderSignedIn({
      "/api/wishlist": { body: { id: "w1" }, status: 201 },
    });
    await screen.findByRole("list", { name: "Ranked listings" });
    expect(heart(AURA).getAttribute("aria-pressed")).toBe("false");

    await user.click(heart(AURA));
    expect(heart(AURA).getAttribute("aria-pressed")).toBe("true");
    const [[, init]] = callsTo(fetchMock, "/api/wishlist");
    expect(init?.method).toBe("POST");
    const body = JSON.parse(String(init?.body));
    expect(body.listing.id).toBe("aura-q45-amazon");
    expect(body.dealScore).toBe(61);
  });

  it("DESIGN §2: a save or a removal tells the header, without refreshing the route", async () => {
    routerRefresh.mockClear();
    const changes: number[] = [];
    const stop = onWishlistChange((delta) => changes.push(delta));
    const user = userEvent.setup();
    renderSignedIn({
      "/api/wishlist": { body: { id: "w1" }, status: 201 },
      "/api/wishlist/w1": { body: null, status: 204 },
    });
    await screen.findByRole("list", { name: "Ranked listings" });
    await user.click(heart(AURA));
    await waitFor(() => expect(changes).toEqual([1]));
    await user.click(heart(AURA));
    await waitFor(() => expect(changes).toEqual([1, -1]));
    stop();
    // A route refresh would re-render the page and re-run the search (#20 review).
    expect(routerRefresh).not.toHaveBeenCalled();
  });

  // The header shows the server's count plus what this page announces, and
  // that count includes exactly the listings in savedItems (#57).
  async function headerChanges(
    others: Record<string, Reply>,
    props: Partial<Parameters<typeof ResultsView>[0]>,
    taps: number,
  ) {
    const changes: number[] = [];
    const stop = onWishlistChange((delta) => changes.push(delta));
    const user = userEvent.setup();
    const fetchMock = renderSignedIn(others, props);
    await screen.findByRole("list", { name: "Ranked listings" });
    for (let i = 0; i < taps; i++) {
      const before = fetchMock.mock.calls.length;
      await user.click(heart(AURA));
      await waitFor(() =>
        expect(fetchMock.mock.calls.length).toBeGreaterThan(before),
      );
      await act(async () => {});
    }
    await waitFor(() =>
      expect(callsTo(fetchMock, "/api/wishlist").length).toBeGreaterThan(0),
    );
    await act(async () => {});
    stop();
    return changes;
  }

  it("#57: a pending save of a listing the header already counts adds nothing", async () => {
    window.history.replaceState(
      null,
      "",
      "/results?q=wireless+headphones&save=aura-q45-amazon",
    );
    const changes = await headerChanges(
      { "/api/wishlist": { body: { id: "w1" }, status: 200 } },
      { savedItems: { [AURA_URL]: "w1" }, pendingSave: "aura-q45-amazon" },
      0,
    );
    expect(changes).toEqual([]);
  });

  it("#57: a listing saved in another tab after this page loaded still adds one", async () => {
    const changes = await headerChanges(
      { "/api/wishlist": { body: { id: "w0" }, status: 200 } },
      {},
      1,
    );
    expect(changes).toEqual([1]);
  });

  it("#57: removing a counted listing and saving it again nets zero", async () => {
    const changes = await headerChanges(
      {
        "/api/wishlist/w1": { body: null, status: 204 },
        "/api/wishlist": { body: { id: "w2" }, status: 201 },
      },
      { savedItems: { [AURA_URL]: "w1" } },
      2,
    );
    expect(changes).toEqual([-1, 1]);
  });

  // The header resets to a new server count; the hearts and the counted set
  // must follow the saved map rendered with it (#68).
  function renderResync(others: Record<string, Reply>) {
    const fetchMock = stubRoutes(
      [{ body: response }],
      { body: { error: "off" }, status: 503 },
      others,
    );
    const view = (savedItems: Record<string, string>) => (
      <ResultsView
        query="wireless headphones"
        initialBudget={200}
        signedIn
        userEmail="you@example.com"
        savedItems={savedItems}
      />
    );
    const { rerender } = render(view({}));
    return {
      fetchMock,
      rerender: (s: Record<string, string>) => rerender(view(s)),
    };
  }

  it("#68: a new saved map from the server re-seeds the hearts and the header's counted set", async () => {
    const changes: number[] = [];
    const stop = onWishlistChange((delta) => changes.push(delta));
    const user = userEvent.setup();
    const { fetchMock, rerender } = renderResync({
      "/api/wishlist/w9": { body: null, status: 204 },
    });
    await screen.findByRole("list", { name: "Ranked listings" });
    expect(heart(AURA).getAttribute("aria-pressed")).toBe("false");

    rerender({ [AURA_URL]: "w9" }); // saved in another tab, then re-rendered
    expect(heart(AURA).getAttribute("aria-pressed")).toBe("true");
    await user.click(heart(AURA));
    await waitFor(() =>
      expect(callsTo(fetchMock, "/api/wishlist/w9")).toHaveLength(1),
    );
    await act(async () => {});
    stop();
    expect(changes).toEqual([-1]);
  });

  it("#68: a listing re-saved elsewhere under a new id is removed by that id", async () => {
    const user = userEvent.setup();
    const { fetchMock, rerender } = renderResync({
      "/api/wishlist/w2": { body: null, status: 204 },
    });
    await screen.findByRole("list", { name: "Ranked listings" });
    rerender({ [AURA_URL]: "w1" });
    rerender({ [AURA_URL]: "w2" }); // deleted and saved again in another tab
    await user.click(heart(AURA));
    await waitFor(() =>
      expect(heart(AURA).getAttribute("aria-pressed")).toBe("false"),
    );
    expect(callsTo(fetchMock, "/api/wishlist/w2")).toHaveLength(1);
    expect(callsTo(fetchMock, "/api/wishlist/w1")).toHaveLength(0);
  });

  it("#68: the same saved map in a new object keeps what this page did", async () => {
    const user = userEvent.setup();
    const { rerender } = renderResync({
      "/api/wishlist": { body: { id: "w1" }, status: 201 },
    });
    await screen.findByRole("list", { name: "Ranked listings" });
    await user.click(heart(AURA));
    await waitFor(() =>
      expect(heart(AURA).getAttribute("aria-pressed")).toBe("true"),
    );
    rerender({});
    expect(heart(AURA).getAttribute("aria-pressed")).toBe("true");
  });

  it("#20: a failed save does not change the header count", async () => {
    const changes: number[] = [];
    const stop = onWishlistChange((delta) => changes.push(delta));
    const user = userEvent.setup();
    renderSignedIn({
      "/api/wishlist": { body: { error: "boom" }, status: 500 },
    });
    await screen.findByRole("list", { name: "Ranked listings" });
    await user.click(heart(AURA));
    await within(card(AURA)).findByRole("alert");
    stop();
    expect(changes).toEqual([]);
  });

  it("#20: a tap while a removal is in flight is ignored", async () => {
    let finishDelete: (r: Response) => void = () => {};
    const fetchMock = stubRoutes(
      [{ body: response }],
      { body: { error: "off" }, status: 503 },
      {},
    );
    const routed = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (url, init) =>
      url === "/api/wishlist/w1"
        ? new Promise<Response>((resolve) => (finishDelete = resolve))
        : (routed as NonNullable<typeof routed>)(url, init),
    );
    const user = userEvent.setup();
    render(
      <ResultsView
        query="wireless headphones"
        initialBudget={200}
        signedIn
        userEmail="you@example.com"
        savedItems={{ [AURA_URL]: "w1" }}
      />,
    );
    await screen.findByRole("list", { name: "Ranked listings" });
    await user.click(heart(AURA)); // DELETE starts and hangs
    await user.click(heart(AURA)); // must not POST a new save
    expect(callsTo(fetchMock, "/api/wishlist")).toHaveLength(0);
    finishDelete(jsonResponse(null, 204));
    await waitFor(() =>
      expect(heart(AURA).getAttribute("aria-pressed")).toBe("false"),
    );
  });

  it("#20 review: a server re-render with equal props does not search again", async () => {
    const fetchMock = stubRoutes(
      [{ body: response }, { body: response }],
      { body: { error: "off" }, status: 503 },
      {},
    );
    // What page.tsx renders: a fresh context object on every server render.
    const page = () => {
      const p = parseResultsParams({ q: "wireless headphones", budget: "200" });
      return (
        <ResultsView
          query={p.query}
          initialBudget={p.budget}
          context={p.context}
          signedIn
          userEmail="you@example.com"
        />
      );
    };
    const view = render(page());
    await screen.findByRole("list", { name: "Ranked listings" });
    view.rerender(page());
    await new Promise((r) => setTimeout(r, 50));
    expect(callsTo(fetchMock, "/api/search")).toHaveLength(1);
  });

  it("US-7: a saved listing starts pressed, and tapping removes it", async () => {
    const user = userEvent.setup();
    const fetchMock = renderSignedIn(
      { "/api/wishlist/w1": { body: null, status: 204 } },
      { savedItems: { [AURA_URL]: "w1" } },
    );
    await screen.findByRole("list", { name: "Ranked listings" });
    expect(heart(AURA).getAttribute("aria-pressed")).toBe("true");

    await user.click(heart(AURA));
    expect(heart(AURA).getAttribute("aria-pressed")).toBe("false");
    const [[, init]] = callsTo(fetchMock, "/api/wishlist/w1");
    expect(init?.method).toBe("DELETE");
  });

  it("#20: a failed save rolls the heart back and says so", async () => {
    const user = userEvent.setup();
    renderSignedIn({
      "/api/wishlist": { body: { error: "boom" }, status: 500 },
    });
    await screen.findByRole("list", { name: "Ranked listings" });
    await user.click(heart(AURA));
    expect(
      (await within(card(AURA)).findByRole("alert")).textContent,
    ).toContain("Couldn't update your wishlist");
    expect(heart(AURA).getAttribute("aria-pressed")).toBe("false");
  });

  it("US-7 AC1 / US-8: a guest heart opens the sign-in dialog with the save in the return URL", async () => {
    window.history.replaceState(null, "", "/results?q=wireless+headphones");
    const user = userEvent.setup();
    const fetchMock = await renderReady(200);
    await user.click(heart(AURA));
    const dialog = screen.getByRole("dialog", {
      name: `Sign in to save ${AURA} to your wishlist`,
    });
    const callback = dialog.querySelector<HTMLInputElement>(
      'input[name="callbackUrl"]',
    );
    expect(callback?.value).toBe(
      "/results?q=wireless+headphones&budget=200&save=aura-q45-amazon",
    );
    expect(heart(AURA).getAttribute("aria-pressed")).toBe("false");
    expect(callsTo(fetchMock, "/api/wishlist")).toHaveLength(0);
  });

  it("US-7 AC1: back from sign-in, save= saves once, confirms, and leaves the URL", async () => {
    window.history.replaceState(
      null,
      "",
      "/results?q=wireless+headphones&budget=200&save=aura-q45-amazon",
    );
    const user = userEvent.setup();
    const fetchMock = renderSignedIn(
      { "/api/wishlist": { body: { id: "w1" }, status: 201 } },
      { pendingSave: "aura-q45-amazon" },
    );
    const banner = await screen.findByText(
      `Signed in as you@example.com. ${AURA} was saved to your wishlist.`,
    );
    expect(callsTo(fetchMock, "/api/wishlist")).toHaveLength(1);
    expect(heart(AURA).getAttribute("aria-pressed")).toBe("true");
    expect(window.location.search).toBe("?q=wireless+headphones&budget=200");

    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(banner.isConnected).toBe(false);
  });

  it("#20: a pending save for a listing that's gone saves nothing and says so", async () => {
    window.history.replaceState(
      null,
      "",
      "/results?q=wireless+headphones&save=gone-id",
    );
    const fetchMock = renderSignedIn(
      { "/api/wishlist": { body: { id: "w1" }, status: 201 } },
      { pendingSave: "gone-id" },
    );
    expect(
      await screen.findByText(
        "That product isn't in these results any more, so it wasn't saved.",
      ),
    ).toBeTruthy();
    expect(callsTo(fetchMock, "/api/wishlist")).toHaveLength(0);
    expect(window.location.search).toBe("?q=wireless+headphones");
  });
});

describe("ResultsView — pending actions on empty results (#51)", () => {
  const SAVE_NOTE =
    "That product isn't in these results any more, so it wasn't saved.";
  const REPORT_NOTE =
    "That product isn't in these results any more, so it wasn't reported.";

  it("US-7 AC1: an empty search still resolves save= and says so", async () => {
    window.history.replaceState(
      null,
      "",
      "/results?q=wireless+headphones&save=aura-q45-amazon",
    );
    const fetchMock = stubSearch({
      body: { ...response, listings: [] },
    });
    render(
      <ResultsView
        query="wireless headphones"
        signedIn
        pendingSave="aura-q45-amazon"
      />,
    );
    expect(await screen.findByText(SAVE_NOTE)).toBeTruthy();
    expect(window.location.search).toBe("?q=wireless+headphones");
    expect(callsTo(fetchMock, "/api/wishlist")).toHaveLength(0);
  });

  it("US-8: the platform-filtered empty panel resolves report= and says so", async () => {
    window.history.replaceState(
      null,
      "",
      "/results?q=wireless+headphones&platforms=EBAY&report=aura-q45-amazon",
    );
    stubSearch({
      body: {
        ...response,
        listings: response.listings.filter((l) => l.platform === "AMAZON"),
      },
    });
    render(
      <ResultsView
        query="wireless headphones"
        signedIn
        pendingReport="aura-q45-amazon"
        context={{ extraQueries: [], attributes: null, platforms: ["EBAY"] }}
      />,
    );
    expect(await screen.findByText(REPORT_NOTE)).toBeTruthy();
    expect(window.location.search).toBe(
      "?q=wireless+headphones&platforms=EBAY",
    );
  });

  it("US-8: a guest's leftover save= is cleaned up without a note", async () => {
    window.history.replaceState(
      null,
      "",
      "/results?q=wireless+headphones&save=aura-q45-amazon",
    );
    stubSearch({ body: { ...response, listings: [] } });
    render(
      <ResultsView query="wireless headphones" pendingSave="aura-q45-amazon" />,
    );
    await screen.findByRole("heading", {
      name: "No listings found for “wireless headphones”",
    });
    expect(screen.queryByText(SAVE_NOTE)).toBeNull();
    await waitFor(() =>
      expect(window.location.search).toBe("?q=wireless+headphones"),
    );
  });

  it("#51 review: when every source failed, save= stays for a reload to retry", async () => {
    window.history.replaceState(
      null,
      "",
      "/results?q=wireless+headphones&save=aura-q45-amazon",
    );
    stubSearch({
      body: {
        ...response,
        listings: [],
        failedSources: [{ source: "google-shopping", reason: "timeout" }],
      },
    });
    render(
      <ResultsView
        query="wireless headphones"
        signedIn
        pendingSave="aura-q45-amazon"
      />,
    );
    await screen.findByRole("heading", { name: "No source responded" });
    expect(screen.queryByText(SAVE_NOTE)).toBeNull();
    expect(window.location.search).toBe(
      "?q=wireless+headphones&save=aura-q45-amazon",
    );
  });
});
