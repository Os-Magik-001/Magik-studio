"use client";

import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui";
import { PageGlyph } from "@/components/analytics/figures";
import type { Kind } from "@/lib/analytics/types";

// A client's or a page's own picture, with the mark of where it is (`kind`); initials when there
// is no picture.
// `ring`: circled the way Instagram circles an account. `mark`: drawn instead of the initials.
export function PageFace({ src, name, kind, size = 32, ring, mark }: { src: string | null; name: string; kind?: Kind; size?: number; ring?: "live" | "off"; mark?: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  const gap = ring ? Math.max(2, Math.round(size * 0.045)) : 0;
  const inner = size - gap * 4;
  return (
    <span aria-hidden className="relative inline-flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, ...(ring ? { background: ring === "live" ? "conic-gradient(from 210deg, #feda75, #fa7e1e, #d62976, #962fbf, #4f5bd5, #962fbf, #d62976, #feda75)" : "rgba(255,255,255,0.16)" } : {}) }}>
      <span className="flex items-center justify-center overflow-hidden rounded-full bg-[var(--face,#1d1d20)]" style={{ width: ring ? inner + gap * 2 : size, height: ring ? inner + gap * 2 : size }}>
        {src && failed !== src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={(el) => {
              if (el?.complete && el.naturalWidth === 0) setFailed(src);
            }}
            src={src}
            alt=""
            referrerPolicy="no-referrer"
            className="rounded-full object-cover"
            style={{ width: inner, height: inner }}
            onError={() => setFailed(src)}
          />
        ) : mark ? (
          <span className="flex items-center justify-center [&>*]:h-full [&>*]:w-full" style={{ width: inner * 0.62, height: inner * 0.62 }}>
            {mark}
          </span>
        ) : (
          <Avatar name={name} size={inner} />
        )}
      </span>
      {kind && (
        <span className="absolute -right-0.5 -bottom-0.5 flex rounded-[6px] ring-2 ring-[var(--chart-gap,#26262a)]">
          <PageGlyph kind={kind} size={Math.max(13, Math.round(size * 0.42))} />
        </span>
      )}
    </span>
  );
}
