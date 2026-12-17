"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Phone } from "lucide-react";
import { Badge, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { LocalDate } from "@/components/local-date";
import { CallPanel, type CallTarget } from "./call-panel";

export type CallItem = CallTarget & { why: "overdue" | "due" | "new"; at: string };

// The day's calls, one after the other: open one, call, say how it went, and it leaves the
// list; the next one is right under it.
export function CallList({ items, inApp }: { items: CallItem[]; inApp: boolean }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const [done, setDone] = useState<string[]>([]);
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((item) => {
        const expanded = open === item.id;
        const finished = done.includes(item.id);
        return (
          <li key={item.id} className={cx("frost rounded-[18px]", finished && "opacity-60")}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1 basis-[200px]">
                <Link href={`/crm/contacts/${item.id}`} className="block truncate text-[14.5px] font-semibold text-ink hover:underline">
                  {item.name}
                </Link>
                <p className="truncate text-[12.5px] text-muted">{[item.business && item.business !== item.name ? item.business : null, item.phone ?? t("No phone number", "Aucun numéro")].filter(Boolean).join(" · ")}</p>
              </div>
              {item.why === "new" ? (
                <Badge tone="accent">{t("New", "Nouveau")}</Badge>
              ) : (
                <span className={cx("text-[12.5px]", item.why === "overdue" ? "font-medium text-danger" : "text-ink-2")}>
                  {item.why === "overdue" ? t("Overdue · ", "En retard · ") : t("Call back · ", "Rappel · ")}
                  <LocalDate value={item.at} preset="short" />
                </span>
              )}
              <button type="button" onClick={() => setOpen(expanded ? null : item.id)} aria-expanded={expanded} className={cx("inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-semibold", expanded ? "bg-white/[0.12] text-ink" : "bg-success text-success-ink hover:brightness-110")}>
                {expanded ? <ChevronDown size={15} aria-hidden /> : <Phone size={15} aria-hidden />} {expanded ? t("Close", "Fermer") : finished ? t("Call again", "Rappeler") : t("Call", "Appeler")}
              </button>
            </div>
            {expanded && (
              <div className="px-3 pb-3">
                <CallPanel target={item} inApp={inApp} onSaved={() => setDone((d) => [...d, item.id])} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
