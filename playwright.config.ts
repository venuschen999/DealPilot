import { defineConfig, devices } from "@playwright/test";
import { testDatabaseUrl } from "./e2e/support/test-auth";

// E2E runs against a production build (`npm run build` first). The config never
// builds, so a build can never overlap a running server.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;

// Throwaway secret unless one is set. Set here so the test workers (which
// sign in by storing a hashed magic-link token, e2e/support/test-auth.ts) and
// the server share it.
process.env.AUTH_SECRET ??= "e2e-throwaway-secret-not-used-for-real-sessions";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop-1440",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1000 },
      },
    },
    {
      // DESIGN.md: every page works at 390 px wide. Viewport check only:
      // desktop Chromium, no touch or isMobile emulation.
      name: "mobile-390",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
      },
    },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      // `next start` off Vercel: Auth.js must be told to trust localhost.
      AUTH_TRUST_HOST: "true",
      AUTH_SECRET: process.env.AUTH_SECRET,
      // Empty, even if the shell or .env has real ones: the server can never
      // reach a live model or shopping provider. The browser's search,
      // extract and explain calls are answered in the test worker anyway
      // (e2e/support/search-mock.ts).
      ANTHROPIC_API_KEY: "",
      SERPAPI_API_KEY: "",
      // No email or Google sign-in from a test run, and the same sign-in
      // page under axe on every machine.
      AUTH_RESEND_KEY: "",
      AUTH_GOOGLE_ID: "",
      AUTH_GOOGLE_SECRET: "",
      // Only ever the checked local *_test database. Set explicitly so the
      // server can't fall back to whatever .env names; without one it gets
      // an address that never connects.
      DATABASE_URL:
        testDatabaseUrl() ?? "postgresql://e2e.invalid:1/no_database_test",
    },
  },
});
