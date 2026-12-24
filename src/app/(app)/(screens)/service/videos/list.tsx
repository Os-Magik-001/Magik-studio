"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { Input } from "@/components/ui";
import { useT } from "@/components/i18n";
import { LocalDate } from "@/components/local-date";
import { IconChip } from "@/components/analytics/figures";
import { PageFace } from "@/components/analytics/page-face";
import { STAGE_DRAWN } from "@/components/service/stages";
import { l } from "@/lib/i18n";
import type { FollowRow } from "@/lib/service/follow-data";
import { STAGES } from "@/lib/service/follow";
import { Ago } from "../../crm/ago";

type Row = FollowRow & { face: string | null };
const GROUPS = [
  { who: "client", label: l("Waiting for the client", "On attend le client") },
  { who: "studio", label: l("In production", "En production") },
  { who: "done", label: l("Delivered", "Livrées") },
] as const;
const FIRST = 8;

export function VideoList({ rows, client }: { rows: Row[]; client: string | null }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string[]>([]);
  const words = query.toLowerCase().trim();
  const mine = client ? rows.filter((r) => r.client.id === client) : rows;
  const shown = mine.filter((r) => !words || `${r.title} ${r.client.name}`.toLowerCase().includes(words));
  return (
    <div className="mx-auto w-full max-w-[1080px]">
      <label className="relative block">
        <Search size={21} className="pointer-events-none absolute top-1/2 left-4.5 -translate-y-1/2 text-muted" aria-hidden />
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Video or client", "Vidéo ou client")} aria-label={t("Search videos", "Chercher des vidéos")} className="h-[54px] rounded-full! pl-12.5! text-[18px]!" />
      </label>
      {client && (
        <Link href="/service/videos" className="crm-chip is-on mt-4" aria-label={t(`${mine[0].client.name}: show every client`, `${mine[0].client.name} : montrer tous les clients`)}>
          <span className="max-w-[240px] truncate">{mine[0].client.name}</span> <X size={17} strokeWidth={2.6} aria-hidden />
        </Link>
      )}
      {GROUPS.map((g) => {
        const group = shown.filter((r) => r.who === g.who);
        if (!group.length) return null;
        const all = !!words || open.includes(g.who);
        return (
          <section key={g.who} className="mt-7 first-of-type:mt-6" aria-labelledby={`g-${g.who}`}>
            <h2 id={`g-${g.who}`} className="crm-h2 flex items-baseline gap-2.5 px-2">
              {t(g.label)} <span className="text-[17px] font-semibold text-muted tabular-nums">{group.length}</span>
            </h2>
            <ul className="lg crm-group mt-3">
              {group.slice(0, all ? undefined : FIRST).map((r) => (
                <Film key={r.id} row={r} />
              ))}
            </ul>
            {!all && group.length > FIRST && (
              <button type="button" onClick={() => setOpen((o) => [...o, g.who])} className="crm-chip mx-auto mt-3 flex!">
                {t(`See all ${group.length}`, `Voir les ${group.length}`)}
              </button>
            )}
          </section>
        );
      })}
      {!shown.length && (
        <div className="lg mt-5 rounded-[30px] px-6 py-16 text-center">
          <p className="text-[24px] font-bold tracking-[-0.025em] text-ink">{mine.length ? t("Nothing matches", "Aucun résultat") : t("No videos yet", "Aucune vidéo pour l'instant")}</p>
        </div>
      )}
    </div>
  );
}

function Film({ row: r }: { row: Row }) {
  const t = useT();
  const stage = STAGES.find((s) => s.key === r.stage)!;
  return (
    <li>
      <Link href={`/service/videos/${r.id}`} className="crm-line">
        <PageFace src={r.face} name={r.client.name} size={52} />
        <span className="crm-line-in">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[18px] font-semibold text-ink">{r.title}</span>
            <span className="block truncate text-[15px] text-ink-2">{r.client.name}</span>
            <span className="mt-0.5 block truncate text-[15px] text-muted @min-[40rem]:hidden">{t(r.say)}</span>
          </span>
          <span className="hidden min-w-0 shrink-0 items-center gap-2.5 text-[16px] text-ink-2 @min-[40rem]:flex">
            <IconChip {...STAGE_DRAWN[r.stage]} size={28} /> {t(r.say)}
          </span>
          <span className="@min-[40rem]:hidden" title={t(stage.label)}>
            <IconChip {...STAGE_DRAWN[r.stage]} size={30} />
          </span>
          <span className="hidden w-[104px] shrink-0 text-right text-[15px] text-muted @min-[52rem]:block">
            {r.since ? <Ago value={r.since} /> : r.stage === "shoot" && r.shootAt ? <LocalDate value={r.shootAt} preset="short" /> : r.stage === "approved" && r.postAt ? <LocalDate value={r.postAt} preset="short" /> : null}
          </span>
          <ChevronRight size={19} className="shrink-0 text-muted/60" aria-hidden />
        </span>
      </Link>
    </li>
  );
}
