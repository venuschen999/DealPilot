import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { searchResponseSchema } from "../../src/lib/search/response";

// The browser's POST /api/search is answered here with the recorded fixture,
// so no test reaches the shopping provider. Nothing in the app knows about it:
// the production build never serves sample listings.
const FIXTURE_PATH = path.join(
  __dirname,
  "../../tests/fixtures/search/headphones-results.json",
);
const fixtureBody = readFileSync(FIXTURE_PATH, "utf8");

// Fail fast if the recorded body drifts from the contract the app parses
// (#14 route: listings, failedSources, cached).
const fixture: unknown = JSON.parse(fixtureBody);
searchResponseSchema.parse(fixture);
if (
  typeof fixture !== "object" ||
  fixture === null ||
  typeof (fixture as { cached?: unknown }).cached !== "boolean"
) {
  throw new Error(`${FIXTURE_PATH}: missing boolean "cached" (#14 contract)`);
}

export type ApiLog = {
  searchCalls: number;
  weightSaves: number;
  flagReports: number;
  unexpected: string[];
};

// Real app routes the browser may reach: Auth.js sign-in/session, the
// saved-weights route (#21) and wrong-match reports (#22), which must hit the
// server and its database.
function passesThrough(method: string, pathname: string): boolean {
  if (pathname.startsWith("/api/auth/")) return true;
  if (pathname === "/api/me/weights") return method === "PATCH";
  return pathname === "/api/flags" && method === "POST";
}

export async function mockSearchApi(page: Page): Promise<ApiLog> {
  const log: ApiLog = {
    searchCalls: 0,
    weightSaves: 0,
    flagReports: 0,
    unexpected: [],
  };
  // Any other API call fails loudly, so a test can never reach a live provider.
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const { pathname } = new URL(req.url());
    if (pathname === "/api/search" && req.method() === "POST") {
      log.searchCalls += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: fixtureBody,
      });
      return;
    }
    if (passesThrough(req.method(), pathname)) {
      if (pathname === "/api/me/weights") log.weightSaves += 1;
      if (pathname === "/api/flags") log.flagReports += 1;
      await route.fallback();
      return;
    }
    log.unexpected.push(`${req.method()} ${pathname}`);
    await route.abort();
  });
  return log;
}
