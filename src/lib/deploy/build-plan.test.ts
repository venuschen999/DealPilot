import { describe, expect, it } from "vitest";
import { normalizeDbHost, planVercelBuild } from "./build-plan.mjs";

// Placeholder URLs only: these hosts and passwords do not exist.
const PROD_POOLED =
  "postgresql://app:pw@ep-prod-123-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require";
const PROD_DIRECT =
  "postgresql://app:pw@ep-prod-123.us-east-2.aws.neon.tech/neondb?sslmode=require";
const PREVIEW_POOLED =
  "postgresql://app:pw@ep-preview-456-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require";
const PREVIEW_DIRECT =
  "postgresql://app:pw@ep-preview-456.us-east-2.aws.neon.tech/neondb?sslmode=require";
const PROD_HOST = "ep-prod-123.us-east-2.aws.neon.tech";

const production = {
  VERCEL_ENV: "production",
  VERCEL_GIT_COMMIT_REF: "main",
  DATABASE_URL: PROD_POOLED,
  DATABASE_URL_UNPOOLED: PROD_DIRECT,
  DEALPILOT_PRODUCTION_DB_HOST: PROD_HOST,
};

const preview = {
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "feat/11-deployment",
  DATABASE_URL: PREVIEW_POOLED,
  DATABASE_URL_UNPOOLED: PREVIEW_DIRECT,
  DEALPILOT_PRODUCTION_DB_HOST: PROD_HOST,
};

function expectError(plan: ReturnType<typeof planVercelBuild>, text: RegExp) {
  expect(plan.ok).toBe(false);
  if (!plan.ok) expect(plan.error).toMatch(text);
}

describe("normalizeDbHost", () => {
  it("strips Neon's -pooler suffix so pooled and direct hosts compare equal", () => {
    expect(normalizeDbHost(PROD_POOLED)).toBe(PROD_HOST);
    expect(normalizeDbHost(PROD_DIRECT)).toBe(PROD_HOST);
  });

  it("accepts a bare host name and lowercases it", () => {
    expect(normalizeDbHost("EP-PROD-123.us-east-2.aws.neon.tech")).toBe(
      PROD_HOST,
    );
  });

  it("returns null for a value that is not a postgres URL or host", () => {
    expect(normalizeDbHost("")).toBeNull();
    expect(normalizeDbHost("not a url")).toBeNull();
    expect(normalizeDbHost("https://example.com")).toBeNull();
  });
});

describe("planVercelBuild: production", () => {
  it("#11 AC2: production from main runs prisma migrate deploy over the direct URL, then builds", () => {
    const plan = planVercelBuild(production);
    expect(plan).toEqual({
      ok: true,
      target: "production",
      steps: [
        {
          kind: "migrate",
          databaseUrl: PROD_DIRECT,
          host: PROD_HOST,
        },
        { kind: "build" },
      ],
    });
  });

  it("#11 AC2: refuses a production build from a branch other than main", () => {
    expectError(
      planVercelBuild({ ...production, VERCEL_GIT_COMMIT_REF: "feat/x" }),
      /only from main/,
    );
  });

  it("#11 AC2: refuses a production build with no git ref (CLI upload)", () => {
    expectError(
      planVercelBuild({ ...production, VERCEL_GIT_COMMIT_REF: undefined }),
      /only from main/,
    );
  });

  it("fails when the direct migration URL is missing", () => {
    expectError(
      planVercelBuild({ ...production, DATABASE_URL_UNPOOLED: undefined }),
      /DATABASE_URL_UNPOOLED/,
    );
  });

  it("fails when the runtime URL is missing", () => {
    expectError(
      planVercelBuild({ ...production, DATABASE_URL: "" }),
      /DATABASE_URL\b/,
    );
  });

  it("fails when the production database is not on the declared production host", () => {
    expectError(
      planVercelBuild({
        ...production,
        DATABASE_URL: PREVIEW_POOLED,
        DATABASE_URL_UNPOOLED: PREVIEW_DIRECT,
      }),
      /DEALPILOT_PRODUCTION_DB_HOST/,
    );
  });

  it("allows production without the host marker (it is a preview guard)", () => {
    const plan = planVercelBuild({
      ...production,
      DEALPILOT_PRODUCTION_DB_HOST: undefined,
    });
    expect(plan.ok).toBe(true);
  });
});

describe("planVercelBuild: preview isolation", () => {
  it("#11 AC1: a preview migrates its own preview database, then builds", () => {
    const plan = planVercelBuild(preview);
    expect(plan).toEqual({
      ok: true,
      target: "preview",
      steps: [
        {
          kind: "migrate",
          databaseUrl: PREVIEW_DIRECT,
          host: "ep-preview-456.us-east-2.aws.neon.tech",
        },
        { kind: "build" },
      ],
    });
  });

  it("refuses when the preview migration URL points at the production host", () => {
    expectError(
      planVercelBuild({ ...preview, DATABASE_URL_UNPOOLED: PROD_DIRECT }),
      /production database/,
    );
  });

  it("refuses when the preview runtime URL points at the production pooler", () => {
    expectError(
      planVercelBuild({ ...preview, DATABASE_URL: PROD_POOLED }),
      /production database/,
    );
  });

  it("fails closed when the production host marker is not set for previews", () => {
    expectError(
      planVercelBuild({ ...preview, DEALPILOT_PRODUCTION_DB_HOST: undefined }),
      /DEALPILOT_PRODUCTION_DB_HOST/,
    );
  });

  it("fails when a preview has no database of its own", () => {
    expectError(
      planVercelBuild({ ...preview, DATABASE_URL_UNPOOLED: undefined }),
      /DATABASE_URL_UNPOOLED/,
    );
  });

  it("rejects a malformed database URL without echoing it", () => {
    const plan = planVercelBuild({
      ...preview,
      DATABASE_URL_UNPOOLED: "secret-value-not-a-url",
    });
    expectError(plan, /DATABASE_URL_UNPOOLED/);
    if (!plan.ok) expect(plan.error).not.toContain("secret-value");
  });
});

describe("planVercelBuild: other environments", () => {
  it("builds without migrating outside Vercel or in vercel dev", () => {
    expect(planVercelBuild({})).toEqual({
      ok: true,
      target: "local",
      steps: [{ kind: "build" }],
    });
    expect(planVercelBuild({ VERCEL_ENV: "development" })).toEqual({
      ok: true,
      target: "local",
      steps: [{ kind: "build" }],
    });
  });

  it("refuses an unknown VERCEL_ENV instead of guessing", () => {
    expectError(planVercelBuild({ VERCEL_ENV: "staging" }), /VERCEL_ENV/);
  });

  it("never includes a password in an error message", () => {
    const plans = [
      planVercelBuild({ ...preview, DATABASE_URL_UNPOOLED: PROD_DIRECT }),
      planVercelBuild({
        ...production,
        DATABASE_URL_UNPOOLED: PREVIEW_DIRECT,
      }),
    ];
    for (const plan of plans) {
      expect(plan.ok).toBe(false);
      if (!plan.ok) expect(plan.error).not.toContain("pw@");
    }
  });
});
