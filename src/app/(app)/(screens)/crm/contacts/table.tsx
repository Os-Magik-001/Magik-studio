"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { Input, cx } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { useT } from "@/components/i18n";
import type { Origin } from "@/lib/crm/origin";
import { OPEN, STAGES, stageName, type Stage } from "@/lib/crm/types";
import { Face } from "@/components/crm/face";
import { shownPhone } from "@/components/phone/card-parts";
import { STAGE_TONE } from "@/lib/crm/stage-tone";

export type ContactLine = { id: string; name: string; business: string | null; email: string | null; phone: string | null; stage: string; owner: string | null; mine: boolean; followUpAt: string | null; origin: Origin };

// The contacts, like an iPhone's: a big search field, then everyone in one list, narrowed by
// where they stand.
export function ContactTable({ lines }: { lines: ContactLine[] }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("all");
  const [mine, setMine] = useState(false);
  const [limit, setLimit] = useState(100);
  const shown = useMemo(() => {
    const words = query.toLowerCase().trim();
    // A number is found however it is written.
    const digits = words.replace(/\D/g, "");
    return lines.filter((l) => (stage === "all" || l.stage === stage) && (!mine || l.mine) && (!words || `${l.name} ${l.business ?? ""} ${l.email ?? ""} ${l.phone ?? ""} ${l.origin.detail ?? ""}`.toLowerCase().includes(words) || (digits.length >= 3 && (l.phone ?? "").replace(/\D/g, "").includes(digits))));
  }, [lines, query, stage, mine]);
  const count = (id: string) => lines.filter((l) => l.stage === id).length;
  return (
    <div className="mx-auto w-full max-w-[1080px]">
      <label className="relative block">
        <Search size={21} className="pointer-events-none absolute top-1/2 left-4.5 -translate-y-1/2 text-muted" aria-hidden />
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Name, business or number", "Nom, entreprise ou numéro")} aria-label={t("Search contacts", "Chercher des contacts")} className="h-[54px] rounded-full! pl-12.5! text-[18px]!" />
      </label>
      <div className="-mx-4 mt-3.5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] @min-[60rem]:mx-0 @min-[60rem]:flex-wrap @min-[60rem]:px-0">
        <button type="button" aria-pressed={stage === "all"} className={cx("crm-chip", stage === "all" && "is-on")} onClick={() => setStage("all")}>
          {t("All", "Tous")} <span className="tabular-nums opacity-65">{lines.length}</span>
        </button>
        {STAGES.filter((s) => count(s.id)).map((s) => (
          <button key={s.id} type="button" aria-pressed={stage === s.id} className={cx("crm-chip", stage === s.id && "is-on")} onClick={() => setStage(stage === s.id ? "all" : s.id)}>
            {t(s.name)} <span className="tabular-nums opacity-65">{count(s.id)}</span>
          </button>
        ))}
        <button type="button" aria-pressed={mine} className={cx("crm-chip", mine && "is-on")} onClick={() => setMine(!mine)}>
          {t("Only mine", "Les miens")}
        </button>
      </div>
      {!shown.length ? (
        <div className="lg mt-5 rounded-[30px] px-6 py-16 text-center">
          <p className="text-[24px] font-bold tracking-[-0.025em] text-ink">{lines.length ? t("Nobody matches", "Aucun résultat") : t("No contacts yet", "Aucun contact pour l'instant")}</p>
          <p className="mt-1.5 text-[17px] text-ink-2">{lines.length ? t("Try another search.", "Essayez une autre recherche.") : t("Leads and people who book with you land here.", "Les leads et ceux qui réservent arrivent ici.")}</p>
        </div>
      ) : (
        <ul className="lg crm-group mt-5">
          {shown.slice(0, limit).map((l) => (
            <li key={l.id}>
              <Link href={`/crm/contacts/${l.id}`} className="crm-line">
                <Face name={l.name} size={52} origin={l.origin} />
                <span className="crm-line-in">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[18px] font-semibold text-ink">{l.name}</span>
                    <span className="block truncate text-[15px] text-ink-2">{[l.business && l.business !== l.name ? l.business : null, [shownPhone(l.phone) ?? l.email].find((said) => said !== l.name)].filter(Boolean).join(" · ") || t(l.origin.name)}</span>
                  </span>
                  <span className="hidden w-[190px] shrink-0 truncate text-[15px] text-muted @min-[52rem]:block">{l.followUpAt && OPEN.includes(l.stage as Stage) ? <LocalDate value={l.followUpAt} preset="short" prefix={t("Call ", "Appeler ")} /> : (l.owner ?? t(l.origin.name))}</span>
                  <span className="crm-stage" style={{ "--tint": STAGE_TONE[l.stage] } as React.CSSProperties}>
                    {t(stageName(l.stage))}
                  </span>
                  <ChevronRight size={20} className="shrink-0 text-muted/60" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {shown.length > limit && (
        <button type="button" onClick={() => setLimit(limit + 200)} className="crm-chip mx-auto mt-5 flex">
          {t("Show more", "Voir plus")}
        </button>
      )}
    </div>
  );
}
