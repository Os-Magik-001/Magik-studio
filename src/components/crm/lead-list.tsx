"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { Face } from "@/components/crm/face";
import { Ago } from "@/components/home/time";
import type { LeadRow } from "@/lib/crm/client-leads";
import { STAGE_TONE } from "@/lib/crm/stage-tone";
import { l } from "@/lib/i18n";
import { STAGES, stageName } from "@/lib/crm/types";

// Leads and where each one stands: the whole as one bar cut by state, each state a button with
// its count, and the people under it. On the desktop and in the monthly report.

// "Meeting booked" is long beside a name on a phone.
const short = (stage: string) => (stage === "call_booked" ? l("Meeting", "Rendez-vous") : stageName(stage));
const tint = (stage: string) => ({ "--tint": STAGE_TONE[stage] ?? "#8a8a92" }) as CSSProperties;

export function LeadStates({ counts, on, onPick }: { counts: Record<string, number>; on: string | null; onPick: (stage: string | null) => void }) {
  const t = useT();
  const states = STAGES.filter((s) => counts[s.id]);
  const total = states.reduce((n, s) => n + counts[s.id], 0);
  if (!total) return null;
  return (
    <div>
      <div aria-hidden className="flex h-[12px] gap-[2px] overflow-hidden rounded-full">
        {states.map((s) => (
          <span key={s.id} className="h-full transition-opacity" style={{ width: `${(counts[s.id] / total) * 100}%`, minWidth: 4, opacity: on && on !== s.id ? 0.3 : 1, backgroundColor: STAGE_TONE[s.id], backgroundImage: "linear-gradient(180deg, rgba(255,255,255,0.32), rgba(255,255,255,0) 65%)" }} />
        ))}
      </div>
      <div role="group" aria-label={t("Leads by state", "Leads par état")} className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(min(${states.length === 5 || states.length === 6 ? 148 : 114}px, calc(50% - 4px)), 1fr))` }}>
        {states.map((s) => (
          <button key={s.id} type="button" aria-pressed={on === s.id} onClick={() => onPick(on === s.id ? null : s.id)} style={tint(s.id)} className={cx("max-w-[280px] min-w-0 rounded-[16px] px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent", on === s.id ? "metric-on" : "lg-row hover:bg-white/[0.08]")}>
            <span className="block font-display text-[24px] leading-none font-semibold tracking-[-0.025em] text-ink tabular-nums">{counts[s.id]}</span>
            <span className="mt-1.5 flex items-center gap-1.5 text-[13px] text-ink-2">
              <span aria-hidden className="h-[8px] w-[8px] shrink-0 rounded-full" style={{ background: STAGE_TONE[s.id] }} />
              <span className="truncate">{t(short(s.id))}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// `open`: each line opens the contact in the CRM (the team's).
export function LeadList({ rows, open, first = 8 }: { rows: LeadRow[]; open: boolean; first?: number }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, first);
  return (
    <>
      <ul className="flex flex-col">
        {shown.map((r) => {
          const inside = (
            <>
              <Face name={r.name} size={40} origin={r} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15.5px] font-semibold text-ink">{r.name}</span>
                <span className="block truncate text-[13px] text-muted">
                  <Ago at={r.at} /> · {r.detail ?? r.from}
                </span>
              </span>
              <span className="lead-state" style={tint(r.status)}>
                {t(short(r.status))}
              </span>
              {open && <ChevronRight size={17} className="-ml-1 shrink-0 text-muted/60" aria-hidden />}
            </>
          );
          const line = "flex items-center gap-3 rounded-[16px] px-2 py-2";
          return (
            <li key={r.id}>
              {open ? (
                <Link href={`/crm/contacts/${r.id}`} className={cx(line, "transition-colors hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-accent")}>
                  {inside}
                </Link>
              ) : (
                <div className={line}>{inside}</div>
              )}
            </li>
          );
        })}
      </ul>
      {rows.length > first && (
        <button type="button" onClick={() => setAll(!all)} className="mx-2 mt-1.5 inline-flex h-9 items-center rounded-full bg-white/[0.08] px-4 text-[14px] font-medium text-ink hover:bg-white/[0.13]">
          {all ? t("Show fewer", "En afficher moins") : t(`Show all ${rows.length}`, `Tout afficher (${rows.length})`)}
        </button>
      )}
    </>
  );
}

// Both together: a state picked narrows the people under it.
export function LeadsByState({ counts, rows, open, first }: { counts: Record<string, number>; rows: LeadRow[]; open: boolean; first?: number }) {
  const [stage, setStage] = useState<string | null>(null);
  const on = stage && counts[stage] ? stage : null;
  return (
    <>
      <LeadStates counts={counts} on={on} onPick={setStage} />
      <div className="mt-3">
        <LeadList key={on ?? "all"} rows={on ? rows.filter((r) => r.status === on) : rows} open={open} first={first} />
      </div>
    </>
  );
}
