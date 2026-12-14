import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

describe("next.config headers (#27 AC1)", () => {
  it("#27 AC1: applies the CSP and X-Frame-Options to every path", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    const all = rules.find((r) => r.source === "/:path*");
    const keys = all?.headers.map((h) => h.key) ?? [];
    expect(keys).toContain("Content-Security-Policy");
    expect(keys).toContain("X-Frame-Options");
  });
});
