import { forbidden, redirect } from "next/navigation";
import { getSession } from "./session";
import { safeCallbackUrl } from "./callback-url";

// The real access checks (CLAUDE.md): every protected page, route handler
// and server action calls one of these. proxy.ts is only a fast pre-check.
export async function requireUser(currentPath: string) {
  const session = await getSession();
  if (!session?.user) {
    const callbackUrl = encodeURIComponent(safeCallbackUrl(currentPath));
    redirect(`/sign-in?callbackUrl=${callbackUrl}`);
  }
  return session.user;
}

export async function requireAdmin(currentPath: string) {
  const user = await requireUser(currentPath);
  if (user.role !== "ADMIN") forbidden();
  return user;
}

// Route handlers answer JSON, so a guest gets null (→ 401) instead of the
// sign-in redirect that pages use. The user id comes only from the session.
export async function requireUserForApi() {
  const session = await getSession();
  return session?.user?.id ? session.user : null;
}

type AdminCheck =
  | { ok: true; user: Awaited<ReturnType<typeof requireUserForApi>> & {} }
  | { ok: false; response: Response };

// Admin route handlers (US-9 AC1): 401 for a guest, 403 for anyone whose
// session role is not ADMIN. The role is read only from the server session.
export async function requireAdminForApi(): Promise<AdminCheck> {
  const user = await requireUserForApi();
  if (!user) return deny(401, "Sign in as an admin");
  if (user.role !== "ADMIN") return deny(403, "Admins only");
  return { ok: true, user };
}

const deny = (status: number, error: string): AdminCheck => ({
  ok: false,
  response: Response.json({ error }, { status }),
});
