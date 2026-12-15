import { handlers } from "@/auth";
import { mayEmailLink } from "@/lib/auth/link-throttle";

export const { GET } = handlers;

// The redirect Auth.js answers a real send with (@auth/core send-token); it
// then forwards to pages.verifyRequest. Matching it keeps a throttled
// response identical to a send all the way down the redirect chain.
const VERIFY_REQUEST = "/api/auth/verify-request?provider=resend&type=email";

// #56: Auth.js's own email sign-in endpoint gets the same magic-link
// throttle as the sign-in forms. Over the limit it answers exactly like a
// send, without one. Every other auth request passes straight through.
export async function POST(request: Request): Promise<Response> {
  if (!new URL(request.url).pathname.endsWith("/signin/resend")) {
    return handlers.POST(request as Parameters<typeof handlers.POST>[0]);
  }
  const email = await formEmail(request.clone());
  if (email && !(await mayEmailLink(email, request.headers))) {
    console.warn("magic link throttled");
    return Response.redirect(new URL(VERIFY_REQUEST, request.url), 302);
  }
  return handlers.POST(request as Parameters<typeof handlers.POST>[0]);
}

async function formEmail(request: Request): Promise<string | null> {
  try {
    const value = (await request.formData()).get("email");
    return typeof value === "string" && value.trim() !== ""
      ? value.trim().toLowerCase()
      : null;
  } catch {
    return null;
  }
}
