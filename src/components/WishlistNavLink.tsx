"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HeartIcon } from "./icons";

// DESIGN §2 / §4.6: "♥ Wishlist (n)", filled once anything is saved. A null
// count means the lookup failed, so the link stays without a number.
export function WishlistNavLink({ count }: { count: number | null }) {
  const active = usePathname().startsWith("/wishlist");
  return (
    <Link
      href="/wishlist"
      aria-current={active ? "page" : undefined}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium ${
        active ? "bg-primary-soft text-primary" : "text-ink-3 hover:text-ink"
      }`}
    >
      <HeartIcon className="size-4 text-heart" filled={(count ?? 0) > 0} />
      {count === null ? "Wishlist" : `Wishlist (${count})`}
    </Link>
  );
}
