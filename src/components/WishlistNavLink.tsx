"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { onWishlistChange } from "@/lib/wishlist/count-events";
import { HeartIcon } from "./icons";

// DESIGN §2 / §4.6: "♥ Wishlist (n)", filled once anything is saved. A null
// count means the lookup failed, so the link stays without a number.
export function WishlistNavLink({ count }: { count: number | null }) {
  const active = usePathname().startsWith("/wishlist");
  const shown = useLiveCount(count);
  return (
    <Link
      href="/wishlist"
      aria-current={active ? "page" : undefined}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium ${
        active ? "bg-primary-soft text-primary" : "text-ink-3 hover:text-ink"
      }`}
    >
      <HeartIcon className="size-4 text-heart" filled={(shown ?? 0) > 0} />
      {shown === null ? "Wishlist" : `Wishlist (${shown})`}
    </Link>
  );
}

// The server's count plus saves and removals announced since. A new server
// count (any navigation or refresh) already includes them, so it resets.
function useLiveCount(count: number | null): number | null {
  const [state, setState] = useState({ base: count, delta: 0 });
  if (state.base !== count) setState({ base: count, delta: 0 });

  useEffect(
    () =>
      onWishlistChange((d) => setState((s) => ({ ...s, delta: s.delta + d }))),
    [],
  );
  return count === null ? null : Math.max(0, count + state.delta);
}
