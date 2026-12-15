// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_IMAGE_BYTES } from "@/lib/ai/image";
import { SearchForm } from "./SearchForm";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const EXTRACTION = {
  attributes: {
    category: "Over-ear headphones",
    color: "Matte black",
    connectivity: "Bluetooth",
    budget: 200,
    features: ["Active noise cancelling"],
  },
  queries: ["over-ear wireless ANC headphones black bluetooth"],
  source: "model",
};

function stubExtract(
  ...replies: { status?: number; body: unknown; headers?: HeadersInit }[]
) {
  const queue = [...replies];
  const fetchMock = vi.fn<
    (url: unknown, init?: RequestInit) => Promise<Response>
  >(async () => {
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (!next) throw new Error("no stubbed response");
    return new Response(JSON.stringify(next.body), {
      status: next.status ?? 200,
      headers: { "content-type": "application/json", ...next.headers },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// jsdom has no canvas: shrinking is injected and checked separately.
const prepareImage = vi.fn(async (file: File) => file);

beforeEach(() => {
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:preview"),
      revokeObjectURL: vi.fn(),
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockReset();
  prepareImage.mockClear();
});

const setup = () => {
  render(<SearchForm prepareImage={prepareImage} />);
  return userEvent.setup({ applyAccept: false });
};

const findDeals = () => screen.getByRole("button", { name: /Find deals/ });
const panel = () =>
  screen.getByRole("region", { name: /Attributes extracted/ });
const pushedUrl = () =>
  new URL(String(push.mock.calls.at(-1)?.[0]), "http://localhost");

describe("SearchForm", () => {
  it("US-1 AC1 / #16 AC4: every input has a visible label", () => {
    setup();
    for (const name of [
      "Product",
      /Features you.re looking for/,
      "Max budget",
      "Brand",
      "Size",
      "Color",
      /upload a product image/i,
    ]) {
      expect(screen.getByLabelText(name)).toBeTruthy();
    }
  });

  it("#16 AC1: needs a product name or an image, shown inline, without calling the server", async () => {
    const fetchMock = stubExtract({ body: EXTRACTION });
    const user = setup();
    await user.click(findDeals());
    const product = screen.getByLabelText("Product");
    expect(product.getAttribute("aria-invalid")).toBe("true");
    expect(
      screen.getByText("Enter a product name or upload a photo."),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("#16 AC1: Features, Budget, Brand, Size and Color are optional", async () => {
    stubExtract({ body: EXTRACTION });
    const user = setup();
    await user.type(screen.getByLabelText("Product"), "headphones");
    await user.click(findDeals());
    expect(
      await screen.findByRole("region", { name: /Attributes extracted/ }),
    ).toBeTruthy();
  });

  it("#16 AC2: a GIF shows an inline error and is not uploaded", async () => {
    const fetchMock = stubExtract({ body: EXTRACTION });
    const user = setup();
    const input = screen.getByLabelText(/upload a product image/i);
    await user.upload(
      input,
      new File(["GIF89a"], "cat.gif", { type: "image/gif" }),
    );
    expect(screen.getByText("Use a JPG, PNG or WEBP image.")).toBeTruthy();
    await user.click(findDeals());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("#16 AC2: an image over 10 MB shows an inline error", async () => {
    const user = setup();
    const big = new File([new Uint8Array(MAX_IMAGE_BYTES + 1)], "big.jpg", {
      type: "image/jpeg",
    });
    await user.upload(screen.getByLabelText(/upload a product image/i), big);
    expect(screen.getByText("Images must be 10 MB or smaller.")).toBeTruthy();
  });

  it("#16 AC2: the server's image error is shown inline too", async () => {
    stubExtract({
      status: 400,
      body: { error: "Images must be JPG, PNG or WEBP" },
    });
    const user = setup();
    await user.upload(
      screen.getByLabelText(/upload a product image/i),
      new File(["not really"], "photo.jpg", { type: "image/jpeg" }),
    );
    await user.click(findDeals());
    expect(
      await screen.findByText("Images must be JPG, PNG or WEBP"),
    ).toBeTruthy();
  });

  it("US-1 AC2: a photo alone is enough; it is shrunk, previewed and sent", async () => {
    const fetchMock = stubExtract({ body: EXTRACTION });
    const user = setup();
    const photo = new File(
      [new Uint8Array([0xff, 0xd8, 0xff])],
      "headphones.jpg",
      { type: "image/jpeg" },
    );
    await user.upload(screen.getByLabelText(/upload a product image/i), photo);
    expect(screen.getByText("headphones.jpg")).toBeTruthy();
    expect(
      screen.getByRole("img", { name: /Preview of headphones.jpg/ }),
    ).toBeTruthy();
    await user.click(findDeals());
    await screen.findByRole("region", { name: /Attributes extracted/ });
    expect(prepareImage).toHaveBeenCalledWith(photo);
    const body = fetchMock.mock.calls[0][1]?.body as FormData;
    expect(body.get("image")).toBeInstanceOf(Blob);
  });

  it("US-1 AC2: Remove clears the photo and its preview", async () => {
    const user = setup();
    await user.upload(
      screen.getByLabelText(/upload a product image/i),
      new File(["x"], "a.png", { type: "image/png" }),
    );
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.queryByText("a.png")).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  });

  it("US-1 AC3: the first press shows the extracted attributes and query; the second goes to Results", async () => {
    stubExtract({ body: EXTRACTION });
    const user = setup();
    await user.type(screen.getByLabelText("Product"), "Over-ear headphones");
    await user.type(screen.getByLabelText("Max budget"), "200");
    await user.click(findDeals());

    const p = within(
      await screen.findByRole("region", { name: /Attributes extracted/ }),
    );
    expect(p.getByText("Over-ear headphones")).toBeTruthy();
    expect(p.getByText("Active noise cancelling")).toBeTruthy();
    expect(p.getByText("≤ $200")).toBeTruthy();
    expect(
      p.getByText("over-ear wireless ANC headphones black bluetooth"),
    ).toBeTruthy();
    expect(push).not.toHaveBeenCalled();

    await user.click(findDeals());
    const url = pushedUrl();
    expect(url.pathname).toBe("/results");
    expect(url.searchParams.get("q")).toBe(
      "over-ear wireless ANC headphones black bluetooth",
    );
    expect(url.searchParams.get("budget")).toBe("200");
    expect(JSON.parse(url.searchParams.get("a") ?? "")).toMatchObject({
      color: "Matte black",
    });
    // #22: the shopper's own words travel too, for wrong-match reports.
    expect(url.searchParams.get("t")).toBe("Over-ear headphones");
  });

  it("#16 AC3: Edit attributes lets the shopper change attributes and queries before results load", async () => {
    stubExtract({ body: EXTRACTION });
    const user = setup();
    await user.type(screen.getByLabelText("Product"), "headphones");
    await user.click(findDeals());
    await screen.findByRole("region", { name: /Attributes extracted/ });

    await user.click(
      within(panel()).getByRole("button", { name: "Edit attributes" }),
    );
    const color = within(panel()).getByLabelText("Color");
    await user.clear(color);
    await user.type(color, "White");
    const query1 = within(panel()).getByLabelText("Search query 1");
    await user.clear(query1);
    await user.type(query1, "white ANC headphones");
    await user.type(
      within(panel()).getByLabelText("Search query 2"),
      "sony headphones",
    );
    await user.click(findDeals());

    const url = pushedUrl();
    expect(url.searchParams.get("q")).toBe("white ANC headphones");
    expect(url.searchParams.getAll("qs")).toEqual(["sony headphones"]);
    expect(JSON.parse(url.searchParams.get("a") ?? "")).toMatchObject({
      color: "White",
    });
  });

  it("#16 AC3: an edit with no search query left shows an error instead of navigating", async () => {
    stubExtract({ body: EXTRACTION });
    const user = setup();
    await user.type(screen.getByLabelText("Product"), "headphones");
    await user.click(findDeals());
    await screen.findByRole("region", { name: /Attributes extracted/ });
    await user.click(
      within(panel()).getByRole("button", { name: "Edit attributes" }),
    );
    await user.clear(within(panel()).getByLabelText("Search query 1"));
    await user.click(findDeals());
    expect(screen.getByText("Enter at least one search query.")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it("#16 AC3: changing the form after extracting marks the attributes out of date and re-extracts", async () => {
    const fetchMock = stubExtract({ body: EXTRACTION });
    const user = setup();
    await user.type(screen.getByLabelText("Product"), "headphones");
    await user.click(findDeals());
    await screen.findByRole("region", { name: /Attributes extracted/ });
    await user.type(screen.getByLabelText("Color"), "Red");
    expect(within(panel()).getByText(/out of date/i)).toBeTruthy();
    await user.click(findDeals());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(push).not.toHaveBeenCalled();
  });

  it("#15 fallback: says the attributes weren't analyzed automatically", async () => {
    stubExtract({ body: { ...EXTRACTION, source: "fallback" } });
    const user = setup();
    await user.type(screen.getByLabelText("Product"), "headphones");
    await user.click(findDeals());
    expect(
      await screen.findByText(/Couldn.t analyze automatically/),
    ).toBeTruthy();
  });

  it("#16: rate limiting and outages show a message the shopper can act on", async () => {
    stubExtract(
      { status: 429, body: { error: "x" }, headers: { "retry-after": "120" } },
      { status: 500, body: {} },
    );
    const user = setup();
    await user.type(screen.getByLabelText("Product"), "headphones");
    await user.click(findDeals());
    expect(
      await screen.findByText(/Too many searches.*2 minutes/),
    ).toBeTruthy();
    await user.click(findDeals());
    expect(await screen.findByText(/couldn.t reach DealPilot/i)).toBeTruthy();
  });

  it("#16: a photo the model can't read asks for a product name", async () => {
    stubExtract({ status: 422, body: { error: "x" } });
    const user = setup();
    await user.upload(
      screen.getByLabelText(/upload a product image/i),
      new File(["x"], "a.jpg", { type: "image/jpeg" }),
    );
    await user.click(findDeals());
    expect(await screen.findByText(/Type a product name/)).toBeTruthy();
  });
});

describe("SearchForm — platforms (#43, DESIGN §4.1)", () => {
  const platforms = () =>
    within(screen.getByRole("group", { name: "Platforms" }));
  const box = (name: string) =>
    platforms().getByRole("checkbox", { name }) as HTMLInputElement;

  it("DESIGN §4.1: five platform checkboxes, all on by default", () => {
    setup();
    expect(
      platforms()
        .getAllByRole("checkbox")
        .map((b) => {
          const input = b as HTMLInputElement;
          return [input.labels?.[0]?.textContent, input.checked];
        }),
    ).toEqual([
      ["Amazon", true],
      ["eBay", true],
      ["Walmart", true],
      ["Best Buy", true],
      ["Target", true],
    ]);
  });

  it("#43: all five on adds no platforms= to the Results URL", async () => {
    stubExtract({ body: EXTRACTION });
    const user = setup();
    await user.type(screen.getByLabelText("Product"), "Over-ear headphones");
    await user.click(findDeals());
    await screen.findByRole("region", { name: /Attributes extracted/ });
    await user.click(findDeals());
    expect(pushedUrl().searchParams.has("platforms")).toBe(false);
  });

  it("#43: unchecked platforms are left out of the Results URL, without re-reading the item", async () => {
    const fetchMock = stubExtract({ body: EXTRACTION });
    const user = setup();
    await user.type(screen.getByLabelText("Product"), "Over-ear headphones");
    await user.click(findDeals());
    await screen.findByRole("region", { name: /Attributes extracted/ });
    await user.click(box("eBay"));
    await user.click(box("Target"));
    await user.click(findDeals());
    expect(pushedUrl().searchParams.get("platforms")).toBe(
      "AMAZON,WALMART,BEST_BUY",
    );
    // Platforms filter results; they are not part of what the model reads.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("#43: with no platform checked, Find deals says so and goes nowhere", async () => {
    const fetchMock = stubExtract({ body: EXTRACTION });
    const user = setup();
    await user.type(screen.getByLabelText("Product"), "Over-ear headphones");
    for (const name of ["Amazon", "eBay", "Walmart", "Best Buy", "Target"]) {
      await user.click(box(name));
    }
    await user.click(findDeals());
    // Announced: nothing moves focus to the group when this is the only error.
    const error = screen.getByRole("alert");
    expect(error.textContent).toBe("Choose at least one platform.");
    expect(
      screen
        .getByRole("group", { name: "Platforms" })
        .getAttribute("aria-describedby"),
    ).toBe(error.id);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();

    await user.click(box("Target"));
    expect(screen.queryByText("Choose at least one platform.")).toBeNull();
  });
});

describe("SearchForm — pre-filled from Refine search (#50)", () => {
  it("US-1 / #43: starts from the search the shopper is refining", () => {
    render(
      <SearchForm
        prepareImage={prepareImage}
        initial={{
          fields: {
            product: "wireless headphones",
            features: "",
            budget: "200",
            brand: "Sony",
            size: "",
            color: "",
          },
          platforms: ["AMAZON"],
        }}
      />,
    );
    const value = (name: string) =>
      (screen.getByRole("textbox", { name }) as HTMLInputElement).value;
    expect(value("Product")).toBe("wireless headphones");
    expect(value("Brand")).toBe("Sony");
    expect(
      (screen.getByLabelText("Max budget") as HTMLInputElement).value,
    ).toBe("200");
    const group = within(screen.getByRole("group", { name: "Platforms" }));
    expect(
      group
        .getAllByRole("checkbox")
        .filter((b) => (b as HTMLInputElement).checked)
        .map((b) => (b as HTMLInputElement).labels?.[0]?.textContent),
    ).toEqual(["Amazon"]);
  });
});
