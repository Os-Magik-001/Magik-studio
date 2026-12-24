"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, CalendarCheck, Check, Clock, MapPin, MessageCircle, Package, TriangleAlert, UploadCloud } from "lucide-react";
import { buttonClass, cx } from "@/components/ui";
import { PageFace } from "@/components/analytics/page-face";
import { useHydrated } from "@/components/local-date";
import { formatDate } from "@/lib/dates";
import { useT } from "@/components/i18n";
import { dropState } from "@/lib/shoots/footage";

// One shoot: a client, a time, and the videos filmed then.
export type ShootGroup = {
  key: string;
  startsAt: string;
  endsAt: string | null;
  location: string | null;
  needs: string[];
  // Booked by the client, with what they want the videographer to know.
  booked: boolean;
  note: string | null;
  clientName: string;
  face: string | null;
  videographer: string | null;
  // It has started: the footage can come in.
  started: boolean;
  videos: { id: string; title: string; files: number; done: boolean; scriptApproved: boolean }[];
};

const tint = (c: string) => ({ "--tint": c }) as CSSProperties;

// The shoots whose footage is still expected, first; then the ones to come, by day.
export function ShootList({ waiting, coming }: { waiting: ShootGroup[]; coming: ShootGroup[] }) {
  const local = useHydrated();
  const t = useT();
  // By the viewer's own calendar day, so a shoot never lands on the wrong date.
  const byDay = new Map<string, ShootGroup[]>();
  for (const s of coming) {
    const day = formatDate(s.startsAt, "day", local, t.lang);
    byDay.set(day, [...(byDay.get(day) ?? []), s]);
  }
  return (
    <div className="flex flex-col gap-9">
      {waiting.length > 0 && (
        <section>
          <h2 className="mb-3.5 text-[22px] font-semibold tracking-[-0.02em] text-ink">{t("Footage to hand over", "Images à remettre")}</h2>
          <ul className="flex flex-col gap-3.5">
            {waiting.map((s) => (
              <ShootCard key={s.key} shoot={s} dated />
            ))}
          </ul>
        </section>
      )}
      {[...byDay.entries()].map(([day, items]) => (
        <section key={day}>
          <h2 className="mb-3.5 text-[22px] font-semibold tracking-[-0.02em] text-ink first-letter:uppercase">{day}</h2>
          <ul className="flex flex-col gap-3.5">
            {items.map((s) => (
              <ShootCard key={s.key} shoot={s} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ShootCard({ shoot: s, dated }: { shoot: ShootGroup; dated?: boolean }) {
  const t = useT();
  const local = useHydrated();
  const done = s.videos.filter((v) => v.done).length;
  const allDone = done === s.videos.length;
  const next = s.videos.find((v) => !v.done) ?? s.videos[0];
  return (
    <li className="lg rounded-[28px] p-4 @min-[40rem]:p-5" style={tint(s.started && !allDone ? "var(--accent)" : "transparent")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <PageFace src={s.face} name={s.clientName} size={52} />
        <div className="min-w-0 flex-1 basis-48">
          <h3 className="truncate text-[19px] font-semibold tracking-[-0.018em] text-ink">{s.clientName}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-[14px] text-ink-2">
            <span className="flex items-center gap-1.5">
              <Clock size={14} aria-hidden />
              {`${dated ? `${formatDate(s.startsAt, "dayMonth", local, t.lang)}, ` : ""}${formatDate(s.startsAt, "time", local, t.lang)}${s.endsAt ? `–${formatDate(s.endsAt, "time", local, t.lang)}` : ""}`}
            </span>
            {s.location && (
              <span className="flex min-w-0 items-center gap-1.5">
                <MapPin size={14} className="shrink-0" aria-hidden /> <span className="min-w-0 truncate">{s.location}</span>
              </span>
            )}
            {s.videographer && <span>{s.videographer}</span>}
            {s.booked && (
              <span className="flex items-center gap-1.5 text-accent">
                <CalendarCheck size={14} aria-hidden /> {t("Booked by the client", "Réservé par le client")}
              </span>
            )}
          </p>
        </div>
        {allDone ? (
          <Link href={`/shoots/drop/${next.id}`} className="flex h-11 items-center gap-2 rounded-full bg-success-soft px-5 text-[15px] font-semibold text-success hover:brightness-125">
            <Check size={17} strokeWidth={3} aria-hidden /> {t("Footage is in", "Images remises")}
          </Link>
        ) : (
          <Link href={`/shoots/drop/${next.id}`} className={cx(buttonClass(s.started ? "primary" : "secondary"), "!h-11 !px-5 !text-[15px]")}>
            <UploadCloud size={18} aria-hidden /> {done > 0 ? t(`Hand over the footage · ${done}/${s.videos.length}`, `Remettre les images · ${done}/${s.videos.length}`) : t("Hand over the footage", "Remettre les images")}
          </Link>
        )}
      </div>
      {(s.needs.length > 0 || s.note) && (
        <div className="mt-3.5 flex flex-col gap-1.5 text-[14px] text-ink-2">
          {s.needs.length > 0 && (
            <p className="flex items-start gap-2">
              <Package size={15} className="mt-[3px] shrink-0" aria-label={t("Bring", "À apporter")} /> {s.needs.join(" · ")}
            </p>
          )}
          {s.note && (
            <p className="flex items-start gap-2">
              <MessageCircle size={15} className="mt-[3px] shrink-0" aria-label={t("Client's note", "Note du client")} /> {s.note}
            </p>
          )}
        </div>
      )}
      <ol className="mt-4 grid grid-cols-1 gap-1 @min-[60rem]:grid-cols-2">
        {s.videos.map((v, i) => (
          <li key={v.id}>
            <Link href={`/shoots/${v.id}`} className="group flex items-center gap-3 rounded-[18px] p-2 pr-3 hover:bg-white/[0.07]">
              <span className="drop-number !h-9 !w-9 !text-[14px]" data-state={dropState(v)}>
                {v.done ? <Check size={15} strokeWidth={3} aria-hidden /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-ink">{v.title}</span>
                {!v.scriptApproved && !v.done && (
                  <span className="flex items-center gap-1.5 text-[13px] text-warning">
                    <TriangleAlert size={13} aria-hidden /> {t("Script not approved yet", "Script pas encore approuvé")}
                  </span>
                )}
              </span>
              <ArrowRight size={16} className="shrink-0 text-ink-2 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </li>
  );
}
