import type { CSSProperties } from "react";
import { cx } from "@/components/ui";

// Stars of glass, filled to a value (4.3 fills a third of the last one). No hooks.
const PATH = "M12 1.9c.5 0 .94.29 1.15.74l2.5 5.2 5.72.77c1.05.14 1.47 1.43.71 2.17l-4.17 4 1.02 5.68c.19 1.04-.9 1.84-1.84 1.34L12 19.03l-5.09 2.77c-.94.5-2.03-.3-1.84-1.34l1.02-5.68-4.17-4c-.76-.74-.34-2.03.71-2.17l5.72-.77 2.5-5.2c.21-.45.65-.74 1.15-.74Z";

export function StarShape({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} style={style}>
      <path d={PATH} fill="currentColor" />
    </svg>
  );
}

export function Stars({ value, label, size = 18, className }: { value: number; label: string; size?: number; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cx("inline-flex shrink-0 gap-[2px]", className)}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="relative text-white/[0.16]" style={{ width: size, height: size }}>
          <StarShape className="absolute inset-0 h-full w-full" />
          <span className="absolute inset-y-0 left-0 overflow-hidden text-accent" style={{ width: `${Math.max(0, Math.min(1, value - i)) * 100}%` }}>
            <StarShape style={{ width: size, height: size }} />
          </span>
        </span>
      ))}
    </span>
  );
}
