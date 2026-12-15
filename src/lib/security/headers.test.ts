import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "./headers";

const directives = (csp: string) =>
  new Map(
    csp
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => {
        const [name, ...values] = d.split(/\s+/);
        return [name, values] as const;
      }),
  );

const header = (dev: boolean, key: string) =>
  securityHeaders({ dev }).find((h) => h.key === key)?.value;

describe("contentSecurityPolicy (#27 AC1)", () => {
  const prod = directives(contentSecurityPolicy({ dev: false }));
  const dev = directives(contentSecurityPolicy({ dev: true }));

  it("#27 AC1: defaults to same origin and blocks plugins, base hijacking and framing", () => {
    expect(prod.get("default-src")).toEqual(["'self'"]);
    expect(prod.get("object-src")).toEqual(["'none'"]);
    expect(prod.get("base-uri")).toEqual(["'self'"]);
    expect(prod.get("frame-ancestors")).toEqual(["'none'"]);
    expect(prod.get("font-src")).toEqual(["'self'"]);
    expect(prod.get("connect-src")).toEqual(["'self'"]);
  });

  it("#27 AC1: scripts only from this site; eval only in development", () => {
    expect(prod.get("script-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(dev.get("script-src")).toContain("'unsafe-eval'");
    expect(dev.get("connect-src")).toContain("ws:");
  });

  it("#27 AC1: listing images load from any https host, never http", () => {
    expect(prod.get("img-src")).toEqual(["'self'", "data:", "blob:", "https:"]);
  });

  it("#27 AC1: forms post only here or to Google sign-in", () => {
    expect(prod.get("form-action")).toEqual([
      "'self'",
      "https://accounts.google.com",
    ]);
  });

  it("#27 AC1: upgrades insecure requests in production only", () => {
    expect(prod.has("upgrade-insecure-requests")).toBe(true);
    expect(dev.has("upgrade-insecure-requests")).toBe(false);
  });

  it("is one line (a header value cannot hold newlines)", () => {
    expect(contentSecurityPolicy({ dev: false })).not.toMatch(/\n/);
  });
});

describe("securityHeaders (#27 AC1)", () => {
  it("#27 AC1: sends the CSP and X-Frame-Options DENY", () => {
    expect(header(false, "Content-Security-Policy")).toBe(
      contentSecurityPolicy({ dev: false }),
    );
    expect(header(false, "X-Frame-Options")).toBe("DENY");
  });

  it("#27: adds nosniff, a referrer policy and a permissions policy", () => {
    expect(header(false, "X-Content-Type-Options")).toBe("nosniff");
    expect(header(false, "Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(header(false, "Permissions-Policy")).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
  });

  it("#27: HSTS only in production (localhost is plain http)", () => {
    expect(header(false, "Strict-Transport-Security")).toBe(
      "max-age=63072000; includeSubDomains",
    );
    expect(header(true, "Strict-Transport-Security")).toBeUndefined();
  });
});
