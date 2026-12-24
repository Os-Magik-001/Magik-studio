"use client";

import type { ReactNode } from "react";
import { ChartNoAxesColumn } from "lucide-react";
import { useT } from "@/components/i18n";

// In place of numbers when there are none: a page that isn't connected never shows made-up ones.
export function NoStats({ title, children, action }: { title?: string; children?: ReactNode; action?: ReactNode }) {
  const t = useT();
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-white/[0.08] text-ink-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),inset_0_0_0_0.5px_rgba(255,255,255,0.12)]">
        <ChartNoAxesColumn size={26} aria-hidden />
      </span>
      <p className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-ink">{title ?? t("No stats", "Aucune statistique")}</p>
      {children && <p className="mt-1 max-w-md text-balance text-[14.5px] text-ink-2">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
