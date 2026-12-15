import { createHash, randomBytes, randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import type { Page } from "@playwright/test";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// Signed-in specs write users, sessions and weights, so they only ever run
// against a throwaway local database whose name ends in _test (same rule as
// the Vitest database suites). `next start` reads the same DATABASE_URL.
export function testDatabaseUrl(): string | null {
  const raw = process.env.DATABASE_URL;
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const local = LOCAL_HOSTS.has(url.hostname);
    return local && url.pathname.endsWith("_test") ? raw : null;
  } catch {
    return null;
  }
}

export function testDb(url: string): PrismaClient {
  return new PrismaClient({ datasourceUrl: url });
}

// A unique address per test run, on a reserved domain that never receives mail.
export function testEmail(): string {
  return `e2e-${randomUUID()}@example.test`;
}

const START = "/compare";

// The magic-link email is the one step a production build can't make
// deterministic (it goes through Resend). This stands in for it: store the
// hashed token exactly as Auth.js's send-token step does, then open the link
// the email would carry. Auth.js's own callback consumes the token, creates
// the user and session row, and sets the HttpOnly session cookie. callbackUrl
// is where the link returns to, e.g. the sign-in dialog's own (save=<id>).
export async function signInWithMagicLink(
  page: Page,
  db: PrismaClient,
  email: string,
  callbackUrl = "/",
): Promise<void> {
  const target = new URL(callbackUrl, "http://e2e.invalid").pathname;
  if (target === START || target === "/sign-in") {
    throw new Error(`callbackUrl must not be ${START} or /sign-in`);
  }
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET must match the E2E server's");
  const token = randomBytes(32).toString("hex");
  await db.verificationToken.create({
    data: {
      identifier: email,
      token: createHash("sha256").update(`${token}${secret}`).digest("hex"),
      expires: new Date(Date.now() + 10 * 60_000),
    },
  });
  const link = `/api/auth/callback/resend?${new URLSearchParams({
    token,
    email,
    callbackUrl,
  })}`;
  // Start away from the target and /sign-in so the wait below only matches
  // the page the callback redirects to.
  await page.goto(START);
  // evaluate, not goto: the link is a credential and goto's step title (and
  // any error message) would print it into the report.
  try {
    await Promise.all([
      page.waitForURL(
        (url) => url.pathname === target || url.pathname === "/sign-in",
      ),
      page.evaluate((href) => window.location.assign(href), link),
    ]);
  } catch {
    // Playwright's own message would name the URL it stopped on, which may
    // still be the link with its token.
    throw new Error("sign-in callback did not redirect");
  }
  // Landing on the callback means signed in; Auth.js sends a bad or spent token to
  // /sign-in?error=…, which fails here fast and without the token in the URL.
  const { pathname, searchParams } = new URL(page.url());
  if (pathname !== target) {
    throw new Error(`sign-in failed: ${searchParams.get("error") ?? pathname}`);
  }
}

// Removes the user and, by cascade, its sessions, accounts and history.
export async function deleteTestUser(
  db: PrismaClient,
  email: string,
): Promise<void> {
  await db.user.deleteMany({ where: { email } });
  await db.verificationToken.deleteMany({ where: { identifier: email } });
}
