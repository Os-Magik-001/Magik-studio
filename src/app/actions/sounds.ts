"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { parseDriveLink } from "@/lib/drive";
import { agencyDb } from "@/lib/supabase/agency";
import { done, fail, text, type ActionResult } from "@/lib/action-result";
import { getT } from "@/lib/i18n-server";

// The studio adds one of its Google Drive folders as a music or sound-effect library; the
// edit engine lists and measures its files, then the sound designer searches them.
export async function addSoundLibrary(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const name = text(formData, "name");
  const kind = text(formData, "kind") === "sfx" ? "sfx" : "music";
  const link = text(formData, "link");
  if (!name) return fail(t("Give the library a name.", "Donnez un nom à la bibliothèque."));
  if (link.includes("@") && !link.includes("drive.google.com")) {
    return fail(
      t(
        "That's an email address. Share the folder with it in Google Drive, then paste the folder's link here (Share → Copy link).",
        "C'est une adresse courriel. Partagez le dossier avec elle dans Google Drive, puis collez ici le lien du dossier (Partager → Copier le lien).",
      ),
    );
  }
  const folder = parseDriveLink(link);
  if (!folder) return fail(t("That doesn't look like a Google Drive link. In Drive: right-click the folder → Share → Copy link.", "Ce lien ne ressemble pas à un lien Google Drive. Dans Drive : clic droit sur le dossier → Partager → Copier le lien."));

  const { error } = await (await agencyDb())
    .from("sound_libraries")
    .insert({ name, kind, source: "drive", drive_folder_id: folder, license: text(formData, "license"), created_by: viewer.id });
  if (error) return fail(error.code === "23505" ? t("There's already a library with that name.", "Une bibliothèque porte déjà ce nom.") : t("Couldn't add the library.", "Impossible d'ajouter la bibliothèque."));
  refresh();
  return done(t("Added. The files are being measured; this page updates as it goes.", "Ajoutée. Les fichiers sont en cours d'analyse; cette page se met à jour au fur et à mesure."));
}

export async function syncSoundLibrary(formData: FormData) {
  await requireRole("admin", "editor");
  await (await agencyDb())
    .from("sound_libraries")
    .update({ status: "queued", progress: null, error: null })
    .eq("id", text(formData, "libraryId"))
    .eq("source", "drive")
    .in("status", ["done", "failed"]);
  refresh();
}

export async function removeSoundLibrary(formData: FormData) {
  await requireRole("admin");
  await (await agencyDb()).from("sound_libraries").delete().eq("id", text(formData, "libraryId")).eq("source", "drive");
  refresh();
}
