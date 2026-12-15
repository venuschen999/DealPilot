// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import fixture from "../../../tests/fixtures/search/headphones-results.json";
import type { Weights } from "@/lib/ranking/score";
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

const SAVED: Weights = { price: 15, quality: 65, popularity: 20 };
const SAVE = { name: "Save as my default" };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

// /api/search answers with the fixture; /api/me/weights with `weightsStatus`.
function stubFetch(weightsStatus = 200) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) =>
    url === "/api/me/weights"
      ? json(
          weightsStatus === 200
            ? { weights: JSON.parse(String(init?.body)) }
            : { error: "nope" },
          weightsStatus,
        )
      : json(fixture),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const weightCalls = (fetchMock: ReturnType<typeof stubFetch>) =>
  fetchMock.mock.calls.filter(([url]) => url === "/api/me/weights");

async function renderResults(
  props: { initialWeights?: Weights; canSaveWeights?: boolean } = {},
) {
  render(<ResultsView query="wireless headphones" {...props} />);
  await screen.findByRole("list", { name: "Ranked listings" });
}

const slider = (name: string) =>
  screen.getByRole("slider", { name }) as HTMLInputElement;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Results saved default weights (#21)", () => {
  it("#21 AC1: saved weights load as the starting weights", async () => {
    stubFetch();
    await renderResults({ initialWeights: SAVED, canSaveWeights: true });
    expect(slider("Price").value).toBe("15");
    expect(slider("Quality").value).toBe("65");
    expect(slider("Popularity").value).toBe("20");
    expect(
      screen
        .getByRole("button", { name: "Best quality" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("US-4 AC3: without saved weights Results starts at 30/45/25", async () => {
    stubFetch();
    await renderResults();
    expect(slider("Price").value).toBe("30");
    expect(slider("Quality").value).toBe("45");
    expect(slider("Popularity").value).toBe("25");
  });

  it("#21 AC3: guests get no save button", async () => {
    stubFetch();
    await renderResults();
    expect(screen.queryByRole("button", SAVE)).toBeNull();
  });

  it("#21 AC1: Save sends the current weights once and confirms", async () => {
    const fetchMock = stubFetch();
    await renderResults({ canSaveWeights: true });
    await userEvent.click(screen.getByRole("button", { name: "Lowest price" }));
    expect(weightCalls(fetchMock)).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", SAVE));
    const status = await screen.findByText("Saved as your default.");
    expect(status.getAttribute("role")).toBe("status");
    const calls = weightCalls(fetchMock);
    expect(calls).toHaveLength(1);
    const [, init] = calls[0];
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toEqual({
      price: 70,
      quality: 20,
      popularity: 10,
    });
  });

  it("US-4 AC1: moving a slider after saving clears the confirmation and calls nothing", async () => {
    const fetchMock = stubFetch();
    await renderResults({ canSaveWeights: true });
    await userEvent.click(screen.getByRole("button", SAVE));
    await screen.findByText("Saved as your default.");
    fireEvent.change(slider("Price"), { target: { value: "50" } });
    expect(screen.queryByText("Saved as your default.")).toBeNull();
    expect(weightCalls(fetchMock)).toHaveLength(1);
  });

  it("#21 AC3: an expired session asks the shopper to sign in again", async () => {
    stubFetch(401);
    await renderResults({ canSaveWeights: true });
    await userEvent.click(screen.getByRole("button", SAVE));
    expect(
      await screen.findByText("Sign in again to save your weights."),
    ).toBeTruthy();
  });

  it("#21 AC1: a failed save says so and can be retried", async () => {
    stubFetch(500);
    await renderResults({ canSaveWeights: true });
    await userEvent.click(screen.getByRole("button", SAVE));
    expect(
      await screen.findByText("Couldn't save your weights. Try again."),
    ).toBeTruthy();
    expect(
      (screen.getByRole("button", SAVE) as HTMLButtonElement).disabled,
    ).toBe(false);
  });
});
