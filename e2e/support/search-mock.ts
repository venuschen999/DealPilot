import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page, Route } from "@playwright/test";
import { searchResponseSchema } from "../../src/lib/search/response";
import {
  type Answer,
  answerExplain,
  answerExtract,
  extractFields,
} from "./worker-routes";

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
  // The exact `queries` array of each POST /api/search, in order (#16, #22).
  searchQueries: string[][];
  extractCalls: number;
  // The text fields the Search page sent to POST /api/extract.
  extractFields: Record<string, string>[];
  weightSaves: number;
  flagReports: number;
  wishlistCalls: number;
  explainCalls: number;
  // The status and source of each POST /api/explain answer.
  explainAnswers: { status: number; source: unknown }[];
  unexpected: string[];
};

// Real app routes the browser may reach, which must hit the server and its
// database: Auth.js, saved weights (#21), wrong-match reports (#22) and the
// wishlist (#20).
function passesThrough(method: string, pathname: string): boolean {
  if (pathname.startsWith("/api/auth/")) return true;
  if (pathname === "/api/me/weights") return method === "PATCH";
  if (pathname === "/api/flags") return method === "POST";
  if (pathname === "/api/wishlist") return method === "POST";
  return pathname.startsWith("/api/wishlist/") && method === "DELETE";
}

function count(log: ApiLog, pathname: string) {
  if (pathname === "/api/me/weights") log.weightSaves += 1;
  if (pathname === "/api/flags") log.flagReports += 1;
  if (pathname.startsWith("/api/wishlist")) log.wishlistCalls += 1;
}

function queriesOf(body: unknown): string[] {
  const queries = (body as { queries?: unknown } | null)?.queries;
  if (!Array.isArray(queries) || !queries.every((q) => typeof q === "string")) {
    throw new Error("POST /api/search without a queries array");
  }
  return queries;
}

const fulfil = (route: Route, answer: Answer) =>
  route.fulfill({
    status: answer.status,
    contentType: "application/json",
    body: answer.body,
  });

export async function mockSearchApi(page: Page): Promise<ApiLog> {
  const log: ApiLog = {
    searchCalls: 0,
    searchQueries: [],
    extractCalls: 0,
    extractFields: [],
    weightSaves: 0,
    flagReports: 0,
    wishlistCalls: 0,
    explainCalls: 0,
    explainAnswers: [],
    unexpected: [],
  };
  // Any other API call fails loudly, so a test can never reach a live provider.
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const { pathname } = new URL(req.url());
    if (pathname === "/api/search" && req.method() === "POST") {
      log.searchCalls += 1;
      log.searchQueries.push(queriesOf(req.postDataJSON()));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: fixtureBody,
      });
      return;
    }
    if (pathname === "/api/extract" && req.method() === "POST") {
      log.extractCalls += 1;
      log.extractFields.push(await extractFields(req));
      await fulfil(route, await answerExtract(req));
      return;
    }
    if (pathname === "/api/explain" && req.method() === "POST") {
      log.explainCalls += 1;
      const answer = await answerExplain(req);
      const json: unknown = JSON.parse(answer.body);
      log.explainAnswers.push({
        status: answer.status,
        source: (json as { source?: unknown } | null)?.source,
      });
      await fulfil(route, answer);
      return;
    }
    if (passesThrough(req.method(), pathname)) {
      count(log, pathname);
      await route.fallback();
      return;
    }
    log.unexpected.push(`${req.method()} ${pathname}`);
    await route.abort();
  });
  return log;
}
