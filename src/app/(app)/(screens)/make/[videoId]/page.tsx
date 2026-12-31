import { getBrand, requireApp } from "@/lib/brand-server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Download, ExternalLink } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { readWishes } from "@/lib/edit-wishes";
import { visibleVideo } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { signedUrls } from "@/lib/storage";
import { driveServiceEmail } from "@/lib/drive";
import { friendlyError } from "@/lib/errors";
import { FORMAT_LABEL, formatBytes } from "@/lib/workflow";
import { editorData, videoStyle } from "@/lib/editor-data";
import { Editor } from "@/components/editor/editor";
import { videoTitle } from "@/lib/titles";
import { AutoRefresh } from "@/components/auto-refresh";
import { Badge, Card, CardHeader, EmptyState, PageHeader, buttonClass } from "@/components/ui";
import { DeleteButton } from "@/components/delete-button";
import { videoAsk } from "@/lib/delete-words";
import { WindowPage } from "@/components/desktop/window-page";
import { progressText } from "@/lib/progress";
import { deleteVideo } from "@/app/actions/studio";
import { cancelEditJob, deleteFootage, retryEditJob } from "@/app/actions/workflow";
import { FootageDrop } from "@/app/(app)/(screens)/videos/[videoId]/forms";
import { madeStatus } from "../status";
import { MakeForm } from "./forms";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata({ params }: { params: Promise<{ videoId: string }> }): Promise<Metadata> {
  const [{ videoId }, t] = await Promise.all([params, getT()]);
  return videoTitle(videoId, t("Make a video", "Créer une vidéo"));
}

export default async function MadeVideoPage({ params }: { params: Promise<{ videoId: string }> }) {
  await requireApp("make");
  const [{ videoId }, t] = await Promise.all([params, getT()]);
  const viewer = await requireRole("admin", "editor");
  const video = await visibleVideo(videoId);
  if (!video) notFound();
  // A client's video goes through the client steps on its own page.
  if (!video.internal) redirect(`/videos/${videoId}`);

  const supabase = await createClient();
  const [{ data: client }, { data: footage }, { data: jobs }, { data: versions }, { data: script }, brand] = await Promise.all([
    video.client_id ? supabase.from("clients").select("name").eq("id", video.client_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("footage").select("*").eq("video_id", videoId).order("created_at"),
    supabase.from("edit_jobs").select("*").eq("video_id", videoId).order("created_at", { ascending: false }).limit(10),
    supabase.from("versions").select("number, created_at").eq("video_id", videoId),
    supabase.from("scripts").select("body").eq("video_id", videoId).maybeSingle(),
    getBrand(),
  ]);

  const made = !!versions?.length;
  const state = madeStatus({ versions: versions ?? [], edit_jobs: jobs ?? [], footage: footage ?? [] });
  const open = (jobs ?? []).find((j) => j.status === "queued" || j.status === "running");
  const failed = !made && state.label.en === "Failed" ? jobs?.[0] : null;
  const [footageUrls, editor, style] = await Promise.all([
    signedUrls("footage", (footage ?? []).flatMap((f) => (f.storage_path ? [f.storage_path] : []))),
    made ? editorData(video, brand.studio, t.lang) : null,
    made || open ? null : videoStyle(await agencyDb(), video, brand.studio),
  ]);

  const remove = viewer.role === "admin" && <DeleteButton key="delete" action={deleteVideo} field="videoId" id={video.id} to="/make" label={t("Delete", "Supprimer")} ask={videoAsk(t)} />;
  const files = (
    <div key="files" className="flex flex-col gap-4">
      {!!footage?.length && (
        <ul className="flex flex-col gap-2">
          {footage.map((f) => (
            <li key={f.id} className="flex items-center gap-2 text-[13px]">
              <span className="min-w-0 flex-1 truncate text-ink" title={f.file_name}>
                {f.file_name}
              </span>
              <span className="text-muted">{formatBytes(f.size_bytes, t.lang)}</span>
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
                ask={f.drive_url ? t("Remove this file from the video? It stays in Google Drive.", "Retirer ce fichier de la vidéo ? Il reste dans Google Drive.") : t("Delete this file? It can't be brought back.", "Supprimer ce fichier ? Impossible de le récupérer.")}
              />
            </li>
          ))}
        </ul>
      )}
      <FootageDrop videoId={video.id} driveEmail={driveServiceEmail()} />
    </div>
  );

  if (editor)
    return (
      <WindowPage>
        <Editor data={editor} back={{ href: "/make", label: client?.name ?? t("Make a video", "Créer une vidéo") }} actions={remove} footage={files} />
      </WindowPage>
    );

  return (
    <WindowPage>
      <PageHeader
        eyebrow={<Link href="/make">{t("Make a video", "Créer une vidéo")}</Link>}
        title={video.title}
        description={`${client?.name ?? t("The studio's own", "Pour le studio")} · ${t(FORMAT_LABEL[video.format])} · ${video.aspect}`}
        actions={
          <>
            <Badge tone={state.tone}>{t(state.label)}</Badge>
            {remove}
          </>
        }
      />
      <div className="grid items-start gap-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_380px]">
        {open && <AutoRefresh seconds={6} />}
        <div className="flex min-w-0 flex-col gap-6">
          {failed && (
            <Card>
              <div className="flex items-start gap-3 px-5 py-3.5 text-[13px]">
                <p className="min-w-0 flex-1 text-danger">{friendlyError(failed.error, t.lang) ?? t("The engine couldn't finish.", "Le moteur n'a pas pu terminer.")}</p>
                <form action={retryEditJob}>
                  <input type="hidden" name="jobId" value={failed.id} />
                  <button className="text-xs font-medium text-accent hover:underline">{t("Try again", "Réessayer")}</button>
                </form>
              </div>
            </Card>
          )}
          {open ? (
            <Card>
              <div className="flex flex-col items-center gap-4 p-5">
                <EmptyState title={t("The engine is making it", "Le moteur la fait")}>{open.status === "queued" ? t("Next in line", "La prochaine en file") : (progressText(open.progress, t.lang) ?? t("Starting…", "Démarrage…"))}</EmptyState>
                <form action={cancelEditJob}>
                  <input type="hidden" name="jobId" value={open.id} />
                  <button className={buttonClass("ghost", "sm")}>{t("Cancel", "Annuler")}</button>
                </form>
              </div>
            </Card>
          ) : (
            style && (
              <Card>
                <CardHeader title={t("Style", "Style")} />
                <div className="p-5">
                  <MakeForm videoId={video.id} script={script?.body ?? ""} notes={jobs?.[0]?.instructions ?? ""} style={style} wishes={readWishes(video.edit_wishes)} shape={video.aspect} blocked={!footage?.length ? t("Add the footage first.", "Ajoutez d'abord les images.") : undefined} />
                </div>
              </Card>
            )
          )}
        </div>
        <Card className={footage?.length ? undefined : "@max-[64rem]:order-first"}>
          <CardHeader title={t("Footage", "Images")} description={footage?.length ? undefined : t("Camera files go through Google Drive.", "Les fichiers de caméra passent par Google Drive.")} />
          <div className="p-5">{files}</div>
        </Card>
      </div>
    </WindowPage>
  );
}
