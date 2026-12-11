"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { deliver } from "@/lib/notify";
import { agencyDb } from "@/lib/supabase/agency";
import { fail, text, type ActionResult } from "@/lib/action-result";
import type { Json } from "@/lib/database.types";
import { filmViewer, findSession, keptByShot, takesOf } from "@/lib/director/access";
import { clipName, makePlan, storyById, swapShot } from "@/lib/director/plan";
import { PLACES, type Finding } from "@/lib/director/types";

// The Filming Director's actions: start a film, swap a shot, record a take that was checked,
// save the clip of a kept take, finish. Every one checks that the session is the person's to
// act on (the studio's team, or the client it belongs to).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A new film: its story, where it can be shot, and whose it is. The shot list is made here.
export async function createSession(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await filmViewer();
  const db = await agencyDb();
  const title = text(formData, "title").slice(0, 120);
  if (!title) return fail("Give the film a name.");
  const places = formData.getAll("place").map(String).filter((p) => (PLACES as readonly string[]).includes(p)).slice(0, 4);
  if (!places.length) return fail("Pick at least one place you can film in.");
  const story = storyById(text(formData, "story")).id;

  // A client's film is their own; the team picks whose it is, or leaves it the studio's.
  let clientId = viewer.role === "client" ? viewer.clientId : text(formData, "clientId") || null;
  if (clientId && !UUID.test(clientId)) clientId = null;
  if (viewer.role === "client" && !clientId) return fail("Your account isn't tied to a client yet.");
  let videoId: string | null = text(formData, "videoId") || null;
  if (videoId) {
    // The video must be this studio's, and this client's when there is one.
    const { data: video } = UUID.test(videoId) ? await db.from("videos").select("id, client_id").eq("id", videoId).maybeSingle() : { data: null };
    if (!video || (clientId && video.client_id !== clientId)) videoId = null;
    else clientId ??= video.client_id;
  }

  const id = crypto.randomUUID();
  const plan = makePlan(story, places, id);
  const { error } = await db.from("film_sessions").insert({ id, title, client_id: clientId, video_id: videoId, plan: plan as unknown as Json, created_by: viewer.id });
  if (error) return fail("Couldn't start the film.");
  redirect(`/director/${id}`);
}

// Another scene for one shot, as long as nothing was kept for it yet.
export async function swapSessionShot(sessionId: string, shotId: string): Promise<ActionResult> {
  const viewer = await filmViewer();
  const db = await agencyDb();
  const session = await findSession(viewer, sessionId, db);
  if (!session || session.status === "done") return fail("That film can't be changed.");
  if (keptByShot(await takesOf(session.id, db)).has(shotId)) return fail("This shot already has a take you kept.");
  const plan = swapShot(session.plan, shotId, `${session.id}:${Date.now()}`);
  const { error } = await db.from("film_sessions").update({ plan: plan as unknown as Json }).eq("id", session.id);
  if (error) return fail("Couldn't change the shot.");
  refresh();
  return { ok: true };
}

export type TakeReport = { good: boolean; badge: string; note: string | null; findings: Finding[]; seconds: number | null; thumb: string | null; fileName: string; size: number; type: string };

// A take was checked. It is written down; a kept one also gets a place to send its clip to.
export async function recordTake(sessionId: string, shotId: string, report: TakeReport): Promise<{ error?: string; takeId?: string; upload?: { path: string; token: string } }> {
  const viewer = await filmViewer();
  const db = await agencyDb();
  const session = await findSession(viewer, sessionId, db);
  if (!session) return { error: "That film can't be found." };
  const index = session.plan.shots.findIndex((s) => s.id === shotId);
  if (index < 0) return { error: "That shot isn't in this film." };

  const { count } = await db.from("film_takes").select("id", { count: "exact", head: true }).eq("session_id", session.id).eq("shot_id", shotId);
  const number = (count ?? 0) + 1;
  if (number > 40) return { error: "That is a lot of takes for one shot. Move on to the next one." };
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
  if (error) return { error: "Couldn't note that take." };
  if (!path) return { takeId };
  // The clip goes straight from the phone to storage, to this one path, with a one-time pass.
  const { data: signed, error: refused } = await db.storage.from("footage").createSignedUploadUrl(path);
  if (refused || !signed) return { takeId, error: "The take is noted, but its clip can't be saved right now." };
  return { takeId, upload: { path, token: signed.token } };
}

// The clip of a kept take has arrived. When the film is for a video, it joins that video's
// footage, named for the editor.
export async function confirmClip(takeId: string): Promise<ActionResult> {
  const viewer = await filmViewer();
  if (!UUID.test(takeId)) return fail("That take can't be found.");
  const db = await agencyDb();
  const { data: take } = await db.from("film_takes").select("id, session_id, storage_path, file_name, size_bytes, content_type, uploaded").eq("id", takeId).maybeSingle();
  const session = take ? await findSession(viewer, take.session_id, db) : null;
  if (!take || !session || !take.storage_path) return fail("That take can't be found.");
  if (take.uploaded) return { ok: true };
  const slash = take.storage_path.lastIndexOf("/");
  const { data: found } = await db.storage.from("footage").list(take.storage_path.slice(0, slash), { search: take.storage_path.slice(slash + 1), limit: 1 });
  if (!found?.length) return fail("The clip didn't arrive. Try saving it again.");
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
  if (!UUID.test(takeId)) return { error: "That take can't be found." };
  const db = await agencyDb();
  const { data: take } = await db.from("film_takes").select("id, session_id, storage_path, uploaded").eq("id", takeId).maybeSingle();
  const session = take ? await findSession(viewer, take.session_id, db) : null;
  if (!take || !session || !take.storage_path || take.uploaded) return { error: "That take can't be found." };
  const { data: signed } = await db.storage.from("footage").createSignedUploadUrl(take.storage_path, { upsert: true });
  return signed ? { upload: { path: take.storage_path, token: signed.token } } : { error: "The clip can't be saved right now." };
}

// Every shot has a take: the film is done, and the team is told the footage is ready.
export async function finishSession(sessionId: string): Promise<ActionResult> {
  const viewer = await filmViewer();
  const db = await agencyDb();
  const session = await findSession(viewer, sessionId, db);
  if (!session) return fail("That film can't be found.");
  if (session.status === "done") return { ok: true };
  const kept = keptByShot(await takesOf(session.id, db));
  if (kept.size < session.plan.shots.length) return fail("Some shots still need a take.");
  const { error } = await db.from("film_sessions").update({ status: "done", finished_at: new Date().toISOString() }).eq("id", session.id).eq("status", "filming");
  if (error) return fail("Couldn't finish the film.");
  const { data: team } = await db.from("profiles").select("id").in("role", ["admin", "editor"]).is("paused_at", null);
  await deliver((team ?? []).filter((p) => p.id !== viewer.id).map((p) => ({ user_id: p.id, kind: "film_ready", title: `Footage ready: ${session.title}`, body: `${kept.size} clips, checked and sorted by beat and place.` }))).catch(() => null);
  refresh();
  return { ok: true };
}

// A film removed, with its takes and their clips. The team's, or the person who started it.
export async function deleteSession(formData: FormData) {
  const viewer = await filmViewer();
  const db = await agencyDb();
  const session = await findSession(viewer, text(formData, "sessionId"), db);
  if (!session || (viewer.role === "client" && session.createdBy !== viewer.id)) return;
  const paths = (await takesOf(session.id, db)).map((t) => t.path).filter((p): p is string => !!p);
  // Clips that joined a video's footage stay with that video.
  const { data: used } = paths.length ? await db.from("footage").select("storage_path").in("storage_path", paths) : { data: [] };
  const free = paths.filter((p) => !(used ?? []).some((u) => u.storage_path === p));
  if (free.length) await db.storage.from("footage").remove(free);
  await db.from("film_sessions").delete().eq("id", session.id);
  redirect("/director");
}
