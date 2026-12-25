"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { deliver } from "@/lib/notify";
import { agencyDb } from "@/lib/supabase/agency";
import { done, fail, text, type ActionResult } from "@/lib/action-result";
import type { Json } from "@/lib/database.types";
import { requireRole } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { l } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { filmViewer, findSession, keptByShot, scriptPlanFor, takesOf, visibleVideo } from "@/lib/director/access";
import { clipName, makePlan, storyById, swapShot } from "@/lib/director/plan";
import { PLACES, type Finding } from "@/lib/director/types";

// The Filming Director's actions: start a film, swap a shot, record a take that was checked,
// save the clip of a kept take, finish. Every one checks that the session is the person's to
// act on (the studio's team, or the client it belongs to).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A new film: whose it is, and either the video's script (its shot list comes from there) or a
// story and the places it can be shot in. The shot list is made here.
export async function createSession(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await filmViewer();
  const t = await getT();
  const db = await agencyDb();
  const title = text(formData, "title").slice(0, 120);
  if (!title) return fail(t("Give the film a name.", "Donnez un nom au tournage."));
  const places = formData.getAll("place").map(String).filter((p) => (PLACES as readonly string[]).includes(p)).slice(0, 4);
  const story = storyById(text(formData, "story")).id;

  // A client's film is their own; the team picks whose it is, or leaves it the studio's. Only
  // clients and videos this person may see count (a videographer: the videos they shoot).
  let clientId = viewer.role === "client" ? viewer.clientId : text(formData, "clientId") || null;
  if (clientId && viewer.role !== "client") {
    const { data: seen } = UUID.test(clientId) ? await (await createClient()).from("clients").select("id").eq("id", clientId).maybeSingle() : { data: null };
    if (!seen) clientId = null;
  }
  if (viewer.role === "client" && !clientId) return fail(t("Your account isn't tied to a client yet.", "Votre compte n'est encore lié à aucun client."));
  let videoId: string | null = text(formData, "videoId") || null;
  if (videoId) {
    const video = await visibleVideo(videoId);
    if (!video || (clientId && video.client_id !== clientId)) videoId = null;
    else clientId ??= video.client_id;
  }

  const id = crypto.randomUUID();
  const fromScript = videoId ? await scriptPlanFor(videoId, db) : null;
  if (!fromScript && !places.length) return fail(t("Pick at least one place you can film in.", "Choisissez au moins un lieu où filmer."));
  const plan = fromScript ?? makePlan(story, places, id);
  const { error } = await db.from("film_sessions").insert({ id, title, client_id: clientId, video_id: videoId, plan: plan as unknown as Json, created_by: viewer.id });
  if (error) return fail(t("Couldn't start the film.", "Impossible de commencer le tournage."));
  redirect(`/director/${id}`);
}

// "Film it with the Director", from a video (the videographer's shoot page, the video's page,
// the Director's list of shoots): the film of this video that is still being shot, or a new one
// whose shot list is the video's script. A film with nothing kept yet follows the script as it
// is now. Without a script to film from, the new-film page opens on this video.
export async function filmVideo(formData: FormData) {
  const viewer = await requireRole("admin", "editor", "videographer");
  if ((await getBrand()).hiddenApps.includes("director")) return;
  const video = await visibleVideo(text(formData, "videoId"));
  if (!video) return;
  const db = await agencyDb();
  const fromScript = await scriptPlanFor(video.id, db);

  const { data: open } = await db.from("film_sessions").select("id, plan").eq("video_id", video.id).eq("status", "filming").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (open) {
    const { count } = await db.from("film_takes").select("id", { count: "exact", head: true }).eq("session_id", open.id);
    if (fromScript && !count && (open.plan as unknown as { source?: string })?.source === "script") {
      await db.from("film_sessions").update({ plan: fromScript as unknown as Json }).eq("id", open.id);
    }
    redirect(`/director/${open.id}`);
  }
  if (!fromScript) redirect(`/director/new?video=${video.id}`);

  const id = crypto.randomUUID();
  const { error } = await db.from("film_sessions").insert({ id, title: video.title.slice(0, 120), client_id: video.client_id, video_id: video.id, plan: fromScript as unknown as Json, created_by: viewer.id });
  if (error) return;
  redirect(`/director/${id}`);
}

// Another scene for one shot, as long as nothing was kept for it yet.
export async function swapSessionShot(sessionId: string, shotId: string): Promise<ActionResult> {
  const viewer = await filmViewer();
  const t = await getT();
  const db = await agencyDb();
  const session = await findSession(viewer, sessionId, db);
  if (!session || session.status === "done") return fail(t("That film can't be changed.", "Ce tournage ne peut plus être modifié."));
  if (session.plan.source === "script") return fail(t("These shots come from the video's script. Change the script to change them.", "Ces plans viennent du script de la vidéo. Modifiez le script pour les changer."));
  if (keptByShot(await takesOf(session.id, db)).has(shotId)) return fail(t("This shot already has a take you kept.", "Ce plan a déjà une prise gardée."));
  const plan = swapShot(session.plan, shotId, `${session.id}:${Date.now()}`);
  const { error } = await db.from("film_sessions").update({ plan: plan as unknown as Json }).eq("id", session.id);
  if (error) return fail(t("Couldn't change the shot.", "Impossible de changer le plan."));
  refresh();
  return { ok: true };
}

export type TakeReport = { good: boolean; badge: string; note: string | null; findings: Finding[]; seconds: number | null; thumb: string | null; fileName: string; size: number; type: string };

// A take was checked. It is written down; a kept one also gets a place to send its clip to.
export async function recordTake(sessionId: string, shotId: string, report: TakeReport): Promise<{ error?: string; takeId?: string; upload?: { path: string; token: string } }> {
  const viewer = await filmViewer();
  const t = await getT();
  const db = await agencyDb();
  const session = await findSession(viewer, sessionId, db);
  if (!session) return { error: t("That film can't be found.", "Ce tournage est introuvable.") };
  const index = session.plan.shots.findIndex((s) => s.id === shotId);
  if (index < 0) return { error: t("That shot isn't in this film.", "Ce plan ne fait pas partie de ce tournage.") };

  const { count } = await db.from("film_takes").select("id", { count: "exact", head: true }).eq("session_id", session.id).eq("shot_id", shotId);
  const number = (count ?? 0) + 1;
  if (number > 40) return { error: t("That is a lot of takes for one shot. Move on to the next one.", "Ça fait beaucoup de prises pour un plan. Passez au suivant.") };
  const good = !!report.good;
  const extension = /\.(mp4|mov|m4v|webm)$/i.exec(String(report.fileName))?.[1]?.toLowerCase() ?? "mp4";
  const type = /^video\/[\w.+-]{1,40}$/.test(String(report.type)) ? String(report.type) : "video/mp4";
  const size = Math.max(0, Math.round(Number(report.size) || 0));
  const takeId = crypto.randomUUID();
  const path = good ? `director/${session.id}/${takeId}.${extension}` : null;
  const thumb = typeof report.thumb === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(report.thumb) && report.thumb.length < 60_000 ? report.thumb : null;
  const findings = (Array.isArray(report.findings) ? report.findings : []).slice(0, 8).map((f) => ({ key: String(f.key).slice(0, 20), label: String(f.label).slice(0, 30), value: String(f.value).slice(0, 40), ok: !!f.ok, ...(f.note ? { note: String(f.note).slice(0, 80) } : {}) }));
  const { error } = await db.from("film_takes").insert({
    id: takeId,
    session_id: session.id,
    shot_id: shotId,
    number,
    good,
    badge: String(report.badge ?? "").slice(0, 40),
    note: report.note ? String(report.note).slice(0, 120) : null,
    findings: findings as unknown as Json,
    seconds: Number.isFinite(Number(report.seconds)) ? Math.round(Number(report.seconds) * 10) / 10 : null,
    thumb,
    storage_path: path,
    file_name: good ? clipName(session.plan, shotId, extension) : null,
    size_bytes: good ? size : null,
    content_type: good ? type : null,
    filmed_by: viewer.id,
  });
  if (error) return { error: t("Couldn't note that take.", "Impossible de noter cette prise.") };
  if (!path) return { takeId };
  // The clip goes straight from the phone to storage, to this one path, with a one-time pass.
  const { data: signed, error: refused } = await db.storage.from("footage").createSignedUploadUrl(path);
  if (refused || !signed) return { takeId, error: t("The take is noted, but its clip can't be saved right now.", "La prise est notée, mais son clip ne peut pas être enregistré pour le moment.") };
  return { takeId, upload: { path, token: signed.token } };
}

// The clip of a kept take has arrived. When the film is for a video, it joins that video's
// footage, named for the editor.
export async function confirmClip(takeId: string): Promise<ActionResult> {
  const viewer = await filmViewer();
  const t = await getT();
  if (!UUID.test(takeId)) return fail(t("That take can't be found.", "Cette prise est introuvable."));
  const db = await agencyDb();
  const { data: take } = await db.from("film_takes").select("id, session_id, storage_path, file_name, size_bytes, content_type, uploaded").eq("id", takeId).maybeSingle();
  const session = take ? await findSession(viewer, take.session_id, db) : null;
  if (!take || !session || !take.storage_path) return fail(t("That take can't be found.", "Cette prise est introuvable."));
  if (take.uploaded) return { ok: true };
  const slash = take.storage_path.lastIndexOf("/");
  const { data: found } = await db.storage.from("footage").list(take.storage_path.slice(0, slash), { search: take.storage_path.slice(slash + 1), limit: 1 });
  if (!found?.length) return fail(t("The clip didn't arrive. Try saving it again.", "Le clip n'est pas arrivé. Essayez de l'enregistrer de nouveau."));
  await db.from("film_takes").update({ uploaded: true }).eq("id", take.id);
  if (session.videoId) {
    await db.from("footage").insert({ video_id: session.videoId, storage_path: take.storage_path, file_name: take.file_name ?? "clip.mp4", size_bytes: take.size_bytes, content_type: take.content_type, uploaded_by: viewer.id });
  }
  refresh();
  return { ok: true };
}

// A new pass to send a kept take's clip again (the first try failed, or the page was closed).
export async function retryClip(takeId: string): Promise<{ error?: string; upload?: { path: string; token: string } }> {
  const viewer = await filmViewer();
  const t = await getT();
  if (!UUID.test(takeId)) return { error: t("That take can't be found.", "Cette prise est introuvable.") };
  const db = await agencyDb();
  const { data: take } = await db.from("film_takes").select("id, session_id, storage_path, uploaded").eq("id", takeId).maybeSingle();
  const session = take ? await findSession(viewer, take.session_id, db) : null;
  if (!take || !session || !take.storage_path || take.uploaded) return { error: t("That take can't be found.", "Cette prise est introuvable.") };
  const { data: signed } = await db.storage.from("footage").createSignedUploadUrl(take.storage_path, { upsert: true });
  return signed ? { upload: { path: take.storage_path, token: signed.token } } : { error: t("The clip can't be saved right now.", "Impossible d'enregistrer le clip pour le moment.") };
}

// Every shot has a take: the film is done, and the team is told the footage is ready.
export async function finishSession(sessionId: string): Promise<ActionResult> {
  const viewer = await filmViewer();
  const t = await getT();
  const db = await agencyDb();
  const session = await findSession(viewer, sessionId, db);
  if (!session) return fail(t("That film can't be found.", "Ce tournage est introuvable."));
  if (session.status === "done") return { ok: true };
  const kept = keptByShot(await takesOf(session.id, db));
  if (kept.size < session.plan.shots.length) return fail(t("Some shots still need a take.", "Certains plans n'ont pas encore de prise."));
  const { error } = await db.from("film_sessions").update({ status: "done", finished_at: new Date().toISOString() }).eq("id", session.id).eq("status", "filming");
  if (error) return fail(t("Couldn't finish the film.", "Impossible de terminer le tournage."));
  const { data: team } = await db.from("profiles").select("id").in("role", ["admin", "editor"]).is("paused_at", null);
  await deliver((team ?? []).filter((p) => p.id !== viewer.id).map((p) => ({ user_id: p.id, kind: "film_ready", title: l(`Footage ready: ${session.title}`, `Images prêtes : ${session.title}`), body: l(`${kept.size} clips, checked and sorted by beat and place.`, `${kept.size} clips vérifiés, classés par moment et par lieu.`) }))).catch(() => null);
  refresh();
  return { ok: true };
}

// A film removed, with its takes and their clips. The team's, or the person who started it.
export async function deleteSession(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await filmViewer();
  const t = await getT();
  const failed = t("Couldn't delete this film. Reload the page and try again.", "Impossible de supprimer ce tournage. Rechargez la page et réessayez.");
  const db = await agencyDb();
  const session = await findSession(viewer, text(formData, "sessionId"), db);
  if (!session || (viewer.role === "client" && session.createdBy !== viewer.id)) return fail(failed);
  const paths = (await takesOf(session.id, db)).map((t) => t.path).filter((p): p is string => !!p);
  // Clips that joined a video's footage stay with that video.
  const { data: used } = paths.length ? await db.from("footage").select("storage_path").in("storage_path", paths) : { data: [] };
  const free = paths.filter((p) => !(used ?? []).some((u) => u.storage_path === p));
  const { error } = await db.from("film_sessions").delete().eq("id", session.id);
  if (error) return fail(failed);
  if (free.length) await db.storage.from("footage").remove(free);
  return done();
}
