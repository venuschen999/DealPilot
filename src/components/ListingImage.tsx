"use client";

import Image from "next/image";
import { useState } from "react";
import { ImageIcon } from "./icons";

// Provider image hosts are arbitrary, so a broken image falls back to the
// DESIGN §3 placeholder instead of a broken-image icon.
export function ListingImage({
  src,
  alt,
  size = 96,
}: {
  src: string | null;
  alt: string;
  size?: 64 | 80 | 96;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-control bg-row-divider text-ink-3 ${BOX[size]}`}
    >
      {src && !failed ? (
        <Image
          src={src}
          alt={alt}
          width={size}
          height={size}
          unoptimized
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`object-contain ${BOX[size]}`}
        />
      ) : (
        <ImageIcon />
      )}
    </div>
  );
}

// Whole class names, so Tailwind sees them in the source.
const BOX = { 64: "size-16", 80: "size-20", 96: "size-24" } as const;
