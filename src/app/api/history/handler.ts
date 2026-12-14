export type HistoryRow = {
  id: string;
  query: string;
  attributes: unknown;
  createdAt: Date;
};

export type HistoryDeps = {
  // From the server session only; never from the request (CLAUDE.md).
  getUserId: () => Promise<string | null>;
  // Newest first, at most 10 (src/lib/db/search-history.ts).
  listSearches: (userId: string) => Promise<HistoryRow[]>;
};

const error = (status: number, message: string) =>
  Response.json({ error: message }, { status });

// #21 AC2: the signed-in shopper's last 10 searches. The request carries no
// input: whose history is read comes only from the session.
export async function handleGetHistory(
  _request: Request,
  deps: HistoryDeps,
): Promise<Response> {
  const userId = await deps.getUserId();
  if (!userId) return error(401, "Sign in to see your search history");

  try {
    const rows = await deps.listSearches(userId);
    return Response.json({
      searches: rows.map(({ id, query, attributes, createdAt }) => ({
        id,
        query,
        attributes,
        createdAt: createdAt.toISOString(),
      })),
    });
  } catch (e) {
    console.warn("reading history failed", e instanceof Error ? e.message : e);
    return error(500, "Could not load your search history");
  }
}
