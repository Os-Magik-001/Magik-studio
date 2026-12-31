"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { visibleVideo } from "@/lib/access";
import { done, fail, text, type ActionResult } from "@/lib/action-result";
import { getViewer, type Viewer } from "@/lib/auth";
import { requireApp } from "@/lib/brand-server";
import { isId, keptFiles } from "@/lib/clips/data";
import { onlineVideo, readCut, readSettings, type Range } from "@/lib/clips/settings";
import { isLook } from "@/lib/clips/looks";
import type { Json } from "@/lib/database.types";
import { DriveError, driveConfigured, parseDriveLink, resolveDriveVideos } from "@/lib/drive";
import { l } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { agencyDb } from "@/lib/supabase/agency";
import { createClient } from "@/lib/supabase/server";

// Mass clipping: long footage goes to the engine, which finds the moments and makes the clips
// (engine/src/clips); people keep the ones they like. Rows are read as the signed-in person, so
// nobody reaches the footage of a client they don't work with, and written by the server.

const FILES_MAX = 20;

async function team(): Promise<Viewer | null> {
  await requireApp("clips");
  const viewer = await getViewer();
  return viewer.role === "admin" || viewer.role === "editor" ? viewer : null;
}
const NOT_TEAM = l("Only the studio's team makes clips.", "Seule l'équipe du studio fait des clips.");

// ---------------------------------------------------------------- a new project

type Found = { kind: "drive" | "link" | "storage"; drive_file_id?: string; url?: string; storage_path?: string; name: string };

// What a link holds: a file or a folder of Google Drive, or a video online.
async function filesOf(formData: FormData): Promise<{ files: Found[]; title: string } | { error: string }> {
  const t = await getT();
  const video = text(formData, "videoId");
  if (video) {
    const seen = isId(video) ? await visibleVideo(video) : null;
    if (!seen) return { error: t("Video not found.", "Vidéo introuvable.") };
    const { data } = await (await agencyDb()).from("footage").select("storage_path, file_name, source, drive_file_id").eq("video_id", seen.id).order("created_at").limit(FILES_MAX + 1);
    const files = (data ?? []).flatMap((f): Found[] =>
      f.source === "drive" && f.drive_file_id ? [{ kind: "drive", drive_file_id: f.drive_file_id, name: f.file_name }] : f.storage_path ? [{ kind: "storage", storage_path: f.storage_path, name: f.file_name }] : [],
    );
    return files.length ? { files, title: seen.title } : { error: t("This video has no footage.", "Cette vidéo n'a pas d'images.") };
  }
  const link = text(formData, "link");
  if (!link) return { error: t("Paste a link first.", "Collez d'abord un lien.") };
  const online = onlineVideo(link);
  if (online) return { files: [{ kind: "link", url: online, name: "" }], title: "" };
  const id = parseDriveLink(link);
  if (!id) return { error: t("Paste a Google Drive link, or the link of a YouTube or Vimeo video.", "Collez un lien Google Drive, ou le lien d'une vidéo YouTube ou Vimeo.") };
  if (!driveConfigured()) return { error: t("Google Drive isn't connected yet.", "Google Drive n'est pas encore connecté.") };
  try {
    const files = await resolveDriveVideos(id, FILES_MAX + 1);
    if (!files.length) return { error: t("There's no video in this folder.", "Il n'y a pas de vidéo dans ce dossier.") };
    return { files: files.map((f) => ({ kind: "drive", drive_file_id: f.id, name: f.name })), title: files.length === 1 ? files[0].name.replace(/\.[a-z0-9]{2,4}$/i, "") : "" };
  } catch (e) {
    if (e instanceof DriveError) return { error: t(e.said) };
    console.error("[clips] drive", e);
    return { error: t("Google Drive didn't answer. Try again.", "Google Drive n'a pas répondu. Réessayez.") };
  }
}

// The first page's answer: the link is looked at before anything else is asked.
export async function lookAtFootage(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [viewer, t] = [await team(), await getT()];
  if (!viewer) return fail(t(NOT_TEAM));
  const found = await filesOf(formData);
  if ("error" in found) return fail(found.error);
  if (found.files.length > FILES_MAX) return fail(t(`This folder holds more than ${FILES_MAX} videos. Give a smaller one.`, `Ce dossier contient plus de ${FILES_MAX} vidéos. Donnez-en un plus petit.`));
  return done(undefined, { count: String(found.files.length), title: found.title, name: found.files[0].name, kind: found.files[0].kind });
}

export async function startClips(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [viewer, t] = [await team(), await getT()];
  if (!viewer) return fail(t(NOT_TEAM));
  const found = await filesOf(formData);
  if ("error" in found) return fail(found.error);
  if (found.files.length > FILES_MAX) return fail(t(`At most ${FILES_MAX} videos at once.`, `Au plus ${FILES_MAX} vidéos à la fois.`));
  if (found.files.some((f) => f.kind === "link") && text(formData, "rights") !== "yes") return fail(t("Confirm that you may use this video.", "Confirmez que vous pouvez utiliser cette vidéo."));

  const whom = text(formData, "clientId");
  if (whom !== "studio") {
    const { data: client } = isId(whom) ? await (await createClient()).from("clients").select("id").eq("id", whom).maybeSingle() : { data: null };
    if (!client) return fail(t("Pick who the clips are for.", "Choisissez pour qui sont les clips."));
  }
  const settings = readSettings({
    count: text(formData, "count") ? Number(text(formData, "count")) : null,
    length: text(formData, "length"),
    look: isLook(text(formData, "look")) ? text(formData, "look") : "auto",
    titles: text(formData, "titles") !== "no",
    versions: Number(text(formData, "versions")),
    pace: text(formData, "pace"),
    framing: text(formData, "framing"),
    language: text(formData, "language"),
    notes: text(formData, "notes"),
    label: text(formData, "label"),
  });
  const title = (text(formData, "title") || found.title || t("New clips", "Nouveaux clips")).slice(0, 160);

  const db = await agencyDb();
  const { data: project, error } = await db
    .from("clip_projects")
    // The engine takes it once its footage is written down (below).
    .insert({ client_id: whom === "studio" ? null : whom, title, settings: settings as unknown as Json, status: "done", created_by: viewer.id })
    .select("id")
    .single();
  if (error || !project) {
    console.error("[clips] start", error?.message);
    return fail(t("It couldn't be started. Try again.", "Le lancement a échoué. Réessayez."));
  }
  const { error: left } = await db.from("clip_sources").insert(found.files.map((f, i) => ({ ...f, project_id: project.id, position: i })));
  const { error: off } = left ? { error: left } : await db.from("clip_projects").update({ status: "waiting" }).eq("id", project.id);
  if (off) {
    console.error("[clips] sources", off.message);
    await db.from("clip_projects").delete().eq("id", project.id);
    return fail(t("It couldn't be started. Try again.", "Le lancement a échoué. Réessayez."));
  }
  redirect(`/clips/${project.id}`);
}

// ---------------------------------------------------------------- a project

async function projectOf(formData: FormData) {
  const viewer = await team();
  const id = text(formData, "projectId");
  if (!viewer || !isId(id)) return null;
  const { data } = await (await createClient()).from("clip_projects").select("id, title, client_id, step, status").eq("id", id).maybeSingle();
  return data ? { viewer, project: data } : null;
}
const NO_PROJECT = l("Project not found.", "Projet introuvable.");

// Something stopped it: it goes again from the step it was at.
export async function retryProject(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [ctx, t] = [await projectOf(formData), await getT()];
  if (!ctx) return fail(t(NO_PROJECT));
  await (await agencyDb()).from("clip_projects").update({ status: "waiting", error: null, attempts: 0 }).eq("id", ctx.project.id).eq("status", "failed");
  refresh();
  return done();
}

// Nothing was found, or not what they wanted: what was said is already written down, so only the
// choice is made again, with what to look for.
export async function searchAgain(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [ctx, t] = [await projectOf(formData), await getT()];
  if (!ctx) return fail(t(NO_PROJECT));
  const db = await agencyDb();
  const { data: now } = await db.from("clip_projects").select("settings, clips(id)").eq("id", ctx.project.id).maybeSingle();
  if (!now || now.clips.length) return fail(t("This video already has clips.", "Cette vidéo a déjà des clips."));
  const settings = { ...readSettings(now.settings), notes: text(formData, "notes").slice(0, 2000) };
  const length = text(formData, "length");
  if (length) settings.length = readSettings({ length }).length;
  const { error } = await db.from("clip_projects").update({ settings: settings as unknown as Json, step: "choose", status: "waiting", progress: 0, error: null, attempts: 0, finished_at: null }).eq("id", ctx.project.id).eq("status", "done");
  if (error) return fail(t("It couldn't be started. Try again.", "Le lancement a échoué. Réessayez."));
  refresh();
  return done();
}

export async function removeProject(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [ctx, t] = [await projectOf(formData), await getT()];
  if (!ctx) return fail(t(NO_PROJECT));
  const db = await agencyDb();
  const { data: files } = await db.from("clips").select("preview_path, poster_path, file_path").eq("project_id", ctx.project.id);
  const { error } = await db.from("clip_projects").delete().eq("id", ctx.project.id);
  if (error) {
    console.error("[clips] remove", error.message);
    return fail(t("It couldn't be deleted. Try again.", "La suppression a échoué. Réessayez."));
  }
  // The videos already sent to production have their own copy.
  const paths = (files ?? []).flatMap((c) => [c.preview_path, c.poster_path, c.file_path]).filter((p): p is string => !!p);
  for (let i = 0; i < paths.length; i += 500) await db.storage.from("clips").remove(paths.slice(i, i + 500));
  return done();
}

// The kept clips that are ready, to download one after the other.
export async function filesToDownload(projectId: string): Promise<{ id: string; name: string; url: string }[]> {
  return (await team()) ? keptFiles(projectId) : [];
}

// ---------------------------------------------------------------- the clips

async function clipOf(formData: FormData) {
  const viewer = await team();
  const id = text(formData, "clipId");
  if (!viewer || !isId(id)) return null;
  const { data } = await (await createClient()).from("clips").select("id, project_id, status, decision, title, title_accent, post, hashtags, cut, fixes, preview_path, file_path, video_id, clip_sources(talk)").eq("id", id).maybeSingle();
  return data ? { viewer, clip: data } : null;
}
const NO_CLIP = l("Clip not found.", "Clip introuvable.");

// Keep it, skip it, or take the answer back. A clip that is kept has its full file sent.
export async function judgeClip(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [ctx, t] = [await clipOf(formData), await getT()];
  if (!ctx) return fail(t(NO_CLIP));
  const say = text(formData, "decision");
  const decision = say === "kept" || say === "skipped" ? say : "new";
  const now = new Date().toISOString();
  const gone = ctx.clip.status === "ready" && !ctx.clip.preview_path;
  const { error } = await (await agencyDb())
    .from("clips")
    .update({
      decision,
      decided_by: decision === "new" ? null : ctx.viewer.id,
      decided_at: decision === "new" ? null : now,
      ...(decision === "kept" ? { wanted_at: now } : {}),
      // Skipped long enough ago for its copy to be put away: it is made again.
      ...(decision !== "skipped" && gone ? { status: "queued", attempts: 0 } : {}),
    })
    .eq("id", ctx.clip.id);
  if (error) return fail(t("It couldn't be saved. Try again.", "L'enregistrement a échoué. Réessayez."));
  refresh();
  return done();
}

// The words, the title and the look of a clip: anything seen or heard makes it again.
export async function changeClip(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [ctx, t] = [await clipOf(formData), await getT()];
  if (!ctx) return fail(t(NO_CLIP));
  const { clip } = ctx;
  if (clip.status === "making") return fail(t("It's being made. One moment.", "Il est en train d'être fait. Un instant."));
  const cut = readCut(clip.cut);
  const words = (clip.clip_sources?.talk as { words?: unknown[] } | null)?.words?.length ?? 0;
  let changed = false;

  if (formData.has("ranges")) {
    let ranges: Range[] = [];
    let opening = 0;
    try {
      const sent = readCut(JSON.parse(text(formData, "ranges")));
      ranges = sent.ranges.filter(([, b]) => b < words);
      opening = sent.opening;
    } catch {}
    if (!ranges.length || ranges.length > 60) return fail(t("Keep at least one sentence.", "Gardez au moins une phrase."));
    changed ||= JSON.stringify([ranges, opening]) !== JSON.stringify([cut.ranges, cut.opening]);
    cut.ranges = ranges;
    cut.opening = opening;
  }
  const look = text(formData, "look");
  if (look && isLook(look) && look !== cut.look) {
    cut.look = look;
    changed = true;
  }
  const colour = text(formData, "colour");
  if (colour) {
    const next = colour === "filmed" ? "filmed" : undefined;
    changed ||= next !== cut.colour;
    cut.colour = next;
  }
  const framing = text(formData, "framing");
  if (framing) {
    const next = readCut({ ...cut, framing }).framing;
    changed ||= next !== cut.framing;
    cut.framing = next;
  }
  let fixes = (clip.fixes ?? {}) as Record<string, string>;
  if (formData.has("fixes")) {
    try {
      const sent = JSON.parse(text(formData, "fixes")) as Record<string, unknown>;
      const next = Object.fromEntries(Object.entries(sent).flatMap(([k, v]) => (/^\d{1,7}$/.test(k) && Number(k) < words && typeof v === "string" && (v.trim() || fixes[k] === "") ? [[k, v.trim().slice(0, 60)]] : [])));
      changed ||= JSON.stringify(next) !== JSON.stringify(fixes);
      fixes = next;
    } catch {}
  }
  const title = formData.has("title") ? text(formData, "title").replace(/\s+/g, " ").slice(0, 120) || null : clip.title;
  changed ||= title !== clip.title;
  const accent = title && clip.title_accent && title.includes(clip.title_accent) ? clip.title_accent : null;

  const { error } = await (await agencyDb())
    .from("clips")
    .update({
      cut: cut as unknown as Json,
      fixes,
      title,
      title_accent: accent,
      ...(changed ? { status: "queued", attempts: 0, error: null } : {}),
    })
    .eq("id", clip.id)
    // Taken by the engine a second ago: the change would be lost.
    .neq("status", "making");
  if (error) return fail(t("It couldn't be saved. Try again.", "L'enregistrement a échoué. Réessayez."));
  refresh();
  return done(changed ? t("It's being made again.", "Il est refait.") : t("Nothing changed.", "Rien n'a changé."));
}

// The post's words aren't in the picture: they are saved at once.
export async function savePost(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [ctx, t] = [await clipOf(formData), await getT()];
  if (!ctx) return fail(t(NO_CLIP));
  const hashtags = [...new Set(text(formData, "hashtags").split(/[\s,]+/).map((h) => h.replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "")).filter(Boolean))].slice(0, 5);
  const { error } = await (await agencyDb()).from("clips").update({ post: text(formData, "post").replace(/\r\n?/g, "\n").slice(0, 2000), hashtags }).eq("id", ctx.clip.id);
  if (error) return fail(t("It couldn't be saved. Try again.", "L'enregistrement a échoué. Réessayez."));
  refresh();
  return done(t("Saved.", "Enregistré."));
}

export async function retryClip(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [ctx, t] = [await clipOf(formData), await getT()];
  if (!ctx) return fail(t(NO_CLIP));
  await (await agencyDb()).from("clips").update({ status: "queued", attempts: 0, error: null }).eq("id", ctx.clip.id).eq("status", "failed");
  refresh();
  return done();
}

// Someone wants the full file again, after it was put away.
export async function wantClip(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [ctx, t] = [await clipOf(formData), await getT()];
  if (!ctx) return fail(t(NO_CLIP));
  await (await agencyDb()).from("clips").update({ wanted_at: new Date().toISOString() }).eq("id", ctx.clip.id);
  refresh();
  return done();
}

// ---------------------------------------------------------------- on to production

// The kept clips become videos of the client (or the studio's own), each with its finished file as
// version 1, waiting for the editor's check like any edit: from there, the client's review, the
// calendar and the trial reels. A clip changed since goes back as the next version of its video.
export async function sendClips(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const [ctx, t] = [await projectOf(formData), await getT()];
  if (!ctx) return fail(t(NO_PROJECT));
  const { data } = await (await createClient())
    .from("clips")
    .select("id, number, version, title, why, post, hashtags, file_path, made, video_id, sent_made")
    .eq("project_id", ctx.project.id)
    .eq("decision", "kept")
    .eq("status", "ready")
    .not("file_path", "is", null)
    .order("number")
    .order("version");
  const clips = (data ?? []).filter((c) => !c.video_id || c.sent_made !== c.made);
  if (!clips.length) return fail(t("The full files are still on their way. Try again in a minute.", "Les fichiers complets sont encore en route. Réessayez dans une minute."));

  const db = await agencyDb();
  let sent = 0;
  for (const c of clips) {
    // Two people pressing at once: only one of them gets the clip.
    const { data: mine } = await db.from("clips").update({ sent_made: c.made }).eq("id", c.id).eq("made", c.made).or(`video_id.is.null,sent_made.is.null,sent_made.neq.${c.made}`).select("id");
    if (!mine?.length) continue;
    if (await sendOne(db, ctx, t, c)) sent++;
    else await db.from("clips").update({ sent_made: c.sent_made }).eq("id", c.id);
  }
  if (!sent) return fail(t("They couldn't be sent. Try again.", "L'envoi a échoué. Réessayez."));
  refresh();
  return done(t(`${sent} ${sent === 1 ? "clip is" : "clips are"} in production.`, `${sent} ${sent === 1 ? "clip est" : "clips sont"} en production.`));
}

type Sent = { id: string; number: number; title: string | null; why: string; post: string; hashtags: string[]; file_path: string | null; video_id: string | null };

async function sendOne(db: Awaited<ReturnType<typeof agencyDb>>, ctx: NonNullable<Awaited<ReturnType<typeof projectOf>>>, t: Awaited<ReturnType<typeof getT>>, c: Sent): Promise<boolean> {
  const title = (c.title ?? `${ctx.project.title} ${c.number}`).slice(0, 160);
  const tags = c.hashtags.map((h) => `#${h}`).join(" ");
  let videoId = c.video_id;
  if (!videoId) {
    const { data: video, error } = await db
      .from("videos")
      .insert({
        client_id: ctx.project.client_id,
        internal: !ctx.project.client_id,
        title,
        format: "podcast_clip",
        aspect: "9:16",
        status: "editor_check",
        brief: [c.why, c.post && `${t("Post", "Publication")} : ${c.post}${tags ? `\n${tags}` : ""}`].filter(Boolean).join("\n\n"),
        created_by: ctx.viewer.id,
        editor_id: ctx.viewer.role === "editor" ? ctx.viewer.id : null,
      })
      .select("id")
      .single();
    if (error || !video) {
      console.error("[clips] send", error?.message);
      return false;
    }
    videoId = video.id;
  }
  const { data: last } = await db.from("versions").select("number").eq("video_id", videoId).order("number", { ascending: false }).limit(1).maybeSingle();
  const path = `${videoId}/${randomUUID()}-clip.mp4`;
  const copied = await db.storage.from("clips").copy(c.file_path!, path, { destinationBucket: "versions" });
  const { error } = copied.error ? copied : await db.from("versions").insert({ video_id: videoId, number: (last?.number ?? 0) + 1, storage_path: path, file_name: `${title}.mp4`, made_by: "claude", notes: c.why || null, created_by: ctx.viewer.id });
  if (error) {
    console.error("[clips] send", error.message);
    if (!copied.error) await db.storage.from("versions").remove([path]);
    if (!c.video_id) await db.from("videos").delete().eq("id", videoId);
    return false;
  }
  await (c.video_id ? db.from("videos").update({ status: "editor_check" }).eq("id", videoId) : db.from("clips").update({ video_id: videoId }).eq("id", c.id));
  return true;
}
