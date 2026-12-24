"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Megaphone, UserPlus } from "lucide-react";
import { cx } from "@/components/ui";
import { BrandMark } from "@/components/brand";
import { useT } from "@/components/i18n";
import { PageFace } from "@/components/analytics/page-face";
import { LeadsByState } from "@/components/crm/lead-list";
import { Panel } from "@/components/home/panels";
import type { LeadGroup, LeadsHome } from "@/lib/crm/client-leads";

// The leads on the desktop, each with where it stands. The team sees every client's, one at a
// time or all together; a client sees their own.
export function LeadsPanel({ data }: { data: LeadsHome }) {
  const t = useT();
  const { groups, rows, staff } = data;
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = groups.find((g) => g.id === picked) ?? (groups.length === 1 ? groups[0] : null);
  const counts = chosen ? chosen.counts : together(groups);
  const shown = chosen ? rows.filter((r) => r.group === chosen.id) : rows;
  const total = chosen ? chosen.total : groups.reduce((n, g) => n + g.total, 0);
  return (
    <Panel
      id="leads"
      href={staff ? "/crm/contacts" : undefined}
      title={staff ? t("Leads", "Leads") : t("Your leads", "Vos leads")}
      className="h-full"
      action={
        staff && total > 0 ? (
          <Link href="/crm" className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
            {t("Call", "Appeler")} <ArrowRight size={13} aria-hidden />
          </Link>
        ) : undefined
      }
    >
      <div className="@container px-4 pt-4 pb-3">
        {groups.length > 1 && (
          <div role="group" aria-label={t("Client", "Client")} className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <Who on={!chosen} onClick={() => setPicked(null)} label={t("All", "Tous")} count={groups.reduce((n, g) => n + g.total, 0)} />
            {groups.map((g) => (
              <Who key={g.id} on={chosen?.id === g.id} onClick={() => setPicked(g.id)} label={g.name} count={g.total} group={g} />
            ))}
          </div>
        )}
        {total ? (
          <LeadsByState key={chosen?.id ?? "all"} counts={counts} rows={shown} open={staff} first={6} />
        ) : (
          <div className="flex flex-col items-center px-4 py-9 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-white/[0.08] text-ink-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),inset_0_0_0_0.5px_rgba(255,255,255,0.12)]">
              <UserPlus size={25} aria-hidden />
            </span>
            <p className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-ink">{t("No leads yet", "Aucun lead pour l'instant")}</p>
            <p className="mt-1 text-[14.5px] text-ink-2">{staff && !data.connected ? t("Connect Meta and they arrive here.", "Connectez Meta et ils arrivent ici.") : t("New ones show up here.", "Les nouveaux s'affichent ici.")}</p>
            {data.manager && !data.connected && (
              <Link href="/crm/ads" className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-accent px-5 text-[14px] font-semibold text-accent-ink hover:brightness-105">
                <Megaphone size={16} aria-hidden /> {t("Connect Meta", "Connecter Meta")}
              </Link>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}

function together(groups: LeadGroup[]) {
  const sum: Record<string, number> = {};
  for (const g of groups) for (const [state, n] of Object.entries(g.counts)) sum[state] = (sum[state] ?? 0) + n;
  return sum;
}

function Who({ on, onClick, label, count, group }: { on: boolean; onClick: () => void; label: string; count: number; group?: LeadGroup }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cx("inline-flex h-10 shrink-0 items-center gap-2 rounded-full text-[14px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent", group ? "pr-4 pl-1.5" : "px-4", on ? "bg-white/[0.17] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.2),inset_0_0_0_0.5px_rgba(255,255,255,0.18)]" : "lg-row text-ink-2 hover:bg-white/[0.09]")}>
      {group && <PageFace src={group.face} name={group.name} size={28} mark={group.id === "studio" ? <BrandMark /> : undefined} />}
      {label} <span className="tabular-nums opacity-65">{count}</span>
    </button>
  );
}
