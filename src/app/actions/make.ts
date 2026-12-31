"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { visibleVideo } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { ASPECTS, FORMAT_LABEL, type VideoFormat } from "@/lib/workflow";
import { postedLook, queueEdit, saveLook, saveWishes } from "@/lib/video-style";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { getT } from "@/lib/i18n-server";

// Make a video: the team edits footage with the engine without the client steps (no brief,
// script approval, shoot or client review). These videos are the team's own (videos.internal):
// a client never sees them, even when one is for them.

export async function startMadeVideo(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const title = text(formData, "title").slice(0, 160);
  if (!title) return fail(t("Give the video a name.", "Donnez un nom à la vidéo."));
  const format = text(formData, "format") as VideoFormat;
  if (!(format in FORMAT_LABEL)) return fail(t("Pick a format.", "Choisissez un format."));
  const aspect = text(formData, "aspect");
  if (!ASPECTS.includes(aspect as (typeof ASPECTS)[number])) return fail(t("Pick a shape.", "Choisissez une forme."));
  // Whose brand it wears: a client, or the studio itself, said out loud.
  const forWhom = text(formData, "clientId");
  if (!forWhom) return fail(t("Pick a client.", "Choisissez un client."));
  const clientId = forWhom === "studio" ? null : forWhom;
  if (clientId) {
    const { data: client } = await (await createClient()).from("clients").select("id").eq("id", clientId).maybeSingle();
    if (!client) return fail(t("Client not found.", "Client introuvable."));
  }

  const { data, error } = await (await agencyDb())
    .from("videos")
    .insert({
      client_id: clientId,
      internal: true,
      title,
      format,
      aspect,
      status: "footage_in",
      created_by: viewer.id,
      // An editor sees the videos assigned to them.
      editor_id: viewer.role === "editor" ? viewer.id : null,
    })
    .select("id")
    .single();
  if (error || !data) return fail(t("Couldn't start the video.", "Impossible de créer la vidéo."));
  redirect(`/make/${data.id}`);
}

// Sends the video to the engine: the first edit, or changes to the latest version.
export async function makeVideo(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const videoId = text(formData, "videoId");
  const video = await visibleVideo(videoId);
  if (!video?.internal) return fail(t("Video not found.", "Vidéo introuvable."));

  const admin = await agencyDb();
  const [{ count: footage }, { count: open }, { data: latest }] = await Promise.all([
    admin.from("footage").select("id", { count: "exact", head: true }).eq("video_id", videoId),
    admin.from("edit_jobs").select("id", { count: "exact", head: true }).eq("video_id", videoId).in("status", ["queued", "running"]),
    admin.from("versions").select("id").eq("video_id", videoId).order("number", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!footage) return fail(t("Add the footage first.", "Ajoutez d'abord les images."));
  if (open) return fail(t("The engine is already making it.", "Le moteur est déjà en train de la faire."));
  const notes = optionalText(formData, "notes");
  if (latest && !notes) return fail(t("Say what to change.", "Dites quoi changer."));

  const posted = postedLook(formData);
  if (!posted) return fail(t("Pick the style again.", "Choisissez de nouveau le style."));
  if (!(await saveLook(admin, video, posted))) return fail(t("Couldn't save the style.", "Impossible d'enregistrer le style."));
  if (!(await saveWishes(admin, videoId, formData))) return fail(t("Couldn't save the choices.", "Impossible d'enregistrer les choix."));
  await admin.from("videos").update({ status: "editing" }).eq("id", videoId);

  // A script or the lines, when given: the engine cuts to it.
  if (formData.has("script")) {
    const { error: scriptError } = await admin
      .from("scripts")
      .upsert({ video_id: videoId, body: text(formData, "script"), status: "approved", approved_at: new Date().toISOString(), approved_by: viewer.id, drafted_by_claude: false });
    if (scriptError) return fail(t("Couldn't save the script.", "Impossible d'enregistrer le script."));
  }

  const { error } = await queueEdit(admin, {
    video_id: videoId,
    source: latest ? "editor_fix" : "launch",
    base_version_id: latest?.id ?? null,
    instructions: notes,
    requested_by: viewer.id,
  });
  if (error) return fail(t("Couldn't start the engine.", "Impossible de lancer le moteur."));
  refresh();
  return done(latest ? t("The engine is making the changes.", "Le moteur fait les modifications.") : t("The engine is making the video.", "Le moteur fait la vidéo."));
}
