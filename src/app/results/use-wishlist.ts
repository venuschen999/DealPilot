"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ScoredListing } from "@/lib/ranking/rank";
import { type Listing, listingSchema } from "@/lib/sources/types";
import { removeFromWishlist, saveToWishlist } from "@/lib/wishlist/client";
import { announceWishlistChange } from "@/lib/wishlist/count-events";
import { dropPending } from "./pending-action";

// The banner after a save that was pending through sign-in (DESIGN §4.2).
// "missing" also covers a report=, on an empty search (#51).
export type SaveBanner =
  | { kind: "saved"; title: string }
  | { kind: "missing"; action?: "saved" | "reported" }
  | null;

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

// Content, not identity: the same saved map can arrive as a new object.
// Ids count too: a listing deleted and saved again elsewhere has a new id,
// and removing it by the old one would miss it (#68 review).
const mapKey = (map: Record<string, string>) =>
  JSON.stringify(Object.entries(map).sort(([a], [b]) => (a < b ? -1 : 1)));
const urlsOf = (key: string): string[] =>
  (JSON.parse(key) as [string, string][]).map(([url]) => url);

// A new saved map from the server re-seeds the hearts and the counted set,
// as WishlistNavLink's useLiveCount resets on a new server count (#68).
function useSyncedSaved(initial: Record<string, string>) {
  const [saved, setSaved] = useState(initial);
  const key = mapKey(initial);
  const [seededFrom, setSeededFrom] = useState(key);
  if (seededFrom !== key) {
    setSeededFrom(key);
    setSaved(initial);
  }
  const counted = useRef(new Set(urlsOf(key)));
  useEffect(() => {
    counted.current = new Set(urlsOf(key));
  }, [key]);
  return { saved, setSaved, counted };
}

export function useWishlist({
  signedIn,
  initial,
  scored,
  pendingSave,
}: Options) {
  // The header shows the server's count plus what this page announces; that
  // count covers exactly the listings in the server's saved map. Tracking
  // them keeps it right when a save turns out to be a duplicate (#57): one
  // already counted adds nothing, one saved elsewhere since still adds one.
  const { saved, setSaved, counted } = useSyncedSaved(initial);
  // URLs whose DELETE is in flight; taps on them wait (see toggle).
  const [removing, setRemoving] = useState<ReadonlySet<string>>(new Set());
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
        if (!counted.current.has(l.url)) {
          counted.current.add(l.url);
          announceWishlistChange(1);
        }
        return true;
      }
      setSaved((s) => without(s, l.url));
      if (res.reason === "signed-out") setSignInFor(l);
      else setFailed(l.id);
      return false;
    },
    [counted, setSaved],
  );

  const remove = useCallback(
    async (l: ScoredListing, id: string) => {
      setFailed(null);
      setSaved((s) => without(s, l.url));
      setRemoving((r) => new Set(r).add(l.url));
      const ok = await removeFromWishlist(id);
      setRemoving((r) => new Set([...r].filter((u) => u !== l.url)));
      if (ok) {
        if (counted.current.delete(l.url)) announceWishlistChange(-1);
        return;
      }
      setSaved((s) => ({ ...s, [l.url]: id }));
      setFailed(l.id);
    },
    [counted, setSaved],
  );

  const toggle = (l: ScoredListing) => {
    if (!signedIn) return setSignInFor(l);
    const id = saved[l.url];
    // "" is a save still in flight; a second tap waits for it, and so does a
    // tap during a removal (a save racing the DELETE could end up deleted).
    if (id === "" || removing.has(l.url)) return;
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
