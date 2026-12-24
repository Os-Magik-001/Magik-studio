import { requireApp } from "@/lib/brand-server";
import Link from "next/link";
import type { Metadata } from "next";
import { requireRole, displayName } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { clientFaces } from "@/lib/client-pictures";
import { footageDone } from "@/lib/shoots/footage-data";
import { ShootList, type ShootGroup } from "./shoot-list";
import { ShootsNav } from "./nav";
import { WindowPage } from "@/components/desktop/window-page";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Shoots", "Tournages") };
}

const DAY = 86_400_000;
// The clock, read once per request.
const nowMs = () => Date.now();

export default async function ShootsPage() {
  const t = await getT();
  await requireApp("shoots");
  const viewer = await requireRole("videographer", "admin");
  const supabase = await createClient();
  const now = nowMs();
  const [{ data: shoots }, { data: unscheduled }, faces] = await Promise.all([
    supabase
      .from("shoots")
      .select(
        "id, starts_at, ends_at, location, needs, booked_by, client_note, video:videos!inner(id, title, status, internal, created_at, footage_complete_at, client:clients(id, name), videographer:profiles!videos_videographer_id_fkey(id, full_name, email), scripts(status), footage(count))",
      )
      .eq("video.internal", false)
      // Two months back: footage still missing stays in sight until it is handed over.
      .gte("starts_at", new Date(now - 60 * DAY).toISOString())
      .order("starts_at")
      .limit(1000),
    supabase.from("videos").select("id, title, client:clients(name), shoots(id)").eq("status", "shoot"),
    clientFaces(),
  ]);

  // The videos filmed at the same time for the same client are one shoot.
  const groups = new Map<string, ShootGroup & { ids: Map<string, { created: string }> }>();
  for (const s of shoots ?? []) {
    const v = s.video;
    if (!v?.client) continue;
    const key = `${v.client.id}|${s.starts_at}|${v.videographer?.id ?? ""}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        startsAt: s.starts_at,
        endsAt: s.ends_at,
        location: s.location,
        needs: [],
        booked: false,
        note: null,
        clientName: v.client.name,
        face: faces.get(v.client.id) ?? null,
        videographer: viewer.role === "admin" && v.videographer ? displayName(v.videographer) : null,
        started: Date.parse(s.starts_at) <= now,
        videos: [],
        ids: new Map(),
      };
      groups.set(key, g);
    }
    if (g.ids.has(v.id)) continue;
    g.ids.set(v.id, { created: v.created_at });
    g.videos.push({ id: v.id, title: v.title, files: v.footage?.[0]?.count ?? 0, done: footageDone(v), scriptApproved: v.scripts?.status === "approved" });
    if (s.needs && !g.needs.includes(s.needs)) g.needs.push(s.needs);
    g.booked ||= !!s.booked_by;
    g.note ??= s.client_note;
  }
  const all: ShootGroup[] = [...groups.values()].map(({ ids, ...g }) => ({
    ...g,
    videos: g.videos.sort((a, b) => ids.get(a.id)!.created.localeCompare(ids.get(b.id)!.created) || a.title.localeCompare(b.title, undefined, { numeric: true })),
  }));
  const missing = (g: ShootGroup) => g.started && g.videos.some((v) => !v.done);
  const waiting = all.filter(missing).reverse();
  // A shoot of today or yesterday whose footage is in stays a day, to check it.
  const coming = all.filter((g) => !missing(g) && Date.parse(g.startsAt) >= now - DAY);
  const unplanned = (unscheduled ?? []).filter((v) => v.shoots.length === 0);

  return (
    <WindowPage>
      <PageHeader
        title={t("Shoots", "Tournages")}
        description={
          viewer.role === "admin"
            ? t("Every shoot of the studio, and the footage still expected.", "Tous les tournages du studio, et les images encore attendues.")
            : t("Film, then hand over the footage one video at a time.", "Filmez, puis remettez les images une vidéo à la fois.")
        }
        actions={
          viewer.role === "videographer" ? (
            <LinkButton href="/shoots/availability" variant="secondary">
              {t("My availability", "Mes disponibilités")}
            </LinkButton>
          ) : undefined
        }
      />
      {viewer.role === "admin" && <ShootsNav active="shoots" t={t} />}
      {waiting.length + coming.length === 0 ? (
        <EmptyState title={t("No upcoming shoots", "Aucun tournage à venir")}>{t("New shoots appear here as soon as they're scheduled.", "Les nouveaux tournages apparaissent ici dès qu'ils sont planifiés.")}</EmptyState>
      ) : (
        <ShootList waiting={waiting} coming={coming} />
      )}
      {viewer.role === "admin" && unplanned.length > 0 && (
        <section className="mt-10">
          <h2 className="kicker mb-3">{t("Ready to shoot, not scheduled", "Prêtes à tourner, non planifiées")}</h2>
          <ul className="flex flex-wrap gap-2">
            {unplanned.map((v) => (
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
