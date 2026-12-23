import { getBrand, requireApp } from "@/lib/brand-server";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Clapperboard } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FORMAT_LABEL } from "@/lib/workflow";
import { AutoRefresh } from "@/components/auto-refresh";
import { LocalDate } from "@/components/local-date";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { DeleteButton } from "@/components/delete-button";
import { deleteVideo } from "@/app/actions/studio";
import { videoAsk } from "@/lib/delete-words";
import { WindowPage } from "@/components/desktop/window-page";
import { agencyDb } from "@/lib/supabase/agency";
import { signedUrls } from "@/lib/storage";
import { brandChoices } from "@/lib/video-style";
import { madeStatus } from "./status";
import { NewVideoForm } from "./forms";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Make a video", "Faire une vidéo") };
}

export default async function MakePage() {
  const t = await getT();
  await requireApp("make");
  const viewer = await requireRole("admin", "editor");
  const supabase = await createClient();
  const [{ data: videos }, { data: clients }, brands, brand] = await Promise.all([
    supabase
      .from("videos")
      .select("id, title, format, aspect, updated_at, client:clients(name), versions(number, created_at), edit_jobs(status, progress, created_at), footage(id), thumbnails(storage_path, picked)")
      .eq("internal", true)
      .order("updated_at", { ascending: false }),
    supabase.from("clients").select("id, name").order("name"),
    brandChoices(await agencyDb()),
    getBrand(),
  ]);
  const rows = (videos ?? []).map((v) => ({ ...v, state: madeStatus(v), cover: v.thumbnails.find((x) => x.picked)?.storage_path }));
  const covers = await signedUrls("versions", rows.flatMap((r) => (r.cover ? [r.cover] : [])));
  const looks = new Map(brands.map((b) => [b.id, b.look.colors]));
  const tiles = (clients ?? []).map((c) => {
    const look = looks.get(c.id);
    return { id: c.id, name: c.name, colors: look ? [...new Set([look.background, look.highlight, look.title])] : [] };
  });

  return (
    <WindowPage>
      <PageHeader
        title={t("Make a video", "Faire une vidéo")}
        description={t("Footage in, finished video out, without the client steps. Only the team sees these videos.", "Des images en entrée, une vidéo finie en sortie, sans les étapes client. Seule l'équipe voit ces vidéos.")}
      />
      {rows.some((r) => r.state.busy) && <AutoRefresh seconds={10} />}
      <div className="grid items-start gap-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="@min-[64rem]:order-2">
          <CardHeader title={t("New video", "Nouvelle vidéo")} />
          <div className="p-5">
            <NewVideoForm clients={tiles} studio={brand.studio} />
          </div>
        </Card>
        <Card className="min-w-0">
          <CardHeader title={t("Videos", "Vidéos")} description={rows.length ? t(`${rows.length} made here`, `${rows.length} faite${rows.length > 1 ? "s" : ""} ici`) : undefined} />
          {!rows.length ? (
            <div className="p-5">
              <EmptyState title={t("Nothing made yet", "Aucune vidéo pour l'instant")}>
                {t("Name a video, add the footage, say what you want: the engine makes it.", "Nommez une vidéo, ajoutez les images, dites ce que vous voulez : le moteur la fait.")}
              </EmptyState>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {rows.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center px-3 transition-colors hover:bg-white/[0.04] has-[[role=group]]:pb-3">
                  <Link href={`/make/${v.id}`} className="flex min-w-0 flex-1 items-center gap-3 px-2 py-3">
                    <span className="grid h-14 w-10 shrink-0 place-items-center overflow-hidden rounded-[9px] bg-white/[0.06] text-muted shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.14)]" aria-hidden>
                      {v.cover && covers.get(v.cover) ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a signed link to the studio's own file
                        <img src={covers.get(v.cover)} alt="" loading="lazy" className="h-full w-full object-cover" />
                      ) : (
                        <Clapperboard size={16} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{v.title}</p>
                      <p className="mt-0.5 truncate text-[12.5px] text-muted">
                        {v.client?.name ?? t("The studio", "Le studio")} · {t(FORMAT_LABEL[v.format])} · {v.aspect} · <LocalDate value={v.updated_at} preset="short" />
                      </p>
                    </div>
                    <Badge tone={v.state.tone}>{t(v.state.label)}</Badge>
                    <ChevronRight size={15} className="shrink-0 text-muted" aria-hidden />
                  </Link>
                  {viewer.role === "admin" && <DeleteButton action={deleteVideo} field="videoId" id={v.id} bin label={t(`Delete ${v.title}`, `Supprimer ${v.title}`)} ask={videoAsk(t)} />}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </WindowPage>
  );
}
