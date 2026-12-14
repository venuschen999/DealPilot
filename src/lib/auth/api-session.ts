import { getSession } from "./session";

// For route handlers: they answer 401 { error } instead of redirecting like
// requireUser(). The id comes from the database session, never the request.
export async function sessionUserId(): Promise<string | null> {
  return (await getSession())?.user?.id ?? null;
}
