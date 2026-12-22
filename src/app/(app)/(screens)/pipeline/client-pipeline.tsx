import Link from "next/link";
import { CalendarClock, CalendarPlus, Check, Clapperboard, FileText, Film, Megaphone, Sparkles } from "lucide-react";
import type { Viewer } from "@/lib/auth";
import { CLIENT_STAGES, clientVideos, type ClientStage, type ClientVideo } from "@/lib/client-videos";
import { EmptyState, LinkButton, PageHeader, cx } from "@/components/ui";
import { WindowPage } from "@/components/desktop/window-page";
import { getT } from "@/lib/i18n-server";
import { localeOf, type T } from "@/lib/i18n";
import { getBrand } from "@/lib/brand-server";
import { agencyDb } from "@/lib/supabase/agency";
import { bookingOpen } from "@/lib/shoots/booking";
import { clientBooking } from "@/lib/shoots/booking-data";

const ICON: Record<ClientStage, typeof FileText> = {
  script: FileText,
  shoot: Clapperboard,
  edit: Film,
  review: Sparkles,
  approved: Check,
  posted: Megaphone,
};

const order = CLIENT_STAGES.map((s) => s.key);

// The client's Pipeline: every video in its step, from the script to the day it goes out, and
// what's waiting for them. Each card opens the video: its script, its cuts, approve or ask for
// changes.
export async function ClientPipeline({ viewer }: { viewer: Viewer }) {
  const [{ client, videos }, t, brand] = await Promise.all([clientVideos(viewer, false), getT(), getBrand()]);
  // The client books their shoot themselves when their videographer opened hours to clients.
  const booking = viewer.clientId && bookingOpen(brand) ? await clientBooking(await agencyDb(), viewer.clientId) : null;
  const canBook = !!booking && booking.waiting > 0 && booking.crew.length > 0;
  const forYou = videos.filter((v) => v.needsYou);
  const counts = new Map<ClientStage, number>();
  for (const v of videos) counts.set(v.stage, (counts.get(v.stage) ?? 0) + 1);

  return (
    <WindowPage>
      <PageHeader
        eyebrow={client}
        title={t("Pipeline", "Production")}
        description={t("Where each of your videos is, from the script to the day it goes out.", "Où en est chacune de vos vidéos, du script jusqu'à sa publication.")}
        actions={
          booking && (canBook || booking.upcoming.length > 0) ? (
            <LinkButton href="/pipeline/book" variant="secondary">
              {canBook ? t("Book a shoot", "Réserver un tournage") : t("My shoots", "Mes tournages")}
            </LinkButton>
          ) : undefined
        }
      />
      {booking && canBook && (
        <Link href="/pipeline/book" className="frost mb-5 flex items-center gap-3 rounded-[18px] p-4 transition-colors hover:bg-white/[0.07]">
          <CalendarPlus size={20} className="shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-ink">{t("Book your shoot", "Réservez votre tournage")}</span>
            <span className="block text-[12.5px] text-ink-2">
              {t(
                `${booking.waiting} video${booking.waiting > 1 ? "s are" : " is"} waiting to be filmed. Pick a time with your videographer.`,
                `${booking.waiting} vidéo${booking.waiting > 1 ? "s attendent" : " attend"} d'être filmée${booking.waiting > 1 ? "s" : ""}. Choisissez une heure avec votre vidéaste.`,
              )}
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-accent px-3 py-1 text-[12px] font-semibold text-accent-ink">{t("Book", "Réserver")}</span>
        </Link>
      )}
      {videos.length === 0 ? (
        <EmptyState title={t("Your first videos are on their way.", "Vos premières vidéos s'en viennent.")}>{t("As soon as we start, each video shows up here with its script.", "Dès que nous commençons, chaque vidéo apparaît ici avec son script.")}</EmptyState>
      ) : (
        <>
          {/* the steps, with how many videos are at each */}
          <ol className="frost mb-5 grid grid-cols-3 gap-y-3 rounded-[18px] p-4 @min-[44rem]:grid-cols-6">
            {CLIENT_STAGES.map((s, i) => {
              const Icon = ICON[s.key];
              const n = counts.get(s.key) ?? 0;
              return (
                <li key={s.key} className="relative flex flex-col items-center text-center">
                  {i > 0 && <span aria-hidden className="absolute top-[18px] right-1/2 hidden h-px w-full bg-white/10 @min-[44rem]:block" />}
                  <span className={cx("relative z-10 flex h-9 w-9 items-center justify-center rounded-full", n ? "bg-accent text-accent-ink" : "bg-white/[0.08] text-muted")}>
                    <Icon size={16} aria-hidden />
                  </span>
                  <span className="mt-1.5 text-[12.5px] font-semibold text-ink">{t(s.label)}</span>
                  <span className="text-[11.5px] text-muted">{n ? t(`${n} video${n > 1 ? "s" : ""}`, `${n} vidéo${n > 1 ? "s" : ""}`) : t(s.hint)}</span>
                </li>
              );
            })}
          </ol>

          {forYou.length > 0 && (
            <section className="mb-5 rounded-[18px] border border-accent/35 bg-accent-soft p-4">
              <h2 className="mb-2 text-[14px] font-semibold text-accent">
                {t("Waiting for you", "En attente de vous")} · {forYou.length}
              </h2>
              <ul className="grid gap-2 @min-[40rem]:grid-cols-2">
                {forYou.map((v) => (
                  <li key={v.id}>
                    <Link href={hrefOf(v)} className="flex items-center gap-3 rounded-[12px] bg-black/25 px-3 py-2.5 hover:bg-black/35">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium text-ink">{v.title}</span>
                        <span className="block truncate text-[12px] text-ink-2">{v.line}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-accent px-3 py-1 text-[12px] font-semibold text-black">{v.needsYou === "script" ? t("Read the script", "Lire le script") : t("Watch it", "La regarder")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="-mx-1 overflow-x-auto pb-2">
            <div className="grid min-w-[900px] grid-cols-6 gap-3 px-1">
              {CLIENT_STAGES.map((s) => {
                const list = videos.filter((v) => v.stage === s.key);
                return (
                  <section key={s.key} aria-label={t(s.label)} className="flex min-w-0 flex-col gap-2">
                    <header className="flex items-center justify-between px-1">
                      <h3 className="text-[12.5px] font-semibold tracking-wide text-ink-2 uppercase">{t(s.label)}</h3>
                      <span className="text-[12px] text-muted tabular-nums">{list.length}</span>
                    </header>
                    {list.length === 0 ? (
                      <div className="rounded-[14px] border border-dashed border-white/10 px-3 py-6 text-center text-[12px] text-muted">{t("Nothing here", "Rien ici")}</div>
                    ) : (
                      list.map((v) => <Card key={v.id} v={v} t={t} />)
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        </>
      )}
    </WindowPage>
  );
}

const hrefOf = (v: ClientVideo) => `/review/${v.id}${v.needsYou === "cut" && v.version ? `?v=${v.version.id}` : ""}`;

function Card({ v, t }: { v: ClientVideo; t: T }) {
  const step = order.indexOf(v.stage);
  const day = (iso: string) => new Date(iso).toLocaleDateString(localeOf(t.lang), { timeZone: "America/Toronto", month: "short", day: "numeric" });
  return (
    <Link href={hrefOf(v)} className={cx("frost block rounded-[14px] p-3 transition-colors hover:bg-white/[0.07]", v.needsYou && "ring-1 ring-accent/60")}>
      <p className="line-clamp-2 text-[13.5px] font-semibold text-ink">{v.title}</p>
      <p className={cx("mt-1 text-[12px]", v.needsYou ? "font-medium text-accent" : "text-ink-2")}>{v.line}</p>
      {(v.shootAt || v.postAt) && (
        <p className="mt-1.5 flex items-center gap-1 text-[11.5px] text-muted">
          <CalendarClock size={12} aria-hidden />
          {v.postAt ? t(`Posting ${day(v.postAt)}`, `Publication le ${day(v.postAt)}`) : t(`Shoot ${day(v.shootAt!)}`, `Tournage le ${day(v.shootAt!)}`)}
        </p>
      )}
      <span aria-label={t(`Step ${step + 1} of ${order.length}`, `Étape ${step + 1} sur ${order.length}`)} className="mt-2.5 flex gap-1">
        {order.map((k, i) => (
          <span key={k} className={cx("h-1 flex-1 rounded-full", i <= step ? "bg-accent" : "bg-white/10")} />
        ))}
      </span>
    </Link>
  );
}
