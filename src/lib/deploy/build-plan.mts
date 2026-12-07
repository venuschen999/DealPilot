// Decides what a Vercel build may do to which database. Pure and free of
// imports so scripts/vercel-build.mjs can load it with Node's type stripping
// (.mts: always an ES module, so Node needs no "type" field to load it).
// Error messages name variables and hosts only, never a URL or password.

export type BuildEnv = Record<string, string | undefined>;

export type BuildStep =
  { kind: "migrate"; databaseUrl: string; host: string } | { kind: "build" };

export type BuildPlan =
  | {
      ok: true;
      target: "production" | "preview" | "local";
      steps: BuildStep[];
    }
  | { ok: false; error: string };

const PRODUCTION_BRANCH = "main";
const HOST_MARKER = "DEALPILOT_PRODUCTION_DB_HOST";

// Neon serves the pooled endpoint on "<endpoint>-pooler.<region>"; strip the
// suffix so the pooled and direct URLs of one database compare equal.
export function normalizeDbHost(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  let host: string;
  if (/^postgres(ql)?:\/\//i.test(trimmed)) {
    try {
      host = new URL(trimmed).hostname;
    } catch {
      return null;
    }
  } else if (/^[a-z0-9.-]+$/i.test(trimmed)) {
    host = trimmed;
  } else {
    return null;
  }
  if (!host) return null;
  const [first, ...rest] = host.toLowerCase().split(".");
  return [first.replace(/-pooler$/, ""), ...rest].join(".");
}

// Connection strings must be URLs: a bare word is never read as a host, so a
// mis-pasted secret is rejected instead of echoed back as a "host".
function urlHost(value: string): string | null {
  return /^postgres(ql)?:\/\//i.test(value.trim())
    ? normalizeDbHost(value)
    : null;
}

type Hosts = { runtime: string; direct: string; directUrl: string };

function readDatabaseHosts(
  env: BuildEnv,
  forbiddenHost: string | null,
): Hosts | string {
  const runtimeUrl = env.DATABASE_URL ?? "";
  const directUrl = env.DATABASE_URL_UNPOOLED ?? "";
  if (!runtimeUrl) return "DATABASE_URL is not set for this environment.";
  if (!directUrl)
    return "DATABASE_URL_UNPOOLED (direct connection for migrations) is not set for this environment.";
  const runtime = urlHost(runtimeUrl);
  if (!runtime) return "DATABASE_URL is not a valid postgresql:// URL.";
  const direct = urlHost(directUrl);
  if (!direct) return "DATABASE_URL_UNPOOLED is not a valid postgresql:// URL.";
  if (forbiddenHost && (runtime === forbiddenHost || direct === forbiddenHost))
    return `Preview is configured with the production database (${forbiddenHost}). Scope DATABASE_URL and DATABASE_URL_UNPOOLED to a preview database.`;
  if (runtime !== direct)
    return `DATABASE_URL (${runtime}) and DATABASE_URL_UNPOOLED (${direct}) point at different databases.`;
  return { runtime, direct, directUrl };
}

function planProduction(env: BuildEnv): BuildPlan {
  if (env.VERCEL_GIT_COMMIT_REF !== PRODUCTION_BRANCH)
    return {
      ok: false,
      error: `Production deploys are allowed only from ${PRODUCTION_BRANCH} (got "${env.VERCEL_GIT_COMMIT_REF ?? "no git ref"}"). Merge a reviewed PR instead.`,
    };
  const hosts = readDatabaseHosts(env, null);
  if (typeof hosts === "string") return { ok: false, error: hosts };
  const marker = normalizeDbHost(env[HOST_MARKER] ?? "");
  if (marker && marker !== hosts.direct)
    return {
      ok: false,
      error: `Production DATABASE_URL_UNPOOLED is on ${hosts.direct}, not ${HOST_MARKER} (${marker}).`,
    };
  return migrateThenBuild("production", hosts);
}

function planPreview(env: BuildEnv): BuildPlan {
  const marker = normalizeDbHost(env[HOST_MARKER] ?? "");
  if (!marker)
    return {
      ok: false,
      error: `${HOST_MARKER} is not set for Preview, so isolation from the production database cannot be checked.`,
    };
  const hosts = readDatabaseHosts(env, marker);
  if (typeof hosts === "string") return { ok: false, error: hosts };
  return migrateThenBuild("preview", hosts);
}

function migrateThenBuild(
  target: "production" | "preview",
  hosts: Hosts,
): BuildPlan {
  return {
    ok: true,
    target,
    steps: [
      { kind: "migrate", databaseUrl: hosts.directUrl, host: hosts.direct },
      { kind: "build" },
    ],
  };
}

export function planVercelBuild(env: BuildEnv): BuildPlan {
  switch (env.VERCEL_ENV) {
    case "production":
      return planProduction(env);
    case "preview":
      return planPreview(env);
    case undefined:
    case "":
    case "development":
      return { ok: true, target: "local", steps: [{ kind: "build" }] };
    default:
      return {
        ok: false,
        error: `Unknown VERCEL_ENV "${env.VERCEL_ENV}"; expected production, preview or development.`,
      };
  }
}
