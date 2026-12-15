import { beforeEach, describe, expect, it, vi } from "vitest";

const { signIn, cookieSet, redirect } = vi.hoisted(() => ({
  signIn: vi.fn(),
  cookieSet: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT ${url}`);
  }),
}));
vi.mock("@/auth", () => ({ signIn }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: cookieSet }) }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next-auth", () => ({
  AuthError: class AuthError extends Error {
    type = "EmailSignInError";
  },
}));

import { AuthError } from "next-auth";
import { sendSignInLink } from "./actions";

const form = (email: string, callbackUrl = "/results?q=a&save=x") => {
  const data = new FormData();
  data.set("email", email);
  data.set("callbackUrl", callbackUrl);
  return data;
};
const idle = { status: "idle" } as const;

beforeEach(() => {
  signIn.mockReset().mockResolvedValue(undefined);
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
});
