"use client";

import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, Check, ChevronDown, Clapperboard, Eye, Handshake, PenLine, Plus, Scissors, Send } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { PageFace } from "@/components/analytics/page-face";
import { Panel } from "@/components/home/panels";
import { WhoDot } from "@/components/pipeline";
import { formatCalendarDate } from "@/lib/dates";
import type { ClientPipeline, PipelineVideo } from "@/lib/home-pipelines";
import { l, type L } from "@/lib/i18n";
import { PHASES, PHASE_COLOR } from "@/lib/pipeline";

// Each client's pipeline on the desktop, like a metro line: a stop per phase, from the welcome to
// the delivery, with how many videos stand at each. A client opens to show the videos.

const ICON: Record<string, ReactNode> = { welcome: <Handshake />, plan: <PenLine />, shoot: <Clapperboard />, edit: <Scissors />, review: <Eye />, done: <Send /> };
const STOPS: { key: string; label: L }[] = [{ key: "welcome", label: l("Welcome", "Accueil") }, ...PHASES.map((p) => ({ key: p.key, label: p.label }))];

const RAIL = "grid grid-cols-6";
const LINE = "@min-[50rem]:grid-cols-[minmax(0,190px)_minmax(0,1.35fr)_minmax(0,1fr)]";
const FIRST = 6;

export function PipelinesPanel({ rows }: { rows: ClientPipeline[] }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  // Clients with nothing under way step back behind the others.
  const shown = all ? rows : rows.slice(0, FIRST);
  return (
    <Panel
      id="pipelines"
      href="/pipeline"
      title={t("Each client's pipeline", "Production par client")}
      className="h-full"
      action={
        <Link href="/pipeline" className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
          {t("Open", "Ouvrir")} <ArrowRight size={13} aria-hidden />
        </Link>
      }
    >
      {rows.length === 0 ? (
        <div className="flex flex-col items-center px-6 pt-12 pb-8 text-center">
          <p className="text-[16px] font-semibold text-ink">{t("No client yet", "Aucun client pour l'instant")}</p>
          <Link href="/onboarding/new" className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-5 text-[13.5px] font-semibold text-accent-ink hover:brightness-105">
            <Plus size={14} aria-hidden /> {t("New client", "Nouveau client")}
          </Link>
        </div>
      ) : (
        <div className="@container px-3 pt-3 pb-2">
          <div aria-hidden className={cx("grid items-end gap-4 px-3 pb-2", LINE)}>
            <span className="hidden text-[11.5px] font-medium text-muted @min-[50rem]:block">{t("Client", "Client")}</span>
            <span className={RAIL}>
              {STOPS.map((s) => (
                <span key={s.key} className="flex min-w-0 flex-col items-center gap-1 text-center text-[10px] font-medium text-muted @min-[30rem]:text-[11.5px]">
                  <span className="[&>svg]:h-[14px] [&>svg]:w-[14px]" style={{ color: PHASE_COLOR[s.key] }}>
                    {ICON[s.key]}
                  </span>
                  <span className="tracking-[-0.03em] whitespace-nowrap @min-[30rem]:tracking-normal">{t(s.label)}</span>
                </span>
              ))}
            </span>
            <span className="hidden text-[11.5px] font-medium text-muted @min-[50rem]:block">{t("Next", "À faire")}</span>
          </div>
          <ul className="flex flex-col gap-1.5">
            {shown.map((c) => {
              const unfolded = open === c.id && c.videos.length > 0;
              return (
                <li key={c.id} className="lg-row overflow-hidden rounded-[18px]">
                  <div className={cx("grid items-center gap-x-4 gap-y-2.5 px-3 py-2.5", LINE)}>
                    {c.videos.length ? (
                      <button type="button" aria-expanded={unfolded} onClick={() => setOpen(unfolded ? null : c.id)} className="group flex min-w-0 items-center gap-3 rounded-[12px] text-left focus-visible:outline-2 focus-visible:outline-accent">
                        <Name client={c}>
                          {t(`${c.videos.length} video${c.videos.length > 1 ? "s" : ""}`, `${c.videos.length} vidéo${c.videos.length > 1 ? "s" : ""}`)}
                          <ChevronDown size={13} aria-hidden className={cx("transition-transform", unfolded && "rotate-180")} />
                        </Name>
                      </button>
                    ) : (
                      <Link href={`/clients/${c.id}`} className="group flex min-w-0 items-center gap-3 rounded-[12px] focus-visible:outline-2 focus-visible:outline-accent">
                        <Name client={c}>{t("No video yet", "Aucune vidéo")}</Name>
                      </Link>
                    )}
                    <Rail client={c} />
                    <Next client={c} />
                  </div>
                  {unfolded && (
                    <ul className="border-t border-white/[0.07] px-1.5 py-1.5">
                      {c.videos.map((v) => (
                        <Video key={v.id} video={v} />
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
          {rows.length > FIRST && (
            <button type="button" onClick={() => setAll((v) => !v)} className="mx-auto mt-3 flex h-8 items-center rounded-full bg-white/[0.07] px-4 text-[13px] font-medium text-ink-2 hover:bg-white/[0.13] hover:text-ink">
              {all ? t("Show fewer", "En afficher moins") : t(`All ${rows.length} clients`, `Les ${rows.length} clients`)}
            </button>
          )}
        </div>
      )}
    </Panel>
  );
}

function Name({ client, children }: { client: ClientPipeline; children: ReactNode }) {
  return (
    <>
      <PageFace src={client.face} name={client.name} size={36} />
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold text-ink group-hover:text-white">{client.name}</span>
        <span className="flex items-center gap-1 text-[12px] text-muted">{children}</span>
      </span>
    </>
  );
}

// The line itself. A stop with videos is lit in its colour and carries the count.
function Rail({ client }: { client: ClientPipeline }) {
  const t = useT();
  const w = client.welcome;
  return (
    <span role="list" aria-label={t(`Where ${client.name}'s videos are`, `Où en sont les vidéos de ${client.name}`)} className={cx("relative", RAIL)}>
      <span aria-hidden className="absolute top-1/2 right-[8.33%] left-[8.33%] h-[2px] -translate-y-1/2 rounded-full bg-white/[0.09]" />
      {STOPS.map((s) => {
        const n = s.key === "welcome" ? 0 : (client.counts[s.key] ?? 0);
        const name = s.key === "welcome" ? (w ? (w.finished ? t("Welcome done", "Accueil terminé") : t(`Welcome: ${w.done} of ${w.of}`, `Accueil : ${w.done} sur ${w.of}`)) : t("No welcome", "Sans accueil")) : `${t(s.label)}${t(":", " :")} ${n}`;
        return (
          <span key={s.key} role="listitem" title={name} aria-label={name} className="relative flex h-[34px] items-center justify-center">
            {s.key === "welcome" && w ? (
              w.finished ? (
                <span className="flex h-[24px] w-[24px] items-center justify-center rounded-full bg-accent text-accent-ink shadow-[0_0_0_4px_#26262a]">
                  <Check size={14} strokeWidth={3} aria-hidden />
                </span>
              ) : (
                <Progress done={w.done} of={w.of} />
              )
            ) : n > 0 ? (
              <span className="stop-on flex h-[30px] min-w-[30px] items-center justify-center rounded-full px-2 text-[14px] font-bold text-white tabular-nums" style={{ "--tint": PHASE_COLOR[s.key] } as CSSProperties}>
                {n}
              </span>
            ) : (
              <span className="h-[8px] w-[8px] rounded-full bg-[#4b4b51] shadow-[0_0_0_4px_#29292d]" />
            )}
          </span>
        );
      })}
    </span>
  );
}

function Progress({ done, of }: { done: number; of: number }) {
  const r = 12;
  const around = 2 * Math.PI * r;
  return (
    <span className="relative flex h-[30px] w-[30px] items-center justify-center rounded-full bg-[#29292d]">
      <svg viewBox="0 0 30 30" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="15" cy="15" r={r} fill="none" stroke="rgba(255,255,255,0.13)" strokeWidth="3" />
        <circle cx="15" cy="15" r={r} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(done / of) * around} ${around}`} />
      </svg>
      <span className="text-[11px] font-bold text-ink tabular-nums">{done}</span>
    </span>
  );
}

function Next({ client: c }: { client: ClientPipeline }) {
  const t = useT();
  if (!c.next)
    return c.videos.length ? (
      <span className="flex items-center gap-2 text-[13px] text-muted">
        <WhoDot who="done" /> {t("All delivered", "Tout est livré")}
      </span>
    ) : (
      <Link href={`/clients/${c.id}`} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline">
        <Plus size={14} aria-hidden /> {t("Add a video", "Ajouter une vidéo")}
      </Link>
    );
  return (
    <Link href={c.next.href} className="group flex min-w-0 items-center gap-2.5 rounded-[12px] focus-visible:outline-2 focus-visible:outline-accent">
      <WhoDot who={c.next.who} />
      <span className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-snug text-ink-2 group-hover:text-ink">{t(c.next.label)}</span>
      {c.due && <DuePill due={c.due} overdue={c.overdue} soon={c.soon} />}
    </Link>
  );
}

function DuePill({ due, overdue, soon }: { due: string; overdue: boolean; soon: boolean }) {
  const t = useT();
  return (
    <span className={cx("shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap tabular-nums", overdue ? "bg-danger-soft text-danger" : soon ? "bg-warning-soft text-warning" : "bg-white/[0.08] text-ink-2")}>
      {formatCalendarDate(due, "dayMonth", t.lang)}
      {overdue && <span className="sr-only"> ({t("overdue", "en retard")})</span>}
    </span>
  );
}

function Video({ video: v }: { video: PipelineVideo }) {
  const t = useT();
  const phase = STOPS.find((s) => s.key === v.phase)!;
  return (
    <li>
      <Link href={`/videos/${v.id}`} className="flex items-center gap-3 rounded-[12px] px-2 py-2 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-accent">
        <span title={t(phase.label)} aria-label={t(phase.label)} role="img" className="lg-chip h-[26px] w-[26px] shrink-0 rounded-[9px] [&>svg]:h-[14px] [&>svg]:w-[14px]" style={{ "--tint": PHASE_COLOR[v.phase] } as CSSProperties}>
          {ICON[v.phase]}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-medium text-ink">{v.title}</span>
          <span className="flex items-center gap-1.5 text-[12px] text-muted">
            <WhoDot who={v.who} className="!h-1.5 !w-1.5" />
            <span className="truncate">{t(v.next)}</span>
          </span>
        </span>
        {v.due && <DuePill due={v.due} overdue={v.overdue} soon={v.soon} />}
      </Link>
    </li>
  );
}
