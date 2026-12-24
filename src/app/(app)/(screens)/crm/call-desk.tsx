"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarClock, ChevronRight, MessageCircle } from "lucide-react";
import { cx } from "@/components/ui";
import { LocalDate, useHydrated } from "@/components/local-date";
import { useT } from "@/components/i18n";
import type { Section } from "@/lib/crm/queue";
import { l, type L } from "@/lib/i18n";
import { Ago } from "./ago";
import { Face } from "@/components/crm/face";
import { CallCard, shownPhone, type CallTarget } from "./call-card";

export type CallItem = CallTarget & { section: Section; meta: boolean; at: string; late: boolean };

const SECTION: Record<Section, L> = {
  hot: l("Just came in", "Viennent d'arriver"),
  due: l("Call back", "À rappeler"),
  meta: l("Meta leads to call", "Leads Meta à appeler"),
  other: l("Other new contacts", "Autres nouveaux contacts"),
};
const SHOW = [
  { key: "all", label: l("All", "Tous") },
  { key: "meta", label: l("Meta leads", "Leads Meta") },
  { key: "due", label: l("Call back", "Rappels") },
] as const;
type Show = (typeof SHOW)[number]["key"];

// How far along the day is: the calls made, on the ones there were to make.
function DayRing({ made, left }: { made: number; left: number }) {
  const share = made + left ? made / (made + left) : 1;
  const round = 2 * Math.PI * 24;
  return (
    <svg viewBox="0 0 58 58" width={62} height={62} aria-hidden className="shrink-0 -rotate-90">
      <circle cx={29} cy={29} r={24} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={7} />
      {share > 0 && <circle cx={29} cy={29} r={24} fill="none" stroke="var(--success)" strokeWidth={7} strokeLinecap="round" strokeDasharray={`${round * share} ${round}`} className="transition-[stroke-dasharray] duration-700" />}
    </svg>
  );
}

// The calls of the day. The list on the left, whoever is picked on the right (one after the
// other on a phone). Once a call is written down, the next contact is already there.
// `pick`: the contact a new-lead banner opened. `made`: the calls of the last day, with whether
// someone picked up. `total`: everyone to call, the list may hold fewer.
export function CallDesk({ items, total, later, made, inApp, pick, meeting, feed }: { items: CallItem[]; total: number; later: number; made: { at: string; reached: boolean }[]; inApp: boolean; pick: string | null; meeting: { id: string; leadId: string; title: string; at: string } | null; feed: ReactNode }) {
  const t = useT();
  const ready = useHydrated();
  const [show, setShow] = useState<Show>("all");
  const [active, setActive] = useState<string | null>(pick ?? items[0]?.id ?? null);
  // On a phone: whether the card is in front of the list.
  const [open, setOpen] = useState(!!pick);
  const [seen, setSeen] = useState(pick);
  if (pick !== seen) {
    setSeen(pick);
    if (pick) {
      setActive(pick);
      setShow("all");
      setOpen(true);
    }
  }
  // Written down: gone from the list at once, unless they come back at another time.
  const [done, setDone] = useState<string[]>([]);
  const [said, setSaid] = useState<{ text: string; id: string; name: string; missed: boolean } | null>(null);

  const key = (i: CallItem) => `${i.id}:${i.at}`;
  const left = items.filter((i) => !done.includes(key(i)));
  const of = (s: Show) => (s === "all" ? left : left.filter((i) => (s === "meta" ? i.meta && i.section !== "due" : i.section === "due")));
  // A filter with nobody left gives way to the whole list.
  const shown = of(show).length ? of(show) : left;
  const current = left.find((i) => i.id === active) ?? shown[0] ?? null;
  const place = current ? shown.findIndex((i) => i.id === current.id) : -1;

  const tap = (id: string) => {
    setActive(id);
    setSaid(null);
    setOpen(true);
  };

  // On a phone the card takes the list's place: it starts at its top, and the list is found
  // again where it was left.
  const desk = useRef<HTMLDivElement>(null);
  const was = useRef({ open, top: 0 });
  useLayoutEffect(() => {
    const page = desk.current?.closest(".win-body");
    if (!page || was.current.open === open) return;
    const top = open ? 0 : was.current.top;
    was.current = { open, top: page.scrollTop };
    page.scrollTo({ top });
  }, [open]);

  // Today by the caller's own clock.
  const midnight = ready ? new Date().setHours(0, 0, 0, 0) : 0;
  const today = made.filter((c) => Date.parse(c.at) >= midnight);
  const reached = today.filter((c) => c.reached).length;
  const count = total - (items.length - left.length);

  return (
    <div ref={desk} className="call-desk" data-open={open && !!current ? "" : undefined}>
      <div className="call-list lg">
        <div className="flex items-center gap-4 px-5 pt-5">
          <DayRing made={today.length} left={count} />
          <div className="min-w-0">
            <p className="text-[25px] leading-tight font-bold tracking-[-0.025em] text-ink">{t(`${count} to call`, `${count} à appeler`)}</p>
            <p className="mt-0.5 text-[15px] text-ink-2">{t(`Today: ${today.length} ${today.length === 1 ? "call" : "calls"}, ${reached} reached`, `Aujourd'hui : ${today.length} ${today.length <= 1 ? "appel" : "appels"}, ${reached} ${reached <= 1 ? "joint" : "joints"}`)}</p>
          </div>
        </div>
        {meeting && (
          <Link href={`/crm/contacts/${meeting.leadId}`} className="lg-row mx-4 mt-4 flex items-center gap-3 rounded-[18px] px-4 py-3">
            <CalendarClock size={21} className="shrink-0 text-[#9887ef]" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-[16px] font-medium text-ink">{meeting.title}</span>
            <span className="shrink-0 text-[15px] text-ink-2">
              <LocalDate value={meeting.at} preset="time" />
            </span>
          </Link>
        )}
        <div className="px-4 pt-4 pb-1">
          <div className="crm-seg is-wide" role="radiogroup" aria-label={t("Who to show", "Qui afficher")}>
            {SHOW.map((s) => (
              <button key={s.key} type="button" role="radio" aria-checked={show === s.key} disabled={!of(s.key).length} onClick={() => setShow(s.key)} className={cx(show === s.key && "is-on")}>
                {t(s.label)} <span className="text-muted tabular-nums">{s.key === "all" ? count : of(s.key).length}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="call-rows">
          {(["hot", "due", "meta", "other"] as Section[]).map((section) => {
            const rows = shown.filter((i) => i.section === section);
            if (!rows.length) return null;
            return (
              <section key={section} aria-label={t(SECTION[section])}>
                <h2 className="call-section">{t(SECTION[section])}</h2>
                <ul>
                  {rows.map((i) => (
                    <li key={key(i)}>
                      <button type="button" onClick={() => tap(i.id)} aria-current={i.id === current?.id ? "true" : undefined} className="call-row">
                        <Face name={i.name} size={50} origin={i.origin} />
                        <span className="call-row-in">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[18px] font-semibold text-ink">{i.name}</span>
                            <span className="block truncate text-[15px] text-ink-2">
                              {i.origin?.detail ?? (i.business && i.business !== i.name ? i.business : i.origin && i.origin.kind !== "manual" ? t(i.origin.name) : (shownPhone(i.phone) ?? t("No phone number", "Aucun numéro")))}
                            </span>
                          </span>
                          <span className={cx("shrink-0 text-[15px]", i.late ? "font-medium text-danger" : "text-muted")}>{section === "due" && !i.late ? <LocalDate value={i.at} preset="time" /> : <Ago value={i.at} />}</span>
                          <ChevronRight size={19} className="shrink-0 text-muted/60" aria-hidden />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {later > 0 && <p className="px-5 pt-3 pb-4 text-[15px] text-muted">{t(`${later} more to call another day`, `${later} à rappeler un autre jour`)}</p>}
        </div>
        {feed}
      </div>
      <div className="call-side">
        {current && (
          <CallCard
            key={current.id}
            target={current}
            inApp={inApp}
            onClose={() => setOpen(false)}
            queue={{ at: Math.max(0, place) + 1, total: shown.length, step: (by) => (setSaid(null), setActive(shown[Math.max(0, Math.min(shown.length - 1, place + by))].id)) }}
            note={
              said && (
                <>
                  <span className="min-w-0">
                    {said.name} · {said.text}
                  </span>
                  {said.missed && (
                    <Link href={`/crm/contacts/${said.id}#textos`} className="inline-flex shrink-0 items-center gap-1.5 font-semibold underline-offset-4 hover:underline">
                      <MessageCircle size={17} aria-hidden /> {t("Text them", "Lui texter")}
                    </Link>
                  )}
                </>
              )
            }
            onSaved={(text, missed) => {
              const next = shown[place + 1] ?? shown[place - 1] ?? left.find((i) => i.id !== current.id) ?? null;
              setSaid({ text, missed, id: current.id, name: current.name });
              setDone((d) => [...d, key(current)]);
              if (next) setActive(next.id);
            }}
          />
        )}
      </div>
    </div>
  );
}
