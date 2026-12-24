import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { CalendarX2, Clock, Star } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { requireApp } from "@/lib/brand-server";
import { clientFaces } from "@/lib/client-pictures";
import { getT } from "@/lib/i18n-server";
import { agencyDb } from "@/lib/supabase/agency";
import { Avatar, EmptyState, PageHeader, cx } from "@/components/ui";
import { PageFace } from "@/components/analytics/page-face";
import { LocalDate } from "@/components/local-date";
import { Stars } from "@/components/shoots/stars";
import { WindowPage } from "@/components/desktop/window-page";
import { ARRIVAL_LABEL, STARS, STAR_LABEL, starNumber, summarize, type Arrival } from "@/lib/shoots/rating";
import { allRatings } from "@/lib/shoots/rating-data";
import { ShootsNav } from "../nav";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Ratings", "Évaluations") };
}

const ARRIVAL_COLOR: Record<Arrival, string> = { on_time: "text-success", late: "text-warning", very_late: "text-danger" };

// What the clients said after their shoots: each videographer's averages, then every answer.
export default async function RatingsPage() {
  await requireApp("shoots");
  await requireRole("admin");
  const t = await getT();
  const fr = t.lang === "fr";
  const [{ rows, names }, faces] = await Promise.all([agencyDb().then(allRatings), clientFaces()]);
  const crew = [...names]
    .map(([id, name]) => ({ id, name, summary: summarize(rows.filter((r) => r.videographerId === id)) }))
    .flatMap((c) => (c.summary ? [{ ...c, summary: c.summary }] : []))
    .sort((a, b) => b.summary.count - a.summary.count || a.name.localeCompare(b.name));
  const outOf = (n: number) => t(`${starNumber(n, fr)} out of 5`, `${starNumber(n, fr)} sur 5`);

  return (
    <WindowPage>
      <PageHeader title={t("Ratings", "Évaluations")} description={t("What clients say after their shoot. Only managers see this.", "Ce que les clients disent après leur tournage. Seuls les gestionnaires voient ceci.")} />
      <ShootsNav active="ratings" t={t} />
      {rows.length === 0 ? (
        <EmptyState title={t("No ratings yet", "Aucune évaluation pour l'instant")}>{t("Clients are asked right after each shoot.", "Les clients sont invités à répondre juste après chaque tournage.")}</EmptyState>
      ) : (
        <div className="flex flex-col gap-8">
          {crew.length > 0 && (
            <ul className={cx("grid grid-cols-1 gap-4", crew.length > 1 && "@min-[56rem]:grid-cols-2")}>
              {crew.map(({ id, name, summary }) => (
                <li key={id} className="lg rounded-[30px] p-6" style={{ "--tint": "var(--accent)" } as CSSProperties}>
                  <div className="flex items-center gap-4">
                    <Avatar name={name} size={56} />
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-[20px] font-semibold tracking-[-0.02em] text-ink">{name}</h2>
                      <p className="text-[14px] text-ink-2">{t(summary.count === 1 ? "1 shoot" : `${summary.count} shoots`, summary.count === 1 ? "1 tournage" : `${summary.count} tournages`)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[46px] leading-none font-bold tracking-[-0.045em] text-ink tabular-nums">{starNumber(summary.overall, fr)}</p>
                      <Stars value={summary.overall} label={outOf(summary.overall)} size={16} className="mt-1.5" />
                    </div>
                  </div>
                  <dl className="mt-6 flex flex-col gap-3">
                    <Bar label={t("On time", "À l'heure")} value={`${Math.round(summary.onTime * 100)}${fr ? " %" : "%"}`} part={summary.onTime} color="var(--success)" />
                    {STARS.filter((k) => k !== "overall").map((k) => (
                      <Bar key={k} label={t(STAR_LABEL[k])} value={starNumber(summary.stars[k], fr)} part={summary.stars[k] / 5} color="var(--accent)" />
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          )}
          <ul className="flex flex-col gap-3">
            {rows.slice(0, 100).map((r) => (
              <li key={r.id} className="lg-row rounded-[24px] p-4 @min-[44rem]:px-5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <PageFace src={faces.get(r.clientId) ?? null} name={r.client} size={44} />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="truncate text-[16px] font-semibold text-ink">{r.client}</p>
                    <p className="text-[13.5px] text-ink-2">
                      {names.get(r.videographerId)} · <LocalDate value={r.startsAt} preset="day" />
                    </p>
                  </div>
                  {r.held && r.arrival && r.overall ? (
                    <>
                      <span className={cx("flex items-center gap-1.5 text-[14px] font-medium", ARRIVAL_COLOR[r.arrival])}>
                        <Clock size={16} aria-hidden /> {t(ARRIVAL_LABEL[r.arrival])}
                      </span>
                      <Stars value={r.overall} label={outOf(r.overall)} size={20} />
                    </>
                  ) : (
                    <span className="flex items-center gap-1.5 text-[14px] font-medium text-danger">
                      <CalendarX2 size={16} aria-hidden /> {t("The shoot didn't happen", "Le tournage n'a pas eu lieu")}
                    </span>
                  )}
                </div>
                {r.held && (
                  <p className="mt-3 flex flex-wrap gap-2 @min-[44rem]:pl-[60px]">
                    {STARS.filter((k) => k !== "overall").map((k) => (
                      <span key={k} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1 text-[13px] text-ink-2">
                        {t(STAR_LABEL[k])}
                        <span className="inline-flex items-center gap-0.5 font-semibold text-ink tabular-nums">
                          {r[k]}
                          <Star size={12} fill="currentColor" strokeWidth={0} className="text-accent" aria-hidden />
                        </span>
                      </span>
                    ))}
                  </p>
                )}
                {r.comment && <p className="mt-3 text-[16px] leading-relaxed whitespace-pre-line text-ink @min-[44rem]:pl-[60px]">{fr ? `«\u00a0${r.comment}\u00a0»` : `“${r.comment}”`}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </WindowPage>
  );
}

function Bar({ label, value, part, color }: { label: string; value: string; part: number; color: string }) {
  return (
    <div className="flex items-center gap-4">
      <dt className="w-[9.5rem] shrink-0 text-[14.5px] text-ink-2">{label}</dt>
      <dd className="flex min-w-0 flex-1 items-center gap-3.5">
        <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.09]">
          <span className="block h-full rounded-full" style={{ width: `${part * 100}%`, background: color }} />
        </span>
        <span className="w-12 text-right text-[15px] font-semibold text-ink tabular-nums">{value}</span>
      </dd>
    </div>
  );
}
