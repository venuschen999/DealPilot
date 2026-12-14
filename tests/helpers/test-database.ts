// Integration tests write rows, so they run only against a throwaway local
// database: CI's postgres:16 service or a local Docker one. Never a hosted or
// development database, even if one is configured in the environment.
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isLocalTestDatabase(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const { hostname, pathname } = new URL(url);
    return LOCAL_HOSTS.has(hostname) && /^\/\w+_test$/.test(pathname);
  } catch {
    return false;
  }
}

export const hasTestDatabase = isLocalTestDatabase(process.env.DATABASE_URL);
