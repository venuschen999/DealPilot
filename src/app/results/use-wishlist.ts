"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ScoredListing } from "@/lib/ranking/rank";
import { type Listing, listingSchema } from "@/lib/sources/types";
import { removeFromWishlist, saveToWishlist } from "@/lib/wishlist/client";
import { dropPending } from "./pending-action";

// The banner after a save that was pending through sign-in (DESIGN §4.2).
export type SaveBanner =
  { kind: "saved"; title: string } | { kind: "missing" } | null;

type Options = {
  signedIn: boolean;
  // url → wishlist item id, read on the server for this user (page.tsx).
  initial: Record<string, string>;
  scored: readonly ScoredListing[]; // ranked and over-budget listings
  pendingSave: string | null;
};

// listingSchema drops the ranking fields: the server stores a plain Listing.
const toListing = (l: ScoredListing): Listing => listingSchema.parse(l);

const without = (map: Record<string, string>, key: string) =>
  Object.fromEntries(Object.entries(map).filter(([k]) => k !== key));

export function useWishlist({
  signedIn,
  initial,
  scored,
  pendingSave,
}: Options) {
  // A refresh re-reads the header's wishlist count (DESIGN §2); client state
  // here survives it.
  const { refresh } = useRouter();
  const [saved, setSaved] = useState(initial);
  const [failed, setFailed] = useState<string | null>(null);
  const [signInFor, setSignInFor] = useState<ScoredListing | null>(null);
  const [banner, setBanner] = useState<SaveBanner>(null);

  const save = useCallback(
    async (l: ScoredListing) => {
      setFailed(null);
      setSaved((s) => ({ ...s, [l.url]: "" })); // optimistic, id unknown yet
      const res = await saveToWishlist(toListing(l), l.dealScore);
      if (res.ok) {
        setSaved((s) => ({ ...s, [l.url]: res.id }));
        refresh();
        return true;
      }
      setSaved((s) => without(s, l.url));
      if (res.reason === "signed-out") setSignInFor(l);
      else setFailed(l.id);
      return false;
    },
    [refresh],
  );

  const remove = useCallback(
    async (l: ScoredListing, id: string) => {
      setFailed(null);
      setSaved((s) => without(s, l.url));
      if (await removeFromWishlist(id)) return refresh();
      setSaved((s) => ({ ...s, [l.url]: id }));
      setFailed(l.id);
    },
    [refresh],
  );

  const toggle = (l: ScoredListing) => {
    if (!signedIn) return setSignInFor(l);
    const id = saved[l.url];
    // "" is a save still in flight; a second tap waits for it.
    if (id === "") return;
    if (id === undefined) void save(l);
    else void remove(l, id);
  };

  usePendingSave({ signedIn, scored, pendingSave, save, setBanner });

  return {
    isSaved: (l: Listing) => l.url in saved,
    failedId: failed,
    toggle,
    signInFor,
    closeSignIn: () => setSignInFor(null),
    banner,
    dismissBanner: () => setBanner(null),
  };
}

// save=<id> runs once when the listings first load (US-7 AC1), then leaves
// the URL so a reload doesn't repeat it.
function usePendingSave({
  signedIn,
  scored,
  pendingSave,
  save,
  setBanner,
}: Pick<Options, "signedIn" | "scored" | "pendingSave"> & {
  save: (l: ScoredListing) => Promise<boolean>;
  setBanner: (b: SaveBanner) => void;
}) {
  const ran = useRef(false);
  useEffect(() => {
    if (!pendingSave || ran.current) return;
    ran.current = true;
    dropPending("save");
    if (!signedIn) return;
    const listing = scored.find((l) => l.id === pendingSave);
    if (!listing) return setBanner({ kind: "missing" });
    void save(listing).then((ok) => {
      if (ok) setBanner({ kind: "saved", title: listing.title });
    });
  }, [pendingSave, signedIn, scored, save, setBanner]);
}
