// Browser side of /api/wishlist (#20). The server decides whose wishlist it
// is from the session; nothing here sends a user id.
import { z } from "zod";
import type { Listing } from "../sources/types";

type Opts = { fetchImpl?: typeof fetch };

export type SaveResult =
  // created is false when the listing was already saved (200, not 201).
  | { ok: true; id: string; created: boolean }
  | { ok: false; reason: "signed-out" | "failed" };

const savedSchema = z.object({ id: z.string().min(1) });

export async function saveToWishlist(
  listing: Listing,
  dealScore: number,
  { fetchImpl = fetch }: Opts = {},
): Promise<SaveResult> {
  try {
    const res = await fetchImpl("/api/wishlist", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ listing, dealScore }),
    });
    if (res.status === 401) return { ok: false, reason: "signed-out" };
    if (!res.ok) return { ok: false, reason: "failed" };
    const parsed = savedSchema.safeParse(await res.json());
    return parsed.success
      ? { ok: true, id: parsed.data.id, created: res.status === 201 }
      : { ok: false, reason: "failed" };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

// A 404 means it's already gone, which is what the shopper wanted.
export async function removeFromWishlist(
  id: string,
  { fetchImpl = fetch }: Opts = {},
): Promise<boolean> {
  try {
    const res = await fetchImpl(`/api/wishlist/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}
