import { beforeEach, describe, expect, it, vi } from "vitest";

const { authPost, authGet, mayEmailLink } = vi.hoisted(() => ({
  authPost: vi.fn(async () => new Response("auth.js", { status: 200 })),
  authGet: vi.fn(async () => new Response("get")),
  mayEmailLink: vi.fn(),
}));
vi.mock("@/auth", () => ({ handlers: { GET: authGet, POST: authPost } }));
vi.mock("@/lib/auth/link-throttle", () => ({ mayEmailLink }));

import { GET, POST } from "./route";

function post(path: string, email = "you@example.com") {
  const body = new URLSearchParams({ email, csrfToken: "t" });
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
}

beforeEach(() => {
  authPost.mockClear();
  mayEmailLink.mockReset().mockResolvedValue(true);
});

describe("/api/auth throttle (#56)", () => {
  it("A07: an allowed email sign-in goes to Auth.js with its body intact", async () => {
    const res = await POST(post("/api/auth/signin/resend"));
    expect(await res.text()).toBe("auth.js");
    expect(mayEmailLink).toHaveBeenCalledWith(
      "you@example.com",
      expect.any(Headers),
    );
    const [forwarded] = authPost.mock.calls[0] as unknown as [Request];
    expect((await forwarded.formData()).get("email")).toBe("you@example.com");
  });

  it("A07: a throttled email sign-in gets the verify-request redirect, no email", async () => {
    mayEmailLink.mockResolvedValue(false);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await POST(post("/api/auth/signin/resend"));
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      // Same first hop as a real send (@auth/core send-token), so the
      // redirect chain doesn't reveal a throttle.
      "http://localhost/api/auth/verify-request?provider=resend&type=email",
    );
    expect(authPost).not.toHaveBeenCalled();
  });

  it("other Auth.js POSTs and GETs pass straight through", async () => {
    await POST(post("/api/auth/signout"));
    expect(mayEmailLink).not.toHaveBeenCalled();
    expect(authPost).toHaveBeenCalledOnce();
    expect(GET).toBe(authGet);
  });
});
