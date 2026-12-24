"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, PhoneIncoming, PhoneMissed, PhoneOutgoing } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { LocalDate } from "@/components/local-date";
import { IconChip } from "@/components/analytics/figures";
import { CallRecord } from "@/components/phone/call-record";
import { outcomeDrawn } from "@/components/service/drawn";
import type { Line } from "@/lib/service/data";
import { outcomeLabel } from "@/lib/service/words";

const long = (seconds: number) => (seconds >= 60 ? `${Math.round(seconds / 60)} min` : seconds ? `${seconds} s` : null);

// The calls, the latest first. One with a note or a recording opens. `named`: whose call it is
// leads the line (the history of everyone).
export function Lines({ lines, named }: { lines: Line[]; named?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ul>
      {lines.map((c) => {
        const answered = c.status === "completed";
        const said = c.outcome ? t(outcomeLabel(c.outcome)) : c.incoming ? (answered ? t("They called", "A appelé") : t("Missed call", "Appel manqué")) : answered ? t("Call", "Appel") : t("No answer", "Pas de réponse");
        const drawn = c.outcome ? outcomeDrawn(c.outcome) : c.incoming ? (answered ? { icon: <PhoneIncoming />, tone: "blue" } : { icon: <PhoneMissed />, tone: "red" }) : { icon: <PhoneOutgoing />, tone: "#77777f" };
        const more = !!c.record || !!(c.notes && c.notes.length > 60);
        const shown = open === c.id;
        const head = (
          <>
            <IconChip icon={drawn.icon} tone={drawn.tone} size={40} />
            <span className="crm-line-in">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[17px] font-semibold text-ink">{named ? c.client : said}</span>
                <span className="block truncate text-[15px] text-ink-2">{[named ? said : null, long(c.seconds), c.by, shown ? null : c.notes].filter(Boolean).join(" · ") || t("From their phone", "De son téléphone")}</span>
              </span>
              <span className="shrink-0 text-[15px] text-muted">
                <LocalDate value={c.at} preset="short" />
              </span>
              {more && <ChevronDown size={19} aria-hidden className={cx("shrink-0 text-muted/60 transition-transform", shown && "rotate-180")} />}
            </span>
          </>
        );
        return (
          <li key={c.id}>
            {more ? (
              <button type="button" aria-expanded={shown} onClick={() => setOpen(shown ? null : c.id)} className="crm-line w-full text-left">
                {head}
              </button>
            ) : named ? (
              <Link href={`/service?client=${c.clientId}`} className="crm-line">
                {head}
              </Link>
            ) : (
              <div className="crm-line">{head}</div>
            )}
            {shown && (
              <div className="px-5 pb-4 pl-[74px]">
                {c.notes && <p className="text-[16px] leading-snug whitespace-pre-line text-ink">{c.notes}</p>}
                {c.record && <CallRecord call={{ id: c.record.id, state: c.record.state, summary: c.record.summary, playable: c.record.sound && c.record.mine, canRead: c.record.mine }} />}
                {named && (
                  <Link href={`/service?client=${c.clientId}`} className="mt-3 inline-block text-[16px] font-medium text-accent">
                    {t(`Open ${c.client}`, `Ouvrir ${c.client}`)}
                  </Link>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
