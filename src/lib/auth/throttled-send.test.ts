import { afterEach, describe, expect, it, vi } from "vitest";
import { withLinkThrottle } from "./throttled-send";

const request = new Request("http://localhost/api/auth/signin/resend", {
  headers: { "x-forwarded-for": "203.0.113.7" },
});
const params = {
  identifier: "you@example.com",
  url: "http://localhost/api/auth/callback/resend?token=t",
  request,
};

afterEach(() => vi.restoreAllMocks());

describe("withLinkThrottle (#56)", () => {
  it("A07: an allowed request sends the link Auth.js asked for", async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const mayEmailLink = vi.fn().mockResolvedValue(true);
    await withLinkThrottle(send, mayEmailLink)(params);
    expect(mayEmailLink).toHaveBeenCalledWith(
      "you@example.com",
      request.headers,
    );
    expect(send).toHaveBeenCalledWith({
      to: "you@example.com",
      url: params.url,
    });
  });

  it("A07: over the limit nothing is sent, nothing is thrown, a warning is logged", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const send = vi.fn();
    const mayEmailLink = vi.fn().mockResolvedValue(false);
    await expect(
      withLinkThrottle(send, mayEmailLink)(params),
    ).resolves.toBeUndefined();
    expect(send).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith("magic link throttled");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("you@example.com");
  });

  it("a failing send still surfaces to Auth.js", async () => {
    const send = vi.fn().mockRejectedValue(new Error("resend down"));
    await expect(
      withLinkThrottle(send, vi.fn().mockResolvedValue(true))(params),
    ).rejects.toThrow("resend down");
  });
});
