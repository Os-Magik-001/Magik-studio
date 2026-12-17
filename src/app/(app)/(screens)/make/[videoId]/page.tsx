import { requireApp } from "@/lib/brand-server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Download, ExternalLink } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { visibleVideo } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { signedUrls } from "@/lib/storage";
import { driveServiceEmail } from "@/lib/drive";
import { friendlyError } from "@/lib/errors";
import { FORMAT_LABEL, formatBytes } from "@/lib/workflow";
import { parseBrandType, parseTypography, typographyFromBrand, typographyFromKit } from "@/lib/typography";
import { asCharte } from "@/lib/agent-types";
import { videoTitle } from "@/lib/titles";
import { AutoRefresh } from "@/components/auto-refresh";
import { LocalDate } from "@/components/local-date";
import { Badge, Card, CardHeader, EmptyState, PageHeader, buttonClass, cx } from "@/components/ui";
import { DeleteButton } from "@/components/delete-button";
import { videoAsk } from "@/lib/delete-words";
import { WindowPage } from "@/components/desktop/window-page";
import { deleteVideo } from "@/app/actions/studio";
import { cancelEditJob, deleteFootage, retryEditJob } from "@/app/actions/workflow";
import { FootageDrop } from "@/app/(app)/(screens)/videos/[videoId]/forms";
import { madeStatus } from "../status";
import { MakeForm } from "./forms";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata({ params }: { params: Promise<{ videoId: string }> }): Promise<Metadata> {
  const [{ videoId }, t] = await Promise.all([params, getT()]);
  return videoTitle(videoId, t("Make a video", "Faire une vidéo"));
}

const TWO_HOURS = 2 * 3600;
const slug = (s: string) => s.normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_").slice(0, 60) || "video";

export default async function MadeVideoPage({ params, searchParams }: { params: Promise<{ videoId: string }>; searchParams: Promise<{ v?: string }> }) {
  await requireApp("make");
  const [{ videoId }, { v }, t] = await Promise.all([params, searchParams, getT()]);
  const viewer = await requireRole("admin", "editor");
  const video = await visibleVideo(videoId);
  if (!video) notFound();
  // A client's video goes through the client steps on its own page.
  if (!video.internal) redirect(`/videos/${videoId}`);

  const supabase = await createClient();
  const clientId = video.client_id;
  const none = Promise.resolve({ data: null });
  const [{ data: client }, { data: kit }, { data: footage }, { data: jobs }, { data: versions }, { data: script }, { data: typed }, { data: strategy }] = await Promise.all([
    clientId ? supabase.from("clients").select("name").eq("id", clientId).maybeSingle() : none,
    clientId ? supabase.from("brand_kits").select("fonts, colors").eq("client_id", clientId).maybeSingle() : none,
    supabase.from("footage").select("*").eq("video_id", videoId).order("created_at"),
    supabase.from("edit_jobs").select("*").eq("video_id", videoId).order("created_at", { ascending: false }).limit(10),
    supabase.from("versions").select("id, number, storage_path, file_name, notes, created_at").eq("video_id", videoId).order("number", { ascending: false }),
    supabase.from("scripts").select("body").eq("video_id", videoId).maybeSingle(),
    // Fonts and colors: this video's, else the latest the team picked for the same client.
    supabase
      .from("videos")
      .select("id, typography")
      .match(clientId ? { client_id: clientId } : { id: videoId })
      .not("typography", "is", null)
      .order("updated_at", { ascending: false })
      .limit(10),
    clientId ? supabase.from("brand_strategies").select("charte").eq("client_id", clientId).maybeSingle() : none,
  ]);

  const all = versions ?? [];
  const shown = all.find((x) => x.id === v) ?? all[0] ?? null;
  const state = madeStatus({ versions: all, edit_jobs: jobs ?? [], footage: footage ?? [] });
  const open = (jobs ?? []).find((j) => j.status === "queued" || j.status === "running");
  const failed = state.label.en === "Failed" ? jobs?.[0] : null;

  const admin = await agencyDb();
  const [footageUrls, play, download] = await Promise.all([
    signedUrls("footage", (footage ?? []).flatMap((f) => (f.storage_path ? [f.storage_path] : []))),
    shown ? signedUrls("versions", [shown.storage_path]).then((m) => m.get(shown.storage_path) ?? null) : null,
    shown
      ? admin.storage
          .from("versions")
          .createSignedUrl(shown.storage_path, TWO_HOURS, { download: `${slug(video.title)}_v${shown.number}.mp4` })
          .then(({ data }) => data?.signedUrl ?? null)
      : null,
  ]);

  // The brand's own fonts and colors, as the strategist chose them, else the kit's.
  const brandType = parseBrandType(asCharte(strategy?.charte)?.type);
  const kitTypography = brandType || (kit && (kit.fonts.length || kit.colors.length)) ? typographyFromBrand(brandType, kit) : null;
  const type = {
    initial: parseTypography((typed ?? []).find((x) => x.id === videoId)?.typography) ?? parseTypography(typed?.[0]?.typography) ?? kitTypography ?? typographyFromKit(null),
    brandKit: kitTypography,
    title: video.title,
    clientName: client?.name ?? (await getBrand()).studio,
  };
  const portrait = video.aspect === "9:16";

  return (
    <WindowPage>
      <PageHeader
        eyebrow={<Link href="/make">{t("Make a video", "Faire une vidéo")}</Link>}
        title={video.title}
        description={`${client?.name ?? t("The studio's own", "Pour le studio")} · ${t(FORMAT_LABEL[video.format])} · ${video.aspect}`}
        actions={
          <>
            <Badge tone={state.tone}>{t(state.label)}</Badge>
            {viewer.role === "admin" && (
              <DeleteButton action={deleteVideo} field="videoId" id={video.id} to="/make" label={t("Delete", "Supprimer")} ask={videoAsk(t)} />
            )}
          </>
        }
      />
      {open && <AutoRefresh seconds={6} />}

      <div className="grid items-start gap-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex min-w-0 flex-col gap-6">
          {(open || failed) && (
            <Card className="overflow-hidden">
              {open && (
                <div className="flex items-center gap-3 px-5 py-3.5 text-[13px]">
                  <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-ink">
                    {open.status === "queued"
                      ? t("Waiting for the edit engine", "En attente du moteur de montage")
                      : t(`Making v${(all[0]?.number ?? 0) + 1}: ${open.progress ?? "starting"}…`, `Création de la v${(all[0]?.number ?? 0) + 1} : ${open.progress ?? "démarrage"}…`)}
                  </span>
                  <form action={cancelEditJob}>
                    <input type="hidden" name="jobId" value={open.id} />
                    <button className="text-xs text-muted hover:text-danger">{t("Cancel", "Annuler")}</button>
                  </form>
                </div>
              )}
              {failed && (
                <div className="flex items-start gap-3 px-5 py-3.5 text-[13px]">
                  <p className="min-w-0 flex-1 text-danger">{friendlyError(failed.error, t.lang) ?? t("The engine couldn't finish.", "Le moteur n'a pas pu terminer.")}</p>
                  <form action={retryEditJob}>
                    <input type="hidden" name="jobId" value={failed.id} />
                    <button className="text-xs font-medium text-accent hover:underline">{t("Try again", "Réessayer")}</button>
                  </form>
                </div>
              )}
            </Card>
          )}

          {shown && play ? (
            <Card className="overflow-hidden">
              <div className="flex flex-col gap-4 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  {all.map((x) => (
                    <Link
                      key={x.id}
                      href={`/make/${video.id}?v=${x.id}`}
                      replace
                      className={cx(
                        "inline-flex h-8 items-center rounded-full border px-3 text-[12.5px] font-medium",
                        x.id === shown.id ? "border-accent/70 bg-accent-soft text-ink" : "border-white/10 text-ink-2 hover:border-white/25 hover:text-ink",
                      )}
                    >
                      v{x.number}
                    </Link>
                  ))}
                  {download && (
                    <a href={download} className={cx(buttonClass("secondary", "sm"), "ml-auto")}>
                      <Download size={14} aria-hidden /> {t("Download", "Télécharger")} v{shown.number}
                    </a>
                  )}
                </div>
                <video
                  key={shown.id}
                  src={play}
                  controls
                  playsInline
                  preload="metadata"
                  className={cx("mx-auto rounded-[14px] bg-black", portrait ? "h-[min(64vh,680px)] max-w-full" : "w-full")}
                  style={{ aspectRatio: video.aspect.replace(":", " / ") }}
                />
                <p className="text-[12.5px] text-muted">
                  <LocalDate value={shown.created_at} preset="short" prefix={t(`v${shown.number} · made `, `v${shown.number} · faite le `)} />
                  {shown.notes && <span className="mt-1 line-clamp-3 block whitespace-pre-wrap text-ink-2">{shown.notes}</span>}
                </p>
              </div>
            </Card>
          ) : open ? (
            <Card>
              <div className="p-5">
                <EmptyState title={t("The engine is making it", "Le moteur la fait")}>{t("The video shows here when it's ready.", "La vidéo s'affiche ici quand elle est prête.")}</EmptyState>
              </div>
            </Card>
          ) : (
            <Card>
              <CardHeader title={t("Make it", "La faire")} description={t("The engine cuts the footage, picks the music and sets the titles and captions.", "Le moteur monte les images, choisit la musique et place les titres et les sous-titres.")} />
              <div className="p-5">
                <MakeForm videoId={video.id} changes={false} script={script?.body ?? ""} notes={jobs?.[0]?.instructions ?? ""} type={type} blocked={!footage?.length ? t("Add the footage first.", "Ajoutez d'abord les images.") : undefined} />
              </div>
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {all.length > 0 && (
            <Card>
              <CardHeader title={t("Changes", "Modifications")} description={t(`The engine starts from v${all[0].number}.`, `Le moteur part de la v${all[0].number}.`)} />
              <div className="p-5">
                <MakeForm key={all[0].id} videoId={video.id} changes script="" type={type} blocked={open ? t("The engine is on it.", "Le moteur s'en occupe.") : undefined} />
              </div>
            </Card>
          )}

          <Card>
            <CardHeader
              title={t("Footage", "Images")}
              description={
                footage?.length
                  ? t(`${footage.length} ${footage.length === 1 ? "file" : "files"}`, `${footage.length} fichier${footage.length > 1 ? "s" : ""}`)
                  : t("Camera files go through Google Drive.", "Les fichiers de caméra passent par Google Drive.")
              }
            />
            <div className="flex flex-col gap-4 p-5">
              {!!footage?.length && (
                <ul className="flex flex-col gap-2">
                  {footage.map((f) => (
                    <li key={f.id} className="flex items-center gap-2 text-[13px]">
                      <span className="min-w-0 flex-1 truncate text-ink" title={f.file_name}>
                        {f.file_name}
                      </span>
                      <span className="text-muted">{formatBytes(f.size_bytes)}</span>
                      {f.drive_url ? (
                        <a href={f.drive_url} target="_blank" rel="noreferrer" className={buttonClass("ghost", "sm")} aria-label={t(`Open ${f.file_name} in Google Drive`, `Ouvrir ${f.file_name} dans Google Drive`)}>
                          <ExternalLink size={14} />
                        </a>
                      ) : (
                        f.storage_path &&
                        footageUrls.get(f.storage_path) && (
                          <a href={footageUrls.get(f.storage_path)} className={buttonClass("ghost", "sm")} aria-label={t(`Download ${f.file_name}`, `Télécharger ${f.file_name}`)}>
                            <Download size={14} />
                          </a>
                        )
                      )}
                      <DeleteButton
                        action={deleteFootage}
                        field="footageId"
                        id={f.id}
                        bin
                        label={t(`Delete ${f.file_name}`, `Supprimer ${f.file_name}`)}
                        ask={f.drive_url ? t("Remove this file from the video? It stays in Google Drive.", "Retirer ce fichier de la vidéo? Il reste dans Google Drive.") : t("Delete this file? It can't be brought back.", "Supprimer ce fichier? Impossible de le récupérer.")}
                      />
                    </li>
                  ))}
                </ul>
              )}
              <FootageDrop videoId={video.id} driveEmail={driveServiceEmail()} />
            </div>
          </Card>
        </div>
      </div>
    </WindowPage>
  );
}
