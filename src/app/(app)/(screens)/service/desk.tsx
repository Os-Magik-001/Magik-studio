"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { LocalDate } from "@/components/local-date";
import { IconChip } from "@/components/analytics/figures";
import { PageFace } from "@/components/analytics/page-face";
import { useDeskScroll } from "@/components/phone/card-parts";
import { REASON_DRAWN } from "@/components/service/drawn";
import type { ServiceClient } from "@/lib/service/data";
import type { Section } from "@/lib/service/queue";
import { REASON, SECTION, TOPIC } from "@/lib/service/words";
import { Ago } from "../crm/ago";
import { ServiceCard } from "./card";

const SECTIONS: Section[] = ["now", "planned", "hello"];

// Who to call on the left, whoever is picked on the right (one after the other on a phone).
// `items`: the clients there is a reason to call. `pick`: one opened from elsewhere, with or
// without a reason.
export function ServiceDesk({ items, pick, clients, inApp, mayEdit, foot }: { items: ServiceClient[]; pick: ServiceClient | null; clients: number; inApp: boolean; mayEdit: boolean; foot?: ReactNode }) {
  const t = useT();
  // The client on the card is kept as they were when the list no longer has them: a call in
  // progress or being written down doesn't lose its card because someone settled it.
  const [held, setHeld] = useState<ServiceClient | null>(pick ?? items[0] ?? null);
  // On a phone: whether the card is in front of the list.
  const [open, setOpen] = useState(!!pick);
  const [seen, setSeen] = useState(pick?.id ?? null);
  const [said, setSaid] = useState<string | null>(null);
  if ((pick?.id ?? null) !== seen) {
    setSeen(pick?.id ?? null);
    if (pick) {
      setHeld(pick);
      setOpen(true);
      setSaid(null);
    }
  }
  const current = (held && (items.find((i) => i.id === held.id) ?? (pick?.id === held.id ? pick : held))) ?? items[0] ?? null;
  const desk = useDeskScroll(open);
  const now = items.filter((i) => i.why!.section === "now").length;

  const show = (c: ServiceClient) => {
    setHeld(c);
    setSaid(null);
  };

  if (!current)
    return (
      <div className="lg mx-auto mt-4 flex w-full max-w-[620px] flex-col items-center rounded-[36px] px-7 py-14 text-center" style={{ "--tint": "#30d158" } as React.CSSProperties}>
        <span className="rate-done h-[92px]! w-[92px]!" aria-hidden>
          <Check size={46} strokeWidth={3} />
        </span>
        <h2 className="mt-7 text-[30px] leading-tight font-bold tracking-[-0.03em] text-ink">{t("Nobody is waiting", "Personne n'attend")}</h2>
        <p className="mt-2 text-[18px] leading-relaxed text-ink-2">{t("A client who asks for a call shows up here.", "Un client qui demande un appel arrive ici.")}</p>
        {clients > 0 && (
          <Link href="/service/clients" className="call-save mt-7">
            {t("Call a client", "Appeler un client")}
          </Link>
        )}
      </div>
    );

  return (
    <div ref={desk} className="call-desk" data-open={open ? "" : undefined}>
      <div className="call-list lg">
        <div className="px-5 pt-5 pb-1">
          <p className="text-[25px] leading-tight font-bold tracking-[-0.025em] text-ink">{now ? t(`${now} waiting`, `${now} en attente`) : t("Nobody is waiting", "Personne n'attend")}</p>
          <p className="mt-0.5 text-[15px] text-ink-2">{now ? t("The longest wait comes first", "Le plus ancien en premier") : items.length ? t("A good time to check in", "Un bon moment pour prendre des nouvelles") : t("Everyone is served", "Tout le monde est servi")}</p>
        </div>
        <div className="call-rows">
          {SECTIONS.map((section) => {
            const rows = items.filter((i) => i.why!.section === section);
            if (!rows.length) return null;
            return (
              <section key={section} aria-label={t(SECTION[section])}>
                <h2 className="call-section">{t(SECTION[section])}</h2>
                <ul>
                  {rows.map((i) => {
                    const why = i.why!;
                    return (
                      <li key={i.id}>
                        <button
                          type="button"
                          onClick={() => {
                            show(i);
                            setOpen(true);
                          }}
                          aria-current={i.id === current.id ? "true" : undefined}
                          className="call-row"
                        >
                          <span className="relative shrink-0">
                            <PageFace src={i.face} name={i.name} size={50} />
                            <span className="absolute -right-1.5 -bottom-1">
                              <IconChip {...REASON_DRAWN[why.reason]} size={23} />
                            </span>
                          </span>
                          <span className="call-row-in">
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[18px] font-semibold text-ink">{i.name}</span>
                              <span className="block truncate text-[15px] text-ink-2">{[t(REASON[why.reason]), i.topic && i.topic !== "other" && section === "now" ? t(TOPIC[i.topic]) : null].filter(Boolean).join(" · ")}</span>
                            </span>
                            {section !== "hello" && <span className={cx("shrink-0 text-[15px]", i.late ? "font-medium text-danger" : "text-muted")}>{section === "planned" ? <LocalDate value={why.at} preset="short" /> : <Ago value={why.at} />}</span>}
                            <ChevronRight size={19} className="shrink-0 text-muted/60" aria-hidden />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          {!items.length && (
            <Link href="/service/clients" className="mx-5 mt-4 inline-flex text-[16px] font-medium text-accent">
              {t("Call another client", "Appeler un autre client")}
            </Link>
          )}
        </div>
        {foot}
      </div>
      <div className="call-side">
        <ServiceCard
          key={current.id}
          client={current}
          inApp={inApp}
          mayEdit={mayEdit}
          note={said}
          onClose={() => setOpen(false)}
          onSaved={(text) => {
            const at = items.findIndex((i) => i.id === current.id);
            // The next one who waits; the planned calls can wait for their time.
            const next = [...items.slice(at + 1), ...items.slice(0, Math.max(0, at))].find((i) => i.id !== current.id && i.why!.section === "now") ?? null;
            setSaid(`${current.name} · ${text}`);
            if (next) setHeld(next);
          }}
        />
      </div>
    </div>
  );
}
