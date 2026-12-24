"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { DriveError, SeveralFolders, driveConfigured, parseDriveLink, readDayFolder, resolveDriveVideos, type DayFolder } from "@/lib/drive";
import { getT } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import type { Db } from "@/lib/supabase/admin";
import { linkDriveFiles, settleEmpty, shootOf } from "@/lib/shoots/footage-data";
import { matchFolders } from "@/lib/shoots/footage";

// The footage of a shoot, dropped video by video (components/shoots/drop).

const CREW = ["admin", "editor", "videographer"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readLink(link: unknown, t: T): { id: string } | { error: string } {
  if (!driveConfigured()) return { error: t("Google Drive isn't connected yet. Tell the studio.", "Google Drive n'est pas encore connecté. Prévenez le studio.") };
  const raw = typeof link === "string" ? link.trim() : "";
  if (raw.includes("@") && !raw.includes("drive.google.com")) return { error: t("That's an email address. Paste the folder's link: Share, then Copy link.", "C'est une adresse courriel. Collez le lien du dossier : Partager, puis Copier le lien.") };
  const id = parseDriveLink(raw);
  return id ? { id } : { error: t("That isn't a Google Drive link. In Drive: Share, then Copy link.", "Ce n'est pas un lien Google Drive. Dans Drive : Partager, puis Copier le lien.") };
}

const driveSaid = (err: unknown, t: T) => (err instanceof DriveError ? t(err.said) : t("Couldn't reach Google Drive. Try again.", "Impossible de joindre Google Drive. Réessayez."));

// `day`: the link is the whole day's folder, to sort by video.
export type DropResult = { error?: string; message?: string; day?: boolean };

export async function dropDriveLink(videoId: string, link: string): Promise<DropResult> {
  const viewer = await requireRole(...CREW);
  const t = await getT();
  const found = await shootOf(videoId);
  const video = found?.videos.find((v) => v.id === videoId);
  if (!found || !video) return { error: t("Video not found.", "Vidéo introuvable.") };
  const read = readLink(link, t);
  if ("error" in read) return read;
  let files;
  try {
    files = await resolveDriveVideos(read.id);
  } catch (err) {
    if (err instanceof SeveralFolders && found.videos.length > 1) return { day: true };
    return { error: driveSaid(err, t) };
  }
  if (!files.length) return { error: t("No video files in that folder.", "Aucun fichier vidéo dans ce dossier.") };
  const others = found.videos.filter((v) => v.id !== videoId);
  const r = await linkDriveFiles(await agencyDb(), video, files, viewer.id, others.map((v) => v.id));
  if (r.error) return { error: t("Couldn't add the footage. Try again.", "Impossible d'ajouter les images. Réessayez.") };
  refresh();
  const where = others.find((v) => v.id === r.elsewhereIn)?.title;
  if (r.elsewhere && !r.added) return { error: t(`Already in “${where}”. Move them from there if they belong here.`, `Déjà dans «\u00a0${where}\u00a0». Déplacez-les de là si elles vont ici.`) };
  if (!r.added) return { message: t("Already here.", "Déjà ici.") };
  const added = r.added === 1 ? t("1 file added.", "1 fichier ajouté.") : t(`${r.added} files added.`, `${r.added} fichiers ajoutés.`);
  return { message: r.elsewhere ? `${added} ${t(`${r.elsewhere} left in “${where}”.`, `${r.elsewhere} déjà dans «\u00a0${where}\u00a0».`)}` : added };
}

export type DayRead = { error?: string; folders?: (DayFolder & { videoId: string | null })[]; loose?: number };

// The day's folder: what each subfolder holds, and the video it looks like it is for.
export async function readShootDay(videoId: string, link: string): Promise<DayRead> {
  await requireRole(...CREW);
  const t = await getT();
  const found = await shootOf(videoId);
  if (!found) return { error: t("Video not found.", "Vidéo introuvable.") };
  const read = readLink(link, t);
  if ("error" in read) return read;
  try {
    const day = await readDayFolder(read.id);
    if (!day.folders.length)
      return {
        error: day.loose
          ? t("These clips aren't separated. Make one folder per video, then try again.", "Ces clips ne sont pas séparés. Faites un dossier par vidéo, puis réessayez.")
          : t("No video files in that folder.", "Aucun fichier vidéo dans ce dossier."),
      };
    const videos = matchFolders(day.folders.map((f) => f.name), found.videos);
    return { folders: day.folders.map((f, i) => ({ ...f, videoId: videos[i] })), loose: day.loose };
  } catch (err) {
    return { error: driveSaid(err, t) };
  }
}

// Each folder's clips into the video it was given.
export async function sortShootDay(videoId: string, pairs: { folderId: string; videoId: string }[]): Promise<{ error?: string; added?: number }> {
  const viewer = await requireRole(...CREW);
  const t = await getT();
  const found = await shootOf(videoId);
  if (!found || !Array.isArray(pairs)) return { error: t("Video not found.", "Vidéo introuvable.") };
  if (!driveConfigured()) return { error: t("Google Drive isn't connected yet. Tell the studio.", "Google Drive n'est pas encore connecté. Prévenez le studio.") };
  const mine = new Map(found.videos.map((v) => [v.id, v]));
  const wanted = pairs.filter((p) => mine.has(p?.videoId) && typeof p.folderId === "string" && /^[\w-]{10,}$/.test(p.folderId)).slice(0, 60);
  if (!wanted.length) return { error: t("Pick a video for each folder.", "Choisissez une vidéo pour chaque dossier.") };
  // Everything is read before anything is written: a folder that can't be opened stops the lot.
  let read;
  try {
    read = await Promise.all(wanted.map(async (p) => ({ video: mine.get(p.videoId)!, files: await resolveDriveVideos(p.folderId) })));
  } catch (err) {
    return { error: driveSaid(err, t) };
  }
  const db = await agencyDb();
  let added = 0;
  for (const { video, files } of read) {
    const r = await linkDriveFiles(db, video, files, viewer.id, found.videos.filter((v) => v.id !== video.id).map((v) => v.id));
    if (r.error) {
      refresh();
      return { error: t(`Stopped at “${video.title}”. Try again: what is already in stays.`, `Arrêté à «\u00a0${video.title}\u00a0». Réessayez : ce qui est déjà rangé reste.`) };
    }
    added += r.added;
  }
  refresh();
  return { added };
}

// A file this person may take out of its video: a videographer, only the ones they brought; and
// nobody while the video is being edited.
async function ownFile(db: Db, footageId: string, viewer: { id: string; role: string }, t: T) {
  const missing = { error: t("Can't find this file. Reload the page.", "Fichier introuvable. Rechargez la page.") };
  if (!UUID.test(footageId)) return missing;
  const { data: file } = await (await createClient()).from("footage").select("id, video_id, storage_path, drive_file_id, uploaded_by").eq("id", footageId).maybeSingle();
  if (!file || (viewer.role === "videographer" && file.uploaded_by !== viewer.id)) return missing;
  const { count } = await db.from("edit_jobs").select("id", { count: "exact", head: true }).eq("video_id", file.video_id).in("status", ["queued", "running"]);
  if (count) return { error: t("This video is being edited: its files can't change right now.", "Cette vidéo est en montage : ses fichiers ne peuvent pas changer pour l'instant.") };
  return { file };
}

// A file dropped in the wrong video goes to the right one, of the same shoot.
export async function moveFootage(footageId: string, toVideoId: string): Promise<{ error?: string }> {
  const viewer = await requireRole(...CREW);
  const t = await getT();
  const db = await agencyDb();
  const own = await ownFile(db, footageId, viewer, t);
  if ("error" in own) return own;
  const { file } = own;
  const failed = { error: t("Couldn't move this file. Try again.", "Impossible de déplacer ce fichier. Réessayez.") };
  const found = await shootOf(file.video_id);
  const to = found?.videos.find((v) => v.id === toVideoId);
  if (!to || to.id === file.video_id) return failed;

  // An uploaded file lives in its video's folder: it moves there too, so it is deleted with the
  // right video. A clip from the Director stays with its film.
  let path = file.storage_path;
  if (path?.startsWith(`${file.video_id}/`)) {
    const next = `${to.id}/${path.slice(file.video_id.length + 1)}`;
    const { error } = await db.storage.from("footage").move(path, next);
    if (error) return failed;
    path = next;
  }
  const { error } = await db.from("footage").update({ video_id: to.id, storage_path: path }).eq("id", file.id);
  if (error) {
    if (path && path !== file.storage_path) await db.storage.from("footage").move(path, file.storage_path!);
    return failed;
  }
  await db.from("videos").update({ status: "footage_in" }).eq("id", to.id).in("status", ["script", "shoot"]);
  await settleEmpty(db, file.video_id);
  refresh();
  return {};
}

export async function removeFootage(footageId: string): Promise<{ error?: string }> {
  const viewer = await requireRole(...CREW);
  const t = await getT();
  const db = await agencyDb();
  const own = await ownFile(db, footageId, viewer, t);
  if ("error" in own) return own;
  const { file } = own;
  const { error } = await db.from("footage").delete().eq("id", file.id);
  if (error) return { error: t("Couldn't remove this file. Try again.", "Impossible de retirer ce fichier. Réessayez.") };
  // Footage in Drive stays in Drive; a clip filmed with the Director stays with its film.
  if (file.storage_path) {
    const { count } = await db.from("film_takes").select("id", { count: "exact", head: true }).eq("storage_path", file.storage_path);
    if (!count) await db.storage.from("footage").remove([file.storage_path]);
  }
  await settleEmpty(db, file.video_id);
  refresh();
  return {};
}
