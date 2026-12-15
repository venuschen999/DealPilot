import { beforeEach, describe, expect, it, vi } from "vitest";

const { signIn, cookieSet, redirect, mayEmailLink } = vi.hoisted(() => ({
  mayEmailLink: vi.fn(),
  signIn: vi.fn(),
  cookieSet: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT ${url}`);
  }),
}));
vi.mock("@/auth", () => ({ signIn }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: cookieSet }),
  headers: async () => new Headers({ "x-real-ip": "1.2.3.4" }),
}));
vi.mock("@/lib/auth/link-throttle", () => ({ mayEmailLink }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next-auth", () => ({
  AuthError: class AuthError extends Error {
    type = "EmailSignInError";
  },
}));

import { AuthError } from "next-auth";
import { emailSignIn, sendSignInLink } from "./actions";

const form = (email: string, callbackUrl = "/results?q=a&save=x") => {
  const data = new FormData();
  data.set("email", email);
  data.set("callbackUrl", callbackUrl);
  return data;
};
const idle = { status: "idle" } as const;

beforeEach(() => {
  signIn.mockReset().mockResolvedValue(undefined);
  mayEmailLink.mockReset().mockResolvedValue(true);
  cookieSet.mockReset();
  redirect.mockClear();
});

describe("sendSignInLink (#46)", () => {
  it("US-8 AC4: sends the link back to the pending action and reports the address", async () => {
    const state = await sendSignInLink(idle, form("  You@Example.com "));
    expect(state).toEqual({ status: "sent", email: "you@example.com" });
    expect(signIn).toHaveBeenCalledWith("resend", {
      email: "you@example.com",
      redirectTo: "/results?q=a&save=x",
      redirect: false,
    });
    expect(cookieSet).toHaveBeenCalledWith(
      "dp-signin-email",
      "you@example.com",
      expect.objectContaining({ httpOnly: true, path: "/sign-in" }),
    );
    expect(redirect).not.toHaveBeenCalled();
  });

  it("US-8 AC4: an unsafe callback falls back to the home page", async () => {
    await sendSignInLink(idle, form("you@example.com", "https://evil.test"));
    expect(signIn.mock.calls[0][1].redirectTo).toBe("/");
  });

  it("US-8 AC4: an invalid address is an inline error and sends nothing", async () => {
    expect(await sendSignInLink(idle, form("not-an-email"))).toEqual({
      status: "error",
      message: "Enter a valid email address.",
    });
    expect(signIn).not.toHaveBeenCalled();
  });

  it("US-8 AC4: a failed send is an inline error", async () => {
    signIn.mockRejectedValue(new AuthError("boom"));
    expect(await sendSignInLink(idle, form("you@example.com"))).toEqual({
      status: "error",
      message: "We couldn't send the link. Try again.",
    });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("US-8 AC4: a send Auth.js reports through its error URL is an error, not 'sent'", async () => {
    // Auth.js logs a failed sendVerificationRequest and resolves with its
    // error page instead of throwing (found in the #46 browser check).
    signIn.mockResolvedValue("http://localhost:3000/sign-in?error=EmailSignin");
    expect(await sendSignInLink(idle, form("you@example.com"))).toEqual({
      status: "error",
      message: "We couldn't send the link. Try again.",
    });
  });
});

describe("emailSignIn (/sign-in page)", () => {
  it("US-8 AC4: a failed send shows the sign-in error instead of 'Check your email'", async () => {
    signIn.mockResolvedValue("http://localhost:3000/sign-in?error=EmailSignin");
    await expect(
      emailSignIn(form("you@example.com", "/wishlist")),
    ).rejects.toThrow(
      "REDIRECT /sign-in?error=EmailSignin&callbackUrl=%2Fwishlist",
    );
  });

  it("US-8 AC4: a sent link goes to 'Check your email'", async () => {
    signIn.mockResolvedValue(
      "http://localhost:3000/sign-in?provider=resend&type=email",
    );
    await expect(
      emailSignIn(form("you@example.com", "/wishlist")),
    ).rejects.toThrow("REDIRECT /sign-in?sent=1&callbackUrl=%2Fwishlist");
  });
});

describe("magic-link throttle (#56)", () => {
  it("A07: a throttled dialog request sends nothing but reads as sent", async () => {
    mayEmailLink.mockResolvedValue(false);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const state = await sendSignInLink(idle, form("you@example.com"));
    expect(state).toEqual({ status: "sent", email: "you@example.com" });
    expect(signIn).not.toHaveBeenCalled();
    expect(mayEmailLink).toHaveBeenCalledWith(
      "you@example.com",
      expect.any(Headers),
    );
    expect(warn).toHaveBeenCalledWith("magic link throttled");
    warn.mockRestore();
  });

  it("A07: a throttled /sign-in request goes to the same sent page", async () => {
    mayEmailLink.mockResolvedValue(false);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(emailSignIn(form("you@example.com"))).rejects.toThrow(
      /REDIRECT \/sign-in\?sent=1/,
    );
    expect(signIn).not.toHaveBeenCalled();
  });

  it("an invalid address is rejected before it counts against any limit", async () => {
    await sendSignInLink(idle, form("nope"));
    expect(mayEmailLink).not.toHaveBeenCalled();
  });
});
