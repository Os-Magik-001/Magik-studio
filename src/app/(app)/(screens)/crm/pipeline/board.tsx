"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Clock } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { CLOSED, STAGES, isClosed, type Stage } from "@/lib/crm/types";
import type { Origin } from "@/lib/crm/origin";
import { moveContact } from "@/app/actions/crm";
import { Face } from "@/components/crm/face";
import { STAGE_TONE } from "@/lib/crm/stage-tone";
import { StageSelect } from "../tools";

export type Card = { id: string; name: string; business: string | null; stage: string; value: string | null; cents: number; owner: string | null; due: "overdue" | "set" | null; origin: Origin };

const LONG = 40;

// The pipeline: the sales under way, a column per stage. With a mouse a card is dragged to
// another column, or onto one of the ends (won, lost, not qualified); on a phone one stage shows
// at a time and the card's menu moves it.
export function Board({ cards, who, totals }: { cards: Card[]; who: "mine" | "all"; totals: Record<string, string | null> }) {
  const t = useT();
  const [moved, setMoved] = useState<Record<string, string>>({});
  const [over, setOver] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>("new");
  const [, start] = useTransition();
  const ended = isClosed(stage);
  const stageOf = (c: Card) => moved[c.id] ?? c.stage;
  const drop = (id: string, to: string) => {
    setOver(null);
    const card = cards.find((c) => c.id === id);
    if (!card || stageOf(card) === to) return;
    setMoved((m) => ({ ...m, [id]: to }));
    start(async () => {
      const answer = await moveContact(id, to);
      if (answer.error) setMoved((m) => ({ ...m, [id]: card.stage }));
    });
  };
  const target = (id: string) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(id);
    },
    onDragLeave: () => setOver((o) => (o === id ? null : o)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      drop(e.dataTransfer.getData("text/plain"), id);
    },
  });
  const chip = (s: (typeof STAGES)[number], more: string) => (
    <button key={s.id} type="button" aria-pressed={stage === s.id} onClick={() => setStage(stage === s.id && isClosed(s.id) ? "new" : s.id)} {...target(s.id)} className={cx("crm-chip", more, stage === s.id && "is-on", over === s.id && "outline-2 outline-offset-2 outline-accent")}>
      <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: STAGE_TONE[s.id] }} />
      {t(s.name)} <span className="tabular-nums opacity-65">{cards.filter((c) => stageOf(c) === s.id).length}</span>
    </button>
  );
  return (
    <>
      <div className="mb-4 flex shrink-0 flex-wrap items-center gap-2.5">
        <div className="crm-seg mr-auto">
          {(["mine", "all"] as const).map((w) => (
            <Link key={w} href={w === "mine" ? "/crm/pipeline" : "/crm/pipeline?who=all"} aria-current={who === w ? "true" : undefined} className={cx(who === w && "is-on")}>
              {w === "mine" ? t("Mine", "Les miens") : t("Everyone's", "Tout le monde")}
            </Link>
          ))}
        </div>
        {/* On a wide window the columns show what is under way; the ends are here. */}
        <div className="hidden flex-wrap gap-2.5 @min-[60rem]:flex">{STAGES.filter((s) => isClosed(s.id)).map((s) => chip(s, ""))}</div>
      </div>
      <div className="-mx-4 mb-4 flex shrink-0 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] @min-[60rem]:hidden">{STAGES.map((s) => chip(s, "shrink-0"))}</div>
      <div className={cx("grid min-h-0 flex-1 grid-cols-1 gap-3.5", ended ? "@min-[60rem]:grid-cols-1" : "@min-[60rem]:grid-cols-4")}>
        {STAGES.map((s) => {
          const here = cards.filter((c) => stageOf(c) === s.id);
          const wide = ended ? s.id === stage : !(CLOSED as string[]).includes(s.id);
          return (
            <section
              key={s.id}
              {...target(s.id)}
              style={{ "--tint": STAGE_TONE[s.id] } as React.CSSProperties}
              className={cx("lg min-h-[280px] min-w-0 flex-col rounded-[28px]", s.id === stage ? "flex" : "hidden", wide ? "@min-[60rem]:flex" : "@min-[60rem]:hidden", over === s.id && "outline-2 outline-accent")}
              aria-label={t(s.name)}
            >
              <header className="flex shrink-0 items-baseline justify-between gap-2 px-4.5 pt-4 pb-3">
                <h2 className="truncate text-[18px] font-bold tracking-[-0.02em] text-ink">
                  {t(s.name)} <span className="ml-0.5 font-medium text-muted tabular-nums">{here.length}</span>
                </h2>
                {totals[s.id] && <span className="shrink-0 text-[15px] text-ink-2 tabular-nums">{totals[s.id]}</span>}
              </header>
              <div className={cx("min-h-0 flex-1 gap-2.5 overflow-y-auto overscroll-contain px-2.5 pb-2.5", ended ? "grid content-start grid-cols-1 @min-[60rem]:grid-cols-3" : "flex flex-col")}>
                {here.slice(0, LONG).map((card) => (
                  <article key={card.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", card.id)} className="lg-row shrink-0 cursor-grab rounded-[20px] p-3.5 transition-colors hover:bg-white/[0.07] active:cursor-grabbing">
                    <Link href={`/crm/contacts/${card.id}`} draggable={false} className="flex items-center gap-3">
                      <Face name={card.name} size={42} origin={card.origin} />
                      <span className="min-w-0">
                        <span className="block truncate text-[17px] font-semibold text-ink">{card.name}</span>
                        <span className="block truncate text-[15px] text-ink-2">{card.business && card.business !== card.name ? card.business : (card.origin.detail ?? t(card.origin.name))}</span>
                      </span>
                    </Link>
                    {(card.value || card.due || who === "all") && (
                      <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-ink-2">
                        {card.value && <span className="font-semibold text-ink tabular-nums">{card.value}</span>}
                        {card.due && (
                          <span className={cx("inline-flex items-center gap-1.5", card.due === "overdue" ? "font-medium text-danger" : "text-muted")}>
                            <Clock size={15} aria-hidden /> {card.due === "overdue" ? t("Overdue", "En retard") : t("Planned", "Prévu")}
                          </span>
                        )}
                        {who === "all" && <span className="truncate text-muted">{card.owner ?? t("Nobody yet", "Personne encore")}</span>}
                      </p>
                    )}
                    <div className="mt-3 @min-[60rem]:hidden">
                      <StageSelect leadId={card.id} stage={stageOf(card)} />
                    </div>
                  </article>
                ))}
                {here.length > LONG && (
                  <Link href="/crm/contacts" className="py-2 text-center text-[15px] font-medium text-accent">
                    {t(`${here.length - LONG} more in Contacts`, `${here.length - LONG} autres dans Contacts`)}
                  </Link>
                )}
                {!here.length && <p className="px-2 py-8 text-center text-[16px] text-muted">{t(s.hint)}</p>}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
