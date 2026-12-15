// Security headers for every response (#27, OWASP A05). Pure, so next.config
// stays declarative and the policy is unit-tested.
//
// The CSP is static, not nonce-based: nonces need every page rendered per
// request, which cacheComponents/partial prerendering rule out (Next 16 CSP
// guide, "Without Nonces"). So inline scripts are allowed; XSS defence rests
// on React escaping, no dangerouslySetInnerHTML and Zod at every boundary.

type Options = { dev: boolean };

export function contentSecurityPolicy({ dev }: Options): string {
  const directives: [string, ...string[]][] = [
    ["default-src", "'self'"],
    [
      "script-src",
      "'self'",
      "'unsafe-inline'",
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    ["style-src", "'self'", "'unsafe-inline'"],
    // Listing images come from arbitrary provider hosts; listingSchema
    // already requires https.
    ["img-src", "'self'", "data:", "blob:", "https:"],
    ["font-src", "'self'"], // next/font self-hosts Inter and Space Grotesk
    ["connect-src", "'self'", ...(dev ? ["ws:"] : [])], // dev: HMR socket
    ["object-src", "'none'"],
    ["base-uri", "'self'"],
    // Chrome checks form-action on the redirect after the Google sign-in post.
    ["form-action", "'self'", "https://accounts.google.com"],
    ["frame-ancestors", "'none'"],
    ...(dev ? [] : [["upgrade-insecure-requests"] as [string]]),
  ];
  return directives.map((d) => d.join(" ")).join("; ");
}

export function securityHeaders({
  dev,
}: Options): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy({ dev }) },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=()",
    },
    // localhost is plain http, so HSTS is production only.
    ...(dev
      ? []
      : [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
        ]),
  ];
}
