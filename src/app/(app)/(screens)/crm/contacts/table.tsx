"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Badge, EmptyState, Input, cx } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { useT } from "@/components/i18n";
import { STAGES, stageName } from "@/lib/crm/types";

export type ContactLine = { id: string; name: string; business: string | null; email: string | null; phone: string | null; stage: string; owner: string | null; mine: boolean; followUpAt: string | null; lastContactAt: string | null; source: string; createdAt: string };

const TONE: Record<string, "accent" | "warning" | "success" | "neutral"> = { new: "accent", contacted: "warning", call_booked: "warning", quote: "warning", won: "success", lost: "neutral", unqualified: "neutral" };

// The contacts, searched as you type and narrowed by stage and by owner.
export function ContactTable({ lines }: { lines: ContactLine[] }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("all");
  const [who, setWho] = useState<"mine" | "all">("all");
  const shown = useMemo(() => {
    const words = query.toLowerCase().trim();
    return lines.filter((l) => (stage === "all" || l.stage === stage) && (who === "all" || l.mine) && (!words || `${l.name} ${l.business ?? ""} ${l.email ?? ""} ${l.phone ?? ""}`.toLowerCase().includes(words)));
  }, [lines, query, stage, who]);
  const chip = (on: boolean) => cx("inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap", on ? "bg-white/[0.16] text-ink" : "bg-white/[0.06] text-ink-2 hover:bg-white/[0.11]");
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Search a name, a business, a number", "Chercher un nom, une entreprise, un numéro")} aria-label={t("Search contacts", "Chercher des contacts")} className="h-9 w-[260px]! text-[13px]" />
        <button type="button" className={chip(stage === "all")} onClick={() => setStage("all")}>
          {t("All", "Tous")} <span className="text-muted tabular-nums">{lines.length}</span>
        </button>
        {STAGES.map((s) => (
          <button key={s.id} type="button" className={chip(stage === s.id)} onClick={() => setStage(s.id)}>
            {t(s.name)} <span className="text-muted tabular-nums">{lines.filter((l) => l.stage === s.id).length}</span>
          </button>
        ))}
        <span className="flex-1" />
        <button type="button" className={chip(who === "mine")} onClick={() => setWho(who === "mine" ? "all" : "mine")} aria-pressed={who === "mine"}>
          {t("Only mine", "Les miens seulement")}
        </button>
      </div>
      {!shown.length ? (
        <EmptyState title={lines.length ? t("Nobody matches", "Aucun résultat") : t("No contacts yet", "Aucun contact pour l'instant")}>{lines.length ? t("Try another search or stage.", "Essayez une autre recherche ou étape.") : t("Add one, or share your booking link: people who book show up here.", "Ajoutez-en un, ou partagez votre lien de réservation : ceux qui réservent s'affichent ici.")}</EmptyState>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.slice(0, 300).map((l) => (
            <li key={l.id}>
              <Link href={`/crm/contacts/${l.id}`} className="frost flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-[16px] px-4 py-3">
                <div className="min-w-0 flex-1 basis-[220px]">
                  <p className="truncate text-[14.5px] font-semibold text-ink">
                    {l.name} {l.business && l.business !== l.name && <span className="font-normal text-muted">· {l.business}</span>}
                  </p>
                  <p className="truncate text-[12.5px] text-muted">{[l.phone, l.email, l.source].filter(Boolean).join(" · ")}</p>
                </div>
                {l.followUpAt && (
                  <span className="text-[12.5px] text-ink-2">
                    {t("Call", "Appeler")} <LocalDate value={l.followUpAt} preset="short" />
                  </span>
                )}
                <span className="w-[110px] truncate text-[12.5px] text-muted">{l.owner ?? t("Nobody yet", "Personne encore")}</span>
                <Badge tone={TONE[l.stage] ?? "neutral"}>{t(stageName(l.stage))}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
