import { requireApp } from "@/lib/brand-server";
import Link from "next/link";
import type { Metadata } from "next";
import { requireRole, displayName } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { clientFaces } from "@/lib/client-pictures";
import { ShootList, type ShootRow } from "./shoot-list";
import { WindowPage } from "@/components/desktop/window-page";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Shoots", "Tournages") };
}

export default async function ShootsPage() {
  const t = await getT();
  await requireApp("shoots");
  const viewer = await requireRole("videographer", "admin");
  const supabase = await createClient();
  const since = startOfYesterday();
  const [{ data: shoots }, { data: unscheduled }, faces] = await Promise.all([
    supabase
      .from("shoots")
      .select(
        "id, starts_at, ends_at, location, needs, booked_by, client_note, video:videos(id, title, status, client:clients(id, name), videographer:profiles!videos_videographer_id_fkey(full_name, email), scripts(status))",
      )
      .gte("starts_at", since)
      .order("starts_at"),
    supabase.from("videos").select("id, title, client:clients(name), shoots(id)").eq("status", "shoot"),
    clientFaces(),
  ]);

  const waiting = (unscheduled ?? []).filter((v) => v.shoots.length === 0);

  const rows: ShootRow[] = (shoots ?? []).flatMap((s) =>
    s.video
      ? [
          {
            id: s.id,
            startsAt: s.starts_at,
            endsAt: s.ends_at,
            location: s.location,
            needs: s.needs,
            booked: !!s.booked_by,
            note: s.client_note,
            videoId: s.video.id,
            videoTitle: s.video.title,
            clientName: s.video.client?.name ?? "",
            face: (s.video.client && faces.get(s.video.client.id)) ?? null,
            scriptApproved: s.video.scripts?.status === "approved",
            videographer: viewer.role === "admin" && s.video.videographer ? displayName(s.video.videographer) : null,
          },
        ]
      : [],
  );

  return (
    <WindowPage>
      <PageHeader
        title={t("Shoot calendar", "Calendrier des tournages")}
        description={
          viewer.role === "admin"
            ? t("Every upcoming shoot across the studio.", "Tous les tournages à venir du studio.")
            : t("Your upcoming shoots, with the script and shot list for each.", "Vos tournages à venir, avec le script et la liste de plans de chacun.")
        }
        actions={
          viewer.role === "videographer" ? (
            <LinkButton href="/shoots/availability" variant="secondary">
              {t("My availability", "Mes disponibilités")}
            </LinkButton>
          ) : undefined
        }
      />
      {rows.length === 0 ? (
        <EmptyState title={t("No upcoming shoots", "Aucun tournage à venir")}>{t("New shoots appear here as soon as they're scheduled.", "Les nouveaux tournages apparaissent ici dès qu'ils sont planifiés.")}</EmptyState>
      ) : (
        <ShootList shoots={rows} />
      )}
      {viewer.role === "admin" && waiting.length > 0 && (
        <section className="mt-10">
          <h2 className="kicker mb-3">{t("Ready to shoot, not scheduled", "Prêtes à tourner, non planifiées")}</h2>
          <ul className="flex flex-wrap gap-2">
            {waiting.map((v) => (
              <li key={v.id}>
                <Link href={`/videos/${v.id}`} className="inline-flex rounded-xl frost px-3 py-2 text-[13px] hover:border-line-strong">
                  {v.client?.name} · {v.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </WindowPage>
  );
}

// Keep yesterday's shoots visible so a late footage drop is easy to find.
function startOfYesterday() {
  return new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString();
}
