"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { visibleVersion, visibleVideo } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { parseTypography, sameTypography } from "@/lib/typography";
import { lookOf, queueEdit, saveLook, wornLook } from "@/lib/video-style";
import { describeNotes } from "@/lib/notes";
import { done, fail, type ActionResult } from "@/lib/action-result";
import type { Json } from "@/lib/database.types";
import { getT } from "@/lib/i18n-server";

// The editor: notes written on a frame (or on the whole video), sent to the engine together, and
// the video's covers. For the team; a client's own review stays in the review room.

const UUID = /^[0-9a-f-]{36}$/i;

type Mark = { strokes: [number, number][][] };
// Lines drawn on the frame, in fractions of it. Anything else is dropped.
function markOf(value: unknown): Mark | null {
  const strokes = (value as Mark | null)?.strokes;
  if (!Array.isArray(strokes)) return null;
  const kept = strokes
    .slice(0, 40)
    .map((s) => (Array.isArray(s) ? s.slice(0, 2000).filter((p): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && n >= 0 && n <= 1)) : []))
    .filter((s) => s.length > 1);
  return kept.length ? { strokes: kept } : null;
}

export async function addNote(input: { versionId: string; body: string; atMs: number | null; mark: unknown }): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const version = await visibleVersion(input.versionId);
  if (!version) return fail(t("Version not found.", "Version introuvable."));
  const body = String(input.body ?? "").trim();
  if (!body) return fail(t("Write the change first.", "Écrivez d'abord le changement."));
  if (body.length > 2000) return fail(t("Keep it under 2,000 characters.", "Limitez-vous à 2 000 caractères."));
  const { error } = await (await createClient()).from("comments").insert({
    version_id: version.id,
    author_id: viewer.id,
    // The team's notes to the engine: a client never sees them.
    internal: true,
    body,
    timecode_ms: input.atMs === null ? null : Math.max(0, Math.round(input.atMs)),
    drawing: markOf(input.mark) as Json,
  });
  if (error) return fail(t("Couldn't save the note.", "Impossible d'enregistrer la note."));
  refresh();
  return done();
}

// The team's own note, rewritten or taken away.
async function ownNote(noteId: string) {
  if (!UUID.test(noteId)) return null;
  const { data } = await (await createClient()).from("comments").select("id, internal").eq("id", noteId).maybeSingle();
  return data?.internal ? data : null;
}

export async function rewriteNote(noteId: string, body: string): Promise<ActionResult> {
  await requireRole("admin", "editor");
  const t = await getT();
  const text = String(body ?? "").trim().slice(0, 2000);
  if (!text) return fail(t("Write the change first.", "Écrivez d'abord le changement."));
  const note = await ownNote(noteId);
  if (!note) return fail(t("Note not found.", "Note introuvable."));
  const { error } = await (await agencyDb()).from("comments").update({ body: text }).eq("id", note.id);
  if (error) return fail(t("Couldn't save the note.", "Impossible d'enregistrer la note."));
  refresh();
  return done();
}

export async function removeNote(noteId: string): Promise<ActionResult> {
  await requireRole("admin", "editor");
  const t = await getT();
  const note = await ownNote(noteId);
  if (!note) return done();
  const { error } = await (await agencyDb()).from("comments").delete().eq("id", note.id);
  if (error) return fail(t("Couldn't remove the note.", "Impossible de retirer la note."));
  refresh();
  return done();
}

const ONLY = "Make the changes noted on this version, and only those. Everything the notes don't mention stays exactly as it is: the same shots, timing, music, sound effects, words and graphics.";

// Sends every note on the version to the engine, with the look when it changed. A change of look
// on its own draws the same cut again: nothing else can move.
export async function sendChanges(input: { versionId: string; typography?: unknown; asBrand?: boolean }): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const version = await visibleVersion(input.versionId);
  const video = version && (await visibleVideo(version.video_id));
  if (!version || !video) return fail(t("Version not found.", "Version introuvable."));

  const db = await agencyDb();
  const [{ count: open }, { count: notes }, { data: latest }, { data: row }, { data: base }] = await Promise.all([
    db.from("edit_jobs").select("id", { count: "exact", head: true }).eq("video_id", video.id).in("status", ["queued", "running"]),
    db.from("comments").select("id", { count: "exact", head: true }).eq("version_id", version.id).eq("resolved", false).is("parent_id", null),
    db.from("versions").select("id").eq("video_id", video.id).order("number", { ascending: false }).limit(1).single(),
    db.from("videos").select("typography").eq("id", video.id).single(),
    db.from("versions").select("edit_plan, preview").eq("id", version.id).single(),
  ]);
  if (open) return fail(t("The engine is already on it.", "Le moteur s'en occupe déjà."));

  if (!video.internal) {
    if (latest?.id !== version.id) return fail(t("Changes start from the newest version.", "Les modifications partent de la version la plus récente."));
    if (version.status === "client_review") return fail(t("The client is looking at this version. Wait for their answer.", "Le client regarde cette version. Attendez sa réponse."));
    if (version.status === "approved") return fail(t("The client approved this version.", "Le client a approuvé cette version."));
  }

  let restyled = false;
  if (input.typography !== undefined && input.typography !== null) {
    const look = parseTypography(input.typography);
    if (!look) return fail(t("Pick the style again.", "Choisissez de nouveau le style."));
    const before = wornLook(base?.preview) ?? (await lookOf(db, { client_id: video.client_id, typography: row?.typography ?? null })).look;
    if (!(await saveLook(db, video, { look, asBrand: !!input.asBrand }))) return fail(t("Couldn't save the style.", "Impossible d'enregistrer le style."));
    restyled = !sameTypography(before, look);
  }
  // The look the video already wears, kept for the client's next ones: nothing to draw again.
  if (!notes && !restyled && input.asBrand) {
    refresh();
    return done(t("Saved as the client's brand.", "Enregistré comme marque du client."));
  }
  if (!notes && !restyled) return fail(t("Write a change on a frame, or on the whole video.", "Écrivez un changement sur une image, ou sur toute la vidéo."));

  // Only the look moved, on a cut the engine made: the same cut, drawn again.
  const lookOnly = !notes && !!base?.edit_plan;
  const { error } = await queueEdit(db, {
    video_id: video.id,
    base_version_id: version.id,
    source: "editor_fix",
    restyle: lookOnly,
    instructions: notes ? await describeNotes(db, version.id, ONLY) : "Keep the cut exactly as it is. Only the fonts, the colors and the way the captions are written change.",
    requested_by: viewer.id,
  });
  if (error) return fail(t("Couldn't start the engine.", "Impossible de lancer le moteur."));
  if (!video.internal && version.status === "draft") await db.from("versions").update({ status: "fixes_requested", decided_at: new Date().toISOString() }).eq("id", version.id);
  await db.from("videos").update({ status: "editing" }).eq("id", video.id);
  refresh();
  return done(t("The engine is making the changes.", "Le moteur fait les modifications."));
}

// ---------------------------------------------------------------- covers

export async function askThumbnails(input: { versionId: string; instructions?: string; atMs?: number | null; baseId?: string; headline?: string }): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const version = await visibleVersion(input.versionId);
  if (!version) return fail(t("Version not found.", "Version introuvable."));
  const db = await agencyDb();
  const { count } = await db.from("thumbnail_jobs").select("id", { count: "exact", head: true }).eq("video_id", version.video_id).in("status", ["queued", "running"]);
  if (count) return fail(t("Covers are already on their way.", "Des miniatures arrivent déjà."));
  if (input.baseId) {
    const { data: base } = UUID.test(input.baseId) ? await db.from("thumbnails").select("id").eq("id", input.baseId).eq("video_id", version.video_id).maybeSingle() : { data: null };
    if (!base) return fail(t("Cover not found.", "Miniature introuvable."));
  }
  const { error } = await db.from("thumbnail_jobs").insert({
    video_id: version.video_id,
    version_id: version.id,
    instructions: input.instructions?.trim().slice(0, 2000) || null,
    at_ms: typeof input.atMs === "number" && input.atMs >= 0 ? Math.round(input.atMs) : null,
    base_id: input.baseId ?? null,
    headline: input.headline === undefined ? null : input.headline.trim().slice(0, 120),
    requested_by: viewer.id,
  });
  if (error) return fail(t("Couldn't ask for covers.", "Impossible de demander des miniatures."));
  refresh();
  return done();
}

export async function pickThumbnail(id: string): Promise<ActionResult> {
  await requireRole("admin", "editor");
  const t = await getT();
  const { data: thumb } = UUID.test(id) ? await (await createClient()).from("thumbnails").select("id, video_id").eq("id", id).maybeSingle() : { data: null };
  if (!thumb) return fail(t("Cover not found.", "Miniature introuvable."));
  const db = await agencyDb();
  // One at a time per video (thumbnails_one_picked_idx): the old one lets go first.
  await db.from("thumbnails").update({ picked: false }).eq("video_id", thumb.video_id).eq("picked", true);
  const { error } = await db.from("thumbnails").update({ picked: true }).eq("id", thumb.id);
  if (error) return fail(t("Couldn't pick this cover.", "Impossible de choisir cette miniature."));
  refresh();
  return done();
}

export async function removeThumbnail(id: string): Promise<ActionResult> {
  await requireRole("admin", "editor");
  const t = await getT();
  const { data: thumb } = UUID.test(id) ? await (await createClient()).from("thumbnails").select("id, storage_path, frame_path").eq("id", id).maybeSingle() : { data: null };
  if (!thumb) return done();
  const db = await agencyDb();
  const { error } = await db.from("thumbnails").delete().eq("id", thumb.id);
  if (error) return fail(t("Couldn't remove it.", "Impossible de la retirer."));
  await db.storage.from("versions").remove([thumb.storage_path, ...(thumb.frame_path ? [thumb.frame_path] : [])]);
  refresh();
  return done();
}
