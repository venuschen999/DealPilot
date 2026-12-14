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
