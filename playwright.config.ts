import { defineConfig, devices } from "@playwright/test";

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
      // The server also inherits DATABASE_URL: signed-in specs need it on a
      // local *_test database (see e2e/support/test-auth.ts).
      AUTH_SECRET: process.env.AUTH_SECRET,
    },
  },
});
