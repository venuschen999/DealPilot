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
  poll: { active: false, onSignedIn: (() => {}) as (email: string) => void },
}));
vi.mock("@/app/sign-in/actions", () => ({
  sendSignInLink,
  googleSignIn: vi.fn(),
}));
vi.mock("@/lib/auth/use-signed-in-poll", () => ({
  useSignedInPoll: (active: boolean, onSignedIn: (email: string) => void) => {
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

  it("US-8 AC4: Use a different email goes back to the form and keeps watching for a session", async () => {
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
    expect(poll.active).toBe(true);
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
  });

  it("#57: watches for a session from the moment it opens", () => {
    renderDialog();
    expect(poll.active).toBe(true);
  });

  it("#57: already signed in elsewhere when it opens, Continue completes this action", async () => {
    const leave = renderDialog();
    act(() => poll.onSignedIn("shopper@example.com"));
    expect(
      screen.getByRole("heading", { name: "You're signed in" }),
    ).toBeTruthy();
    expect(screen.getByText("shopper@example.com")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Email" })).toBeNull();
    expect(sendSignInLink).not.toHaveBeenCalled();
    expect(poll.active).toBe(false);
    // No link from this dialog ran the action, so don't claim one did.
    expect(screen.queryByText(/tab the link opened/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    // The full-page load runs the pending save= for the listing just tapped.
    expect(leave).toHaveBeenCalledWith(CALLBACK);
  });

  it("US-8 AC4: once the link is used elsewhere, shows You're signed in and waits for Continue", async () => {
    sendSignInLink.mockResolvedValue({
      status: "sent",
      email: "you@example.com",
    });
    const leave = renderDialog();
    await sendLink();
    await screen.findByRole("heading", { name: "Check your email" });
    act(() => poll.onSignedIn("you@example.com"));
    expect(
      screen.getByRole("heading", { name: "You're signed in" }),
    ).toBeTruthy();
    expect(screen.getByText("you@example.com")).toBeTruthy();
    expect(screen.getByText("You can also close this tab.")).toBeTruthy();
    // The magic-link tab already ran the pending action (DESIGN §4.8).
    expect(leave).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "Continue to results" }),
    );
    expect(leave).toHaveBeenCalledWith("/results?q=headphones");
  });

  it("US-8 AC4: Continue never leaves the site, whatever callbackUrl it was given", async () => {
    sendSignInLink.mockResolvedValue({ status: "sent", email: "a@b.test" });
    const leave = vi.fn();
    render(
      <SignInDialog
        title="Sign in"
        reason="Why."
        callbackUrl="//evil.example/results?save=x"
        googleEnabled={false}
        onClose={vi.fn()}
        leave={leave}
      />,
    );
    await sendLink();
    await screen.findByRole("heading", { name: "Check your email" });
    act(() => poll.onSignedIn("you@example.com"));
    // It goes home, so it doesn't promise results (#68).
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(leave).toHaveBeenCalledWith("/");
  });

  it("#68: after a link sign-in from Compare, the button names Compare", async () => {
    sendSignInLink.mockResolvedValue({ status: "sent", email: "a@b.test" });
    const leave = vi.fn();
    render(
      <SignInDialog
        title="Sign in"
        reason="Why."
        callbackUrl="/compare?ids=a,b&save=a"
        googleEnabled={false}
        onClose={vi.fn()}
        leave={leave}
      />,
    );
    await sendLink();
    await screen.findByRole("heading", { name: "Check your email" });
    act(() => poll.onSignedIn("a@b.test"));
    await userEvent.click(
      screen.getByRole("button", { name: "Continue to compare" }),
    );
    expect(leave).toHaveBeenCalledWith("/compare?ids=a%2Cb");
  });
});

describe("SignInDialog focus and announcements (#46)", () => {
  it("moves focus to the new heading after sending and after signing in", async () => {
    sendSignInLink.mockResolvedValue({
      status: "sent",
      email: "you@example.com",
    });
    renderDialog();
    await sendLink();
    const checkHeading = await screen.findByRole("heading", {
      name: "Check your email",
    });
    expect(document.activeElement).toBe(checkHeading);
    act(() => poll.onSignedIn("you@example.com"));
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "You're signed in" }),
    );
  });

  it("focuses the email field after Use a different email", async () => {
    sendSignInLink.mockResolvedValue({
      status: "sent",
      email: "you@example.com",
    });
    renderDialog();
    await sendLink();
    await userEvent.click(
      await screen.findByRole("button", { name: "Use a different email" }),
    );
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Email" }),
    );
  });

  it("announces each step through one status region that stays mounted", async () => {
    sendSignInLink.mockResolvedValue({
      status: "sent",
      email: "you@example.com",
    });
    renderDialog();
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("");
    await sendLink();
    await screen.findByRole("heading", { name: "Check your email" });
    expect(screen.getByRole("status")).toBe(status);
    expect(status.textContent).toContain(
      "We sent a sign-in link to you@example.com",
    );
    act(() => poll.onSignedIn("you@example.com"));
    expect(screen.getByRole("status")).toBe(status);
    expect(status.textContent).toContain("You're signed in");
  });
});
