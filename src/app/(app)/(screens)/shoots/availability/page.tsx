import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { requireApp } from "@/lib/brand-server";
import { agencyDb } from "@/lib/supabase/agency";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { getT } from "@/lib/i18n-server";
import { DEFAULT_SHOOT_CALENDAR } from "@/lib/shoots/booking";
import { shootCalendar } from "@/lib/shoots/booking-data";
import { AvailabilityForm } from "./form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("My availability", "Mes disponibilités") };
}

// The clock, read once per request.
const nowMs = () => Date.now();

// The hours a videographer opens to clients: clients pick a free time in them for the videos
// waiting to be filmed, and the videographer is told.
export default async function AvailabilityPage() {
  await requireApp("shoots");
  const viewer = await requireRole("videographer");
  const db = await agencyDb();
  const [saved, { data: booked }, t] = await Promise.all([
    shootCalendar(db, viewer.id),
    db
      .from("shoots")
      .select("id, starts_at, video_id, videos!inner(title, videographer_id, clients(name))")
      .eq("videos.videographer_id", viewer.id)
      .not("booked_by", "is", null)
      .gte("starts_at", new Date(nowMs()).toISOString())
      .order("starts_at")
      .limit(12),
    getT(),
  ]);
  return (
    <WindowPage>
      <PageHeader
        eyebrow={
          <Link href="/shoots" className="hover:text-ink">
            {t("Shoot calendar", "Calendrier des tournages")}
          </Link>
        }
        title={t("My availability", "Mes disponibilités")}
        description={t("Clients pick a free time in these hours. You get a notification for each shoot they book.", "Les clients choisissent une heure libre dans ces plages. Vous recevez une notification pour chaque tournage réservé.")}
      />
      <div className="grid gap-5 @min-[62rem]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title={t("Your hours for clients", "Vos heures pour les clients")} description={t("What's already in your calendar and your other shoots is never offered.", "Ce qui est déjà dans votre calendrier et vos autres tournages ne sont jamais proposés.")} />
          <div className="p-5">
            <AvailabilityForm calendar={saved ?? { ...DEFAULT_SHOOT_CALENDAR, timezone: "" }} />
          </div>
        </Card>
        <Card className="self-start">
          <CardHeader title={t("Booked by clients", "Réservés par les clients")} />
          {(booked ?? []).length ? (
            <ul className="divide-y divide-white/[0.06]">
              {(booked ?? []).map((b) => (
                <li key={b.id}>
                  <Link href={`/shoots/${b.video_id}`} className="flex items-center gap-3 px-5 py-3 text-[13.5px] hover:bg-white/[0.03]">
                    <span className="min-w-0 flex-1 truncate text-ink">
                      {b.videos?.clients?.name} · {b.videos?.title}
                    </span>
                    <span className="shrink-0 text-[12.5px] text-muted">
                      <LocalDate value={b.starts_at} preset="short" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-5 text-[13px] text-muted">{t("Nothing booked yet.", "Aucune réservation pour l'instant.")}</p>
          )}
        </Card>
      </div>
    </WindowPage>
  );
}
