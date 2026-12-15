// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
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
import fixture from "../../../tests/fixtures/search/headphones-results.json";
import { listingSchema } from "@/lib/sources/types";
import { polyfillDialog } from "../../../tests/helpers/dialog";
import { ReportMatch } from "./ReportMatch";

// The sign-in server actions pull in Auth.js and Prisma; the dialog only
// needs them as form actions.
vi.mock("@/app/sign-in/actions", () => ({
  emailSignIn: vi.fn(),
  sendSignInLink: vi.fn(),
  googleSignIn: vi.fn(),
}));

const listing = listingSchema.parse(fixture.listings[4]); // eBay renewed Q45
const RESULTS_URL = "/results?q=wireless+headphones&budget=200";

beforeAll(polyfillDialog);

beforeEach(() => {
  window.history.replaceState(null, "", RESULTS_URL);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubFlags(...statuses: number[]) {
  const queue = [...statuses];
  const fetchMock = vi.fn(async () => {
    const status = queue.length > 1 ? queue.shift() : queue[0];
    return new Response(JSON.stringify({ id: "f1", status: "OPEN" }), {
      status,
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderReport(
  props: Partial<React.ComponentProps<typeof ReportMatch>> = {},
) {
  return render(
    <ReportMatch
      listing={listing}
      query="wireless headphones"
      attributes={{ budget: 200 }}
      signedIn
      googleEnabled={false}
      {...props}
    />,
  );
}

const trigger = () =>
  screen.getByRole("button", { name: "Not what you searched for?" });

async function openAndChoose(reason = "Wrong color or size") {
  const user = userEvent.setup();
  await user.click(trigger());
  const dialog = screen.getByRole("dialog", { name: "Report a wrong match" });
  await user.click(within(dialog).getByRole("radio", { name: reason }));
  return { user, dialog };
}

describe("ReportMatch — signed-in shopper (US-2 AC4)", () => {
  it("US-2 AC4: opens a labelled dialog with the listing, four reasons and an optional note", async () => {
    stubFlags(201);
    renderReport();
    await userEvent.setup().click(trigger());

    const dialog = screen.getByRole("dialog", { name: "Report a wrong match" });
    expect(
      within(dialog).getByText("AuraSound Q45 Wireless ANC (Renewed) · eBay"),
    ).toBeTruthy();
    const group = within(dialog).getByRole("group", {
      name: "What's wrong with this result?",
    });
    expect(
      within(group)
        .getAllByRole("radio")
        .map((r) => r.closest("label")?.textContent),
    ).toEqual([
      "Different product",
      "Wrong color or size",
      "Wrong price",
      "Other",
    ]);
    const note = within(dialog).getByRole("textbox", {
      name: "Details — optional",
    });
    expect(note.getAttribute("maxlength")).toBe("500");
    expect(
      within(dialog).getByText(/The listing stays in your results/),
    ).toBeTruthy();
  });

  it("US-2 AC4: Submit report stays disabled until a reason is chosen", async () => {
    stubFlags(201);
    renderReport();
    const user = userEvent.setup();
    await user.click(trigger());
    const submit = screen.getByRole("button", { name: "Submit report" });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("radio", { name: "Wrong price" }));
    expect((submit as HTMLButtonElement).disabled).toBe(false);
  });

  it("US-2 AC4: sends the listing snapshot, query, attributes, reason and note to POST /api/flags", async () => {
    const fetchMock = stubFlags(201);
    renderReport();
    const { user, dialog } = await openAndChoose();
    await user.type(
      within(dialog).getByRole("textbox", { name: "Details — optional" }),
      "Renewed, not new",
    );
    await user.click(screen.getByRole("button", { name: "Submit report" }));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("/api/flags");
    expect(JSON.parse(String(init.body))).toEqual({
      listing,
      query: "wireless headphones",
      attributes: { budget: 200 },
      reason: "WRONG_COLOR_OR_SIZE",
      note: "Renewed, not new",
    });
  });

  it("US-2 AC4: shows the confirmation on the card only after the report is stored", async () => {
    let resolve: (r: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((r) => (resolve = r))),
    );
    renderReport();
    const { user } = await openAndChoose();
    await user.click(screen.getByRole("button", { name: "Submit report" }));

    const pending = screen.getByRole("button", { name: "Submitting…" });
    expect((pending as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText("Thanks, we'll review this listing")).toBeNull();

    await act(async () => resolve(new Response("{}", { status: 201 })));

    expect(screen.queryByRole("dialog")).toBeNull();
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("Thanks, we'll review this listing");
    expect(document.activeElement).toBe(status);
    expect(
      screen.queryByRole("button", { name: "Not what you searched for?" }),
    ).toBeNull();
  });

  it("US-2 AC4: a failed write keeps the dialog and the chosen reason, shows an error, and can be retried", async () => {
    const fetchMock = stubFlags(500, 201);
    renderReport();
    const { user, dialog } = await openAndChoose("Different product");
    await user.click(screen.getByRole("button", { name: "Submit report" }));

    expect(within(dialog).getByRole("alert").textContent).toBe(
      "We couldn't send your report. Please try again.",
    );
    expect(
      (
        within(dialog).getByRole("radio", {
          name: "Different product",
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);
    expect(screen.queryByText("Thanks, we'll review this listing")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Submit report" }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status").textContent).toContain(
      "Thanks, we'll review this listing",
    );
  });

  it("US-8: a session that expired before submitting switches to the sign-in dialog", async () => {
    stubFlags(401);
    renderReport();
    const { user } = await openAndChoose();
    await user.click(screen.getByRole("button", { name: "Submit report" }));

    expect(
      screen.queryByRole("dialog", { name: "Report a wrong match" }),
    ).toBeNull();
    expect(
      screen.getByRole("dialog", { name: "Sign in to report this listing" }),
    ).toBeTruthy();
  });

  it("Cancel and Escape close the dialog without reporting and return focus to the trigger", async () => {
    const fetchMock = stubFlags(201);
    renderReport();
    const { user } = await openAndChoose();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger());

    await user.click(trigger());
    fireEvent(screen.getByRole("dialog"), new Event("cancel"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // ResultsView drops report= from the URL (it may name an over-budget card).
  it("US-8: reopens the report dialog after sign-in", () => {
    window.history.replaceState(
      null,
      "",
      `${RESULTS_URL}&report=${encodeURIComponent(listing.id)}`,
    );
    stubFlags(201);
    renderReport({ autoOpen: true });

    expect(
      screen.getByRole("dialog", { name: "Report a wrong match" }),
    ).toBeTruthy();
  });
});

describe("ReportMatch — guest (US-2 AC4, US-8)", () => {
  it("US-8: a guest gets the sign-in dialog in place, and nothing is reported", async () => {
    const fetchMock = stubFlags(201);
    renderReport({ signedIn: false });
    await userEvent.setup().click(trigger());

    const dialog = screen.getByRole("dialog", {
      name: "Sign in to report this listing",
    });
    expect(
      within(dialog).getByText(/New here\? Signing in creates your account\./),
    ).toBeTruthy();
    expect(within(dialog).getByRole("textbox", { name: "Email" })).toBeTruthy();
    expect(
      within(dialog).getByRole("button", { name: "Email me a sign-in link" }),
    ).toBeTruthy();
    expect(
      within(dialog).queryByRole("button", { name: "Continue with Google" }),
    ).toBeNull();
    // The dialog may ask for the session (#57); it never posts a flag.
    expect(
      (fetchMock.mock.calls as unknown[][]).filter(
        ([url]) => String(url) === "/api/flags",
      ),
    ).toEqual([]);
  });

  it("US-8: the sign-in returns to these results with the report pending for this card", async () => {
    stubFlags(201);
    renderReport({ signedIn: false, googleEnabled: true, budget: 200 });
    await userEvent.setup().click(trigger());

    const dialog = screen.getByRole("dialog");
    const callbacks = Array.from(
      dialog.querySelectorAll<HTMLInputElement>('input[name="callbackUrl"]'),
    ).map((i) => i.value);
    const expected = `${RESULTS_URL}&report=${encodeURIComponent(listing.id)}`;
    expect(callbacks).toEqual([expected, expected]);
    expect(
      within(dialog).getByRole("button", { name: "Continue with Google" }),
    ).toBeTruthy();
  });

  it("US-8: Not now closes the sign-in dialog and returns focus to the trigger", async () => {
    stubFlags(201);
    renderReport({ signedIn: false });
    const user = userEvent.setup();
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it("US-8: a guest landing with report= is not shown the report dialog", () => {
    stubFlags(201);
    renderReport({ signedIn: false, autoOpen: true });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("ReportMatch — closed before the response (#22 review 3)", () => {
  it("US-2 AC4: a response that arrives after Cancel does not open the sign-in dialog", async () => {
    let resolve: (r: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((r) => (resolve = r))),
    );
    renderReport();
    const { user } = await openAndChoose();
    await user.click(screen.getByRole("button", { name: "Submit report" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await act(async () => resolve(new Response("{}", { status: 401 })));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("US-2 AC4: an invalid-request error uses the same retry message", async () => {
    stubFlags(400);
    renderReport();
    const { user, dialog } = await openAndChoose();
    await user.click(screen.getByRole("button", { name: "Submit report" }));
    expect(within(dialog).getByRole("alert").textContent).toBe(
      "We couldn't send your report. Please try again.",
    );
  });
});
