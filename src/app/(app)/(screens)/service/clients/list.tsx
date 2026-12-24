"use client";

import Link from "next/link";
import { useState } from "react";
import { Phone, Search } from "lucide-react";
import { Input, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { IconChip } from "@/components/analytics/figures";
import { PageFace } from "@/components/analytics/page-face";
import { shownPhone } from "@/components/phone/card-parts";
import { REASON_DRAWN } from "@/components/service/drawn";
import type { Why } from "@/lib/service/queue";
import { REASON } from "@/lib/service/words";
import { Ago } from "../../crm/ago";

type Row = { id: string; name: string; contact: string | null; phone: string | null; face: string | null; why: Why | null; late: boolean; last: string | null };

export function ClientList({ rows }: { rows: Row[] }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().trim();
  const digits = words.replace(/\D/g, "");
  const shown = rows.filter((r) => !words || `${r.name} ${r.contact ?? ""}`.toLowerCase().includes(words) || (digits.length >= 3 && (r.phone ?? "").replace(/\D/g, "").includes(digits)));
  return (
    <div className="mx-auto w-full max-w-[1080px]">
      <label className="relative block">
        <Search size={21} className="pointer-events-none absolute top-1/2 left-4.5 -translate-y-1/2 text-muted" aria-hidden />
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Name or number", "Nom ou numéro")} aria-label={t("Search clients", "Chercher des clients")} className="h-[54px] rounded-full! pl-12.5! text-[18px]!" />
      </label>
      {shown.length ? (
        <ul className="lg crm-group mt-5">
          {shown.map((r) => (
            <li key={r.id}>
              <Link href={`/service?client=${r.id}`} className="crm-line">
                <PageFace src={r.face} name={r.name} size={52} />
                <span className="crm-line-in">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[18px] font-semibold text-ink">{r.name}</span>
                    <span className="block truncate text-[15px] text-ink-2">{[r.contact, shownPhone(r.phone) ?? t("No number", "Aucun numéro")].filter(Boolean).join(" · ")}</span>
                  </span>
                  {r.why ? (
                    <span className="hidden shrink-0 items-center gap-2 text-[15px] text-ink-2 @min-[40rem]:flex">
                      <IconChip {...REASON_DRAWN[r.why.reason]} size={26} /> {t(REASON[r.why.reason])}
                    </span>
                  ) : (
                    r.last && (
                      <span className="hidden shrink-0 text-[15px] text-muted @min-[40rem]:block">
                        {t("Last call", "Dernier appel")} <Ago value={r.last} />
                      </span>
                    )
                  )}
                  <span aria-hidden className={cx("ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white", r.phone ? "bg-[#2ac552]" : "bg-white/[0.12]")}>
                    <Phone size={19} fill="currentColor" strokeWidth={0} />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="lg mt-5 rounded-[30px] px-6 py-16 text-center">
          <p className="text-[24px] font-bold tracking-[-0.025em] text-ink">{rows.length ? t("Nobody matches", "Aucun résultat") : t("No clients yet", "Aucun client pour l'instant")}</p>
        </div>
      )}
    </div>
  );
}
