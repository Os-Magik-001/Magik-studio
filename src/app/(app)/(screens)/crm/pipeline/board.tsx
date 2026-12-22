"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Clock } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { STAGES } from "@/lib/crm/types";
import { moveContact } from "@/app/actions/crm";
import { StageSelect } from "../tools";

export type Card = { id: string; name: string; business: string | null; stage: string; value: string | null; cents: number; owner: string | null; due: "overdue" | "set" | null };

// The pipeline: a column per stage. A card is dragged to another column with a mouse; on a
// phone, its menu moves it.
export function Board({ cards, who, totals }: { cards: Card[]; who: "mine" | "all"; totals: Record<string, string | null> }) {
  const t = useT();
  const [moved, setMoved] = useState<Record<string, string>>({});
  const [over, setOver] = useState<string | null>(null);
  const [, start] = useTransition();
  const stageOf = (c: Card) => moved[c.id] ?? c.stage;
  const drop = (id: string, stage: string) => {
    setOver(null);
    const card = cards.find((c) => c.id === id);
    if (!card || stageOf(card) === stage) return;
    setMoved((m) => ({ ...m, [id]: stage }));
    start(async () => {
      const answer = await moveContact(id, stage);
      if (answer.error) setMoved((m) => ({ ...m, [id]: card.stage }));
    });
  };
  return (
    <>
      <div className="mb-4 inline-flex rounded-full bg-white/[0.07] p-[3px]">
        {(["mine", "all"] as const).map((w) => (
          <Link key={w} href={w === "mine" ? "/crm/pipeline" : "/crm/pipeline?who=all"} aria-current={who === w ? "true" : undefined} className={cx("flex h-[28px] items-center rounded-full px-3.5 text-[12.5px] font-medium", who === w ? "bg-white/[0.16] text-ink" : "text-muted hover:text-ink")}>
            {w === "mine" ? t("Mine", "Les miens") : t("Everyone's", "Tout le monde")}
          </Link>
        ))}
      </div>
      <div className="-mx-1 overflow-x-auto px-1 pb-2">
        <div className="grid min-w-[1150px] grid-cols-7 gap-3">
          {STAGES.map((stage) => {
            const here = cards.filter((c) => stageOf(c) === stage.id);
            return (
              <section
                key={stage.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(stage.id);
                }}
                onDragLeave={() => setOver((o) => (o === stage.id ? null : o))}
                onDrop={(e) => {
                  e.preventDefault();
                  drop(e.dataTransfer.getData("text/plain"), stage.id);
                }}
                className={cx("flex min-h-[320px] flex-col gap-2 rounded-[18px] bg-white/[0.035] p-2.5", over === stage.id && "shadow-[inset_0_0_0_1.5px_var(--accent)]")}
                aria-label={t(stage.name)}
              >
                <header className="flex items-baseline justify-between gap-2 px-1.5 pt-1 pb-1">
                  <h2 className="text-[13.5px] font-semibold text-ink">
                    {t(stage.name)} <span className="ml-1 font-normal text-muted tabular-nums">{here.length}</span>
                  </h2>
                  {totals[stage.id] && <span className="text-[12px] text-muted tabular-nums">{totals[stage.id]}</span>}
                </header>
                {here.map((card) => (
                  <article key={card.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", card.id)} className="frost cursor-grab rounded-[14px] p-3 active:cursor-grabbing">
                    <Link href={`/crm/contacts/${card.id}`} className="block truncate text-[14px] font-semibold text-ink hover:underline">
                      {card.name}
                    </Link>
                    {card.business && card.business !== card.name && <p className="truncate text-[12.5px] text-muted">{card.business}</p>}
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-ink-2">
                      {card.value && <span className="font-medium text-ink tabular-nums">{card.value}</span>}
                      {card.due && (
                        <span className={cx("inline-flex items-center gap-1", card.due === "overdue" ? "text-danger" : "text-muted")}>
                          <Clock size={12} aria-hidden /> {card.due === "overdue" ? t("Call overdue", "Appel en retard") : t("Call planned", "Appel prévu")}
                        </span>
                      )}
                      {who === "all" && <span className="text-muted">{card.owner ?? t("Nobody yet", "Personne encore")}</span>}
                    </p>
                    <div className="mt-2 @min-[64rem]:hidden">
                      <StageSelect leadId={card.id} stage={stageOf(card)} compact />
                    </div>
                  </article>
                ))}
                {!here.length && <p className="px-1.5 py-3 text-[12.5px] text-muted">{t(stage.hint)}</p>}
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}
