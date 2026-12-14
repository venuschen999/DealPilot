// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import fixture from "../../../tests/fixtures/search/headphones-results.json";
import { searchResponseSchema } from "@/lib/search/response";
import { polyfillDialog } from "../../../tests/helpers/dialog";
import { ResultsView } from "./ResultsView";

// ReportMatch (#22) imports the sign-in server actions (Auth.js, Prisma).
vi.mock("@/app/sign-in/actions", () => ({
  emailSignIn: vi.fn(),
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

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

function stubSearch(...bodies: { body: unknown; status?: number }[]) {
  const queue = [...bodies];
  const fetchMock = vi.fn(async () => {
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (!next) throw new Error("no stubbed response");
    return jsonResponse(next.body, next.status);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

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
  it("does not render wishlist buttons that have no behavior yet", async () => {
    await renderReady(200);
    expect(screen.queryByRole("button", { name: /wishlist/i })).toBeNull();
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
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByRole("slider", { name: "Price" }), {
      target: { value: "80" },
    });
    await user.click(screen.getByRole("button", { name: "Most popular" }));
    await user.type(screen.getByLabelText("Max budget in dollars"), "0");

    expect(fetchMock).toHaveBeenCalledTimes(1);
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
    expect(fetchMock).toHaveBeenCalledTimes(2);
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

    const [url, init] = fetchMock.mock.calls.at(-1) as unknown as [
      string,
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
    const [, init] = fetchMock.mock.calls.at(-1) as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(String(init.body))).toMatchObject({
      query: "white ANC headphones",
      queries: ["white ANC headphones", "sony headphones", "travel headphones"],
      attributes: { color: "White", features: ["ANC"], budget: 200 },
    });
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
    expect(window.location.search).toBe("?q=wireless+headphones&budget=60");
  });
});

describe("ResultsView — search history (#21)", () => {
  it("#21 AC2: the Results search asks the server to record it in history", async () => {
    const fetchMock = await renderReady();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({
      queries: ["wireless headphones"],
      recordHistory: true,
    });
  });
});
