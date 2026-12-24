"use client";

import { UserRound } from "lucide-react";
import { cx } from "@/components/ui";
import { PageGlyph } from "@/components/analytics/figures";

// A contact's face: their initials on a bead of glass, and the page they came from. Someone the
// CRM only knows by their number has no initials.
export function Face({ name, size, origin, ring }: { name: string; size: number; origin?: { platform: "facebook" | "instagram" | null } | null; ring?: boolean }) {
  const letters = /^[+(\d]/.test(name)
    ? ""
    : name
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]!.toUpperCase())
        .join("");
  return (
    <span className={cx("crm-face", ring && "is-ringing")} style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {letters || <UserRound size={size * 0.46} />}
      {origin?.platform && (
        <span className="absolute -right-[6%] -bottom-[4%]">
          <PageGlyph kind={origin.platform} size={Math.max(20, Math.round(size * 0.32))} />
        </span>
      )}
    </span>
  );
}
