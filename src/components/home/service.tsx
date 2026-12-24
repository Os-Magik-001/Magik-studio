"use client";

import Link from "next/link";
import { ArrowRight, Check, ChevronRight, Phone } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { LocalDate, useHydrated } from "@/components/local-date";
import { IconChip } from "@/components/analytics/figures";
import { PageFace } from "@/components/analytics/page-face";
import { shownPhone } from "@/components/phone/card-parts";
import { REASON_DRAWN } from "@/components/service/drawn";
import { GuideVideo } from "@/components/service/guide-video";
import { STAGE_DRAWN } from "@/components/service/stages";
import { Ago } from "@/components/home/time";
import { Panel } from "@/components/home/panels";
import type { L } from "@/lib/i18n";
import type { ClientService } from "@/lib/service/data";
import type { Stage } from "@/lib/service/follow";
import type { Topic, Why } from "@/lib/service/queue";
import { REASON, TOPIC } from "@/lib/service/words";

type Row = { id: string; name: string; face: string | null; why: Why; late: boolean; topic: Topic | null };

// The client service on the team's desktop: how many clients wait, and who to call, one tap away.
// `guide`: with the video that explains it, for the person whose job it is.
export function ServicePanel({ rows, waiting, planned, hello, guide }: { rows: Row[]; waiting: number; planned: number; hello: number; guide?: boolean }) {
  const t = useT();
  const counts = [
    { key: "now", n: waiting, label: t("Waiting", "En attente"), hot: waiting > 0 },
    { key: "planned", n: planned, label: t("Planned", "Prévus") },
    { key: "hello", n: hello, label: t("To contact", "À contacter") },
  ];
  return (
    <Panel
      id="service"
      href="/service"
      title={t("Client service", "Service client")}
      className="h-full"
      action={
        <Link href="/service" className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
          {t("Call", "Appeler")} <ArrowRight size={13} aria-hidden />
        </Link>
      }
    >
      <div className="@container px-4 pt-4 pb-3">
        <div className="grid grid-cols-3 gap-2">
          {counts.map((c) => (
            <div key={c.key} className="lg-row min-w-0 rounded-[16px] px-3 py-2.5">
              <p className={cx("font-display text-[26px] leading-none font-semibold tracking-[-0.025em] tabular-nums", c.hot ? "text-success" : "text-ink")}>{c.n}</p>
              <p className="mt-1.5 truncate text-[13px] text-ink-2">{c.label}</p>
            </div>
          ))}
        </div>
        {rows.length ? (
          <ul className="mt-3">
            {rows.map((r) => (
              <li key={r.id} className="border-t border-white/[0.07] first:border-t-0">
                <Link href={`/service?client=${r.id}`} className="group flex items-center gap-3 rounded-[16px] px-1.5 py-2.5 transition-colors hover:bg-white/[0.05]">
                  <PageFace src={r.face} name={r.name} size={42} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15.5px] font-semibold text-ink">{r.name}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[13.5px] text-ink-2">
                      <IconChip {...REASON_DRAWN[r.why.reason]} size={19} />
                      <span className="truncate">{[t(REASON[r.why.reason]), r.topic && r.topic !== "other" ? t(TOPIC[r.topic]) : null].filter(Boolean).join(" · ")}</span>
                    </span>
                  </span>
                  {r.why.section !== "hello" && <span className={cx("shrink-0 text-[13px]", r.late ? "font-medium text-danger" : "text-muted")}>{r.why.section === "planned" ? <LocalDate value={r.why.at} preset="short" /> : <Ago at={r.why.at} />}</span>}
                  <span aria-hidden className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", r.why.section === "now" ? "bg-[#2ac552] text-white" : "bg-white/[0.1] text-ink")}>
                    <Phone size={16} fill="currentColor" strokeWidth={0} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center px-4 py-9 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success">
              <Check size={27} strokeWidth={2.6} aria-hidden />
            </span>
            <p className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-ink">{t("Nobody is waiting", "Personne n'attend")}</p>
          </div>
        )}
        {guide && (
          <div className="mt-3 border-t border-white/[0.09] pt-3">
            <GuideVideo wide />
          </div>
        )}
      </div>
    </Panel>
  );
}

type FollowRow = { id: string; title: string; client: { name: string }; face: string | null; stage: Stage; say: L; since: string | null };

// The clients' videos on the desktop of whoever follows them: what waits for each client's word
// first, then what the studio is on.
export function FollowPanel({ rows, waiting, open, delivered }: { rows: FollowRow[]; waiting: number; open: number; delivered: number }) {
  const t = useT();
  const counts = [
    { key: "client", n: waiting, label: t("With clients", "Chez les clients"), hot: waiting > 0 },
    { key: "studio", n: open, label: t("In production", "En production") },
    { key: "done", n: delivered, label: t("Delivered", "Livrées") },
  ];
  return (
    <Panel
      id="follow"
      href="/service/videos"
      title={t("Videos and scripts", "Vidéos et scripts")}
      className="h-full"
      action={
        <Link href="/service/videos" className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
          {t("See all", "Tout voir")} <ArrowRight size={13} aria-hidden />
        </Link>
      }
    >
      <div className="@container px-4 pt-4 pb-3">
        <div className="grid grid-cols-3 gap-2">
          {counts.map((c) => (
            <div key={c.key} className="lg-row min-w-0 rounded-[16px] px-3 py-2.5">
              <p className={cx("font-display text-[26px] leading-none font-semibold tracking-[-0.025em] tabular-nums", c.hot ? "text-warning" : "text-ink")}>{c.n}</p>
              <p className="mt-1.5 truncate text-[13px] text-ink-2">{c.label}</p>
            </div>
          ))}
        </div>
        {rows.length ? (
          <ul className="mt-3">
            {rows.map((r) => (
              <li key={r.id} className="border-t border-white/[0.07] first:border-t-0">
                <Link href={`/service/videos/${r.id}`} className="group flex items-center gap-3 rounded-[16px] px-1.5 py-2.5 transition-colors hover:bg-white/[0.05]">
                  <PageFace src={r.face} name={r.client.name} size={42} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15.5px] font-semibold text-ink">{r.title}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[13.5px] text-ink-2">
                      <IconChip {...STAGE_DRAWN[r.stage]} size={19} />
                      <span className="truncate">{t(r.say)}</span>
                    </span>
                  </span>
                  {r.since && <span className="shrink-0 text-[13px] text-muted"><Ago at={r.since} /></span>}
                  <ChevronRight size={17} className="shrink-0 text-muted/60" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-12 text-center text-[17px] font-medium text-ink-2">{delivered ? t("Everything is delivered", "Tout est livré") : t("No videos yet", "Aucune vidéo pour l'instant")}</p>
        )}
      </div>
    </Panel>
  );
}

// A client's desktop: be called, or see when the call is coming.
export function AskPanel({ data }: { data: ClientService }) {
  const t = useT();
  const ready = useHydrated();
  const { open } = data;
  const later = open?.callAt && (!ready || Date.parse(open.callAt) > new Date().getTime()) ? open.callAt : null;
  return (
    <Panel id="service" href="/service" title={t("Client service", "Service client")} className="h-full">
      <div className="flex h-full min-h-[300px] flex-col items-center justify-center px-6 py-8 text-center">
        <span className={cx("flex h-[84px] w-[84px] items-center justify-center text-white", open ? "crm-face is-ringing" : "lead-drop-face")} style={{ width: 84, height: 84, backgroundColor: "#2ac552" }} aria-hidden>
          <Phone size={36} fill="currentColor" strokeWidth={0} />
        </span>
        <p className="mt-6 text-[25px] leading-tight font-bold tracking-[-0.03em] text-balance text-ink">{!open ? t("Need something?", "Besoin d'aide ?") : later ? t("We'll call you", "On vous appelle") : t("We're calling you soon", "On vous appelle bientôt")}</p>
        <p className="mt-1.5 text-[16px] text-ink-2 first-letter:uppercase">{!open ? t("We'll call you.", "On vous appelle.") : later ? <LocalDate value={later} preset="when" /> : open.topic ? t(TOPIC[open.topic]) : shownPhone(data.phone)}</p>
        <Link href="/service" className="mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-accent px-7 text-[16px] font-semibold text-accent-ink transition-[filter,transform] hover:brightness-105 active:scale-[0.98]">
          {open ? t("Open", "Ouvrir") : t("Call me", "Appelez-moi")}
        </Link>
      </div>
    </Panel>
  );
}
