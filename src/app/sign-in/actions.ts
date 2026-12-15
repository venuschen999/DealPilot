"use server";

import { AuthError } from "next-auth";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { safeCallbackUrl } from "@/lib/auth/callback-url";
import { mayEmailLink } from "@/lib/auth/link-throttle";
import { emailSignInSchema, SIGN_IN_EMAIL_COOKIE } from "./sign-in-view";

const signInUrl = (query: string, callbackUrl: string) =>
  `/sign-in?${query}&callbackUrl=${encodeURIComponent(callbackUrl)}`;

function errorCode(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try {
    return new URL(url, "http://localhost").searchParams.get("error");
  } catch {
    return null;
  }
}

// Returns the Auth.js error code, or null once the link is on its way. A
// failed sendVerificationRequest is logged by Auth.js and comes back as its
// error page URL (pages.error) rather than a throw.
async function sendLink(email: string, callbackUrl: string) {
  try {
    const next = await signIn("resend", {
      email,
      redirectTo: callbackUrl,
      redirect: false,
    });
    return errorCode(next);
  } catch (error) {
    if (error instanceof AuthError) return error.type;
    throw error;
  }
}

type LinkRequest =
  | { ok: true; email: string; callbackUrl: string }
  | {
      ok: false;
      reason: "invalid" | "auth";
      type?: string;
      callbackUrl: string;
    };

// Validates the address, remembers it for "Check your email" / "Send a new
// link", and asks Auth.js to email the magic link. Never redirects.
async function requestLink(formData: FormData): Promise<LinkRequest> {
  const callbackUrl = safeCallbackUrl(formData.get("callbackUrl"));
  const parsed = emailSignInSchema.safeParse({
    email: formData.get("email"),
    callbackUrl,
  });
  if (!parsed.success) return { ok: false, reason: "invalid", callbackUrl };

  const { email } = parsed.data;
  (await cookies()).set(SIGN_IN_EMAIL_COOKIE, email, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/sign-in",
    maxAge: 24 * 60 * 60,
  });
  // #56: over the limit, nothing is sent but the answer is the same as a
  // send, so it doesn't reveal which addresses are being targeted.
  if (!(await mayEmailLink(email, await headers()))) {
    console.warn("magic link throttled");
    return { ok: true, email, callbackUrl };
  }
  const type = await sendLink(email, callbackUrl);
  if (type) return { ok: false, reason: "auth", type, callbackUrl };
  return { ok: true, email, callbackUrl };
}

export async function emailSignIn(formData: FormData) {
  const result = await requestLink(formData);
  if (result.ok) redirect(signInUrl("sent=1", result.callbackUrl));
  const code = result.reason === "invalid" ? "EmailInvalid" : result.type;
  redirect(signInUrl(`error=${code}`, result.callbackUrl));
}

export type LinkState =
  | { status: "idle" }
  | { status: "sent"; email: string }
  | { status: "error"; message: string };

// The in-place sign-in dialog (#46): the shopper stays on the page and the
// dialog shows "Check your email" instead of leaving for /sign-in.
export async function sendSignInLink(
  _prev: LinkState,
  formData: FormData,
): Promise<LinkState> {
  const result = await requestLink(formData);
  if (result.ok) return { status: "sent", email: result.email };
  return {
    status: "error",
    message:
      result.reason === "invalid"
        ? "Enter a valid email address."
        : "We couldn't send the link. Try again.",
  };
}

export async function googleSignIn(formData: FormData) {
  // signIn throws Next's redirect to Google; it must not be caught here.
  await signIn("google", {
    redirectTo: safeCallbackUrl(formData.get("callbackUrl")),
  });
}
