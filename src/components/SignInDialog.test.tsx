// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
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
import { polyfillDialog } from "../../tests/helpers/dialog";

const { sendSignInLink, poll } = vi.hoisted(() => ({
  sendSignInLink: vi.fn(),
  poll: { active: false, onSignedIn: () => {} },
}));
vi.mock("@/app/sign-in/actions", () => ({
  sendSignInLink,
  googleSignIn: vi.fn(),
}));
vi.mock("@/lib/auth/use-signed-in-poll", () => ({
  useSignedInPoll: (active: boolean, onSignedIn: () => void) => {
    poll.active = active;
    poll.onSignedIn = onSignedIn;
  },
}));

import { SignInDialog } from "./SignInDialog";

beforeAll(polyfillDialog);
beforeEach(() => {
  sendSignInLink.mockReset();
  poll.active = false;
});
afterEach(cleanup);

const CALLBACK = "/results?q=headphones&save=aura-q45-amazon";

function renderDialog(leave = vi.fn()) {
  render(
    <SignInDialog
      title="Sign in to save AuraSound Q45 to your wishlist"
      reason="Your wishlist keeps products in one place."
      callbackUrl={CALLBACK}
      googleEnabled={false}
      onClose={vi.fn()}
      leave={leave}
    />,
  );
  return leave;
}

async function sendLink(email = "you@example.com") {
  await userEvent.type(screen.getByRole("textbox", { name: "Email" }), email);
  await userEvent.click(
    screen.getByRole("button", { name: "Email me a sign-in link" }),
  );
}

describe("SignInDialog email link (#46)", () => {
  it("US-8 AC4: after sending the link, the dialog says to check that address", async () => {
    sendSignInLink.mockResolvedValue({
      status: "sent",
      email: "you@example.com",
    });
    renderDialog();
    await sendLink();
    expect(
      await screen.findByRole("heading", { name: "Check your email" }),
    ).toBeTruthy();
    expect(screen.getByText("you@example.com")).toBeTruthy();
    const [, data] = sendSignInLink.mock.calls[0] as [unknown, FormData];
    expect(data.get("email")).toBe("you@example.com");
    expect(data.get("callbackUrl")).toBe(CALLBACK);
    expect(poll.active).toBe(true);
  });

  it("US-8 AC4: Use a different email goes back to the form and stops polling", async () => {
    sendSignInLink.mockResolvedValue({
      status: "sent",
      email: "you@example.com",
    });
    renderDialog();
    await sendLink();
    await userEvent.click(
      await screen.findByRole("button", { name: "Use a different email" }),
    );
    expect(screen.getByRole("textbox", { name: "Email" })).toBeTruthy();
    expect(poll.active).toBe(false);
  });

  it("US-8 AC4: a rejected address shows the error in the dialog", async () => {
    sendSignInLink.mockResolvedValue({
      status: "error",
      message: "Enter a valid email address.",
    });
    renderDialog();
    await sendLink("nope");
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Enter a valid email address.",
    );
    expect(poll.active).toBe(false);
  });

  it("US-8 AC4: once the link is used elsewhere, says so and returns to finish the action", async () => {
    sendSignInLink.mockResolvedValue({
      status: "sent",
      email: "you@example.com",
    });
    const leave = renderDialog();
    await sendLink();
    await screen.findByRole("heading", { name: "Check your email" });
    act(() => poll.onSignedIn());
    expect(screen.getByRole("status").textContent).toContain(
      "You're signed in",
    );
    expect(leave).toHaveBeenCalledWith(CALLBACK);
  });
});
