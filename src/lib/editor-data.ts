import "server-only";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { downloadUrls, signedUrls } from "@/lib/storage";
import { brandChoices, lookOf, wornLook } from "@/lib/video-style";
import { editTimeline, parsePreview, type EditTimeline, type Preview } from "@/lib/edit-timeline";
import { friendlyError } from "@/lib/errors";
import type { Typography } from "@/lib/typography";
import type { StyleChoice } from "@/components/typography/style-picker";
import type { VersionStatus } from "@/lib/workflow";
import type { Lang } from "@/lib/i18n";

// Everything the editor shows of a video: its versions with their timeline, the notes written on
// each, its covers, its look, and what the engine is doing. The caller has checked that the
// viewer can see the video.

export type EditorNote = { id: string; body: string; atMs: number | null; strokes: [number, number][][]; resolved: boolean; mine: boolean; author: string };
export type EditorVersion = {
  id: string;
  number: number;
  status: VersionStatus;
  url: string | null;
  download: string | null;
  createdAt: string;
  timeline: EditTimeline | null;
  preview: Omit<Preview, "clean"> | null;
  stripUrl: string | null;
  // The style it was drawn in, when the engine noted it.
  look: Typography | null;
  notes: EditorNote[];
};
export type EditorCover = { id: string; versionId: string; url: string | null; download: string | null; headline: string; why: string | null; picked: boolean };
export type EditorData = {
  videoId: string;
  title: string;
  aspect: string;
  internal: boolean;
  versions: EditorVersion[];
  covers: EditorCover[];
  coverJob: { state: "busy" | "failed"; progress: string | null; error: string | null } | null;
  // made: its version is there already, only the timeline is left.
  job: { id: string; state: "queued" | "running" | "failed"; made?: boolean; progress: string | null; error: string | null } | null;
  style: StyleChoice;
};

type EditorVideo = { id: string; client_id: string | null; title: string; aspect: string; internal: boolean };

// The newest options first, each set in the order it was drawn. Picking one never moves them.
function inBatches<T extends { created_at: string }>(rows: T[]): T[] {
  const sets: T[][] = [];
  for (const row of [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const last = sets.at(-1)?.at(-1);
    if (last && Date.parse(row.created_at) - Date.parse(last.created_at) < 5000) sets.at(-1)!.push(row);
    else sets.push([row]);
  }
  return sets.reverse().flat();
}

export async function editorData(video: EditorVideo, studio: string, lang: Lang): Promise<EditorData> {
  const supabase = await createClient();
  const db = await agencyDb();
  const [{ data: versions }, { data: comments }, { data: jobs }, { data: thumbs }, { data: thumbJobs }, style] = await Promise.all([
    supabase.from("versions").select("id, number, status, storage_path, created_at, edit_plan, preview").eq("video_id", video.id).order("number", { ascending: false }).limit(30),
    supabase
      .from("comments")
      .select("id, version_id, body, timecode_ms, drawing, resolved, internal, created_at, author:profiles!comments_author_id_fkey(full_name, email), versions!inner(video_id)")
      .eq("versions.video_id", video.id)
      .is("parent_id", null)
      .order("created_at"),
    supabase.from("edit_jobs").select("id, status, progress, error, created_at").eq("video_id", video.id).order("created_at", { ascending: false }).limit(5),
    supabase.from("thumbnails").select("id, version_id, storage_path, headline, why, picked, created_at").eq("video_id", video.id).order("picked", { ascending: false }).order("created_at", { ascending: false }).limit(24),
    supabase.from("thumbnail_jobs").select("status, progress, error, created_at").eq("video_id", video.id).order("created_at", { ascending: false }).limit(1),
    videoStyle(db, video, studio),
  ]);

  const rows = (versions ?? []).map((v) => ({ v, preview: parsePreview(v.preview) }));
  const covers = inBatches(thumbs ?? []);
  const [urls, downloads] = await Promise.all([
    signedUrls("versions", [...rows.map((r) => r.v.storage_path), ...rows.flatMap((r) => (r.preview?.strip ? [r.preview.strip.path] : [])), ...covers.map((c) => c.storage_path)]),
    downloadUrls("versions", [
      ...rows.map((r) => ({ path: r.v.storage_path, name: `${video.title} v${r.v.number}` })),
      ...covers.map((c) => ({ path: c.storage_path, name: `${video.title} cover` })),
    ]),
  ]);

  const latest = rows[0]?.v;
  const last = jobs?.[0];
  const open = (jobs ?? []).find((j) => j.status === "queued" || j.status === "running");
  const failed = !open && last?.status === "failed" && (!latest || last.created_at > latest.created_at) ? last : null;
  const making = thumbJobs?.[0];

  return {
    videoId: video.id,
    title: video.title,
    aspect: video.aspect,
    internal: video.internal,
    versions: rows.map(({ v, preview }) => ({
      id: v.id,
      number: v.number,
      status: v.status,
      url: urls.get(v.storage_path) ?? null,
      download: downloads.get(v.storage_path) ?? null,
      createdAt: v.created_at,
      timeline: editTimeline(v.edit_plan),
      preview: preview && { fps: preview.fps, duration: preview.duration, strip: preview.strip, peaks: preview.peaks },
      stripUrl: preview?.strip ? (urls.get(preview.strip.path) ?? null) : null,
      look: wornLook(v.preview),
      notes: (comments ?? [])
        .filter((c) => c.version_id === v.id)
        .map((c) => ({
          id: c.id,
          body: c.body,
          atMs: c.timecode_ms,
          strokes: strokesOf(c.drawing),
          resolved: c.resolved,
          mine: c.internal,
          author: c.author?.full_name || c.author?.email || "",
        })),
    })),
    covers: covers.map((c) => ({ id: c.id, versionId: c.version_id, url: urls.get(c.storage_path) ?? null, download: downloads.get(c.storage_path) ?? null, headline: c.headline, why: c.why, picked: c.picked })),
    coverJob:
      making?.status === "queued" || making?.status === "running"
        ? { state: "busy", progress: making.progress, error: null }
        : making?.status === "failed"
          ? { state: "failed", progress: null, error: friendlyError(making.error, lang) }
          : null,
    job: open
      ? { id: open.id, state: open.status === "queued" ? "queued" : "running", made: open.status === "running" && !!latest && latest.created_at > open.created_at, progress: open.progress, error: null }
      : failed
        ? { id: failed.id, state: "failed", progress: null, error: friendlyError(failed.error, lang) }
        : null,
    style,
  };
}

const strokesOf = (v: unknown): [number, number][][] => {
  const strokes = (v as { strokes?: unknown } | null)?.strokes;
  return Array.isArray(strokes) ? (strokes as [number, number][][]) : [];
};

// What the style picker needs for a video: its look today, its client's brand, and the others.
export async function videoStyle(db: Awaited<ReturnType<typeof agencyDb>>, video: { id: string; client_id: string | null; title: string }, studio: string): Promise<StyleChoice> {
  const [{ data: row }, { data: client }, brands] = await Promise.all([
    db.from("videos").select("typography").eq("id", video.id).single(),
    video.client_id ? db.from("clients").select("name").eq("id", video.client_id).maybeSingle() : Promise.resolve({ data: null }),
    brandChoices(db),
  ]);
  const { look, brand, set } = await lookOf(db, { client_id: video.client_id, typography: row?.typography ?? null });
  return {
    initial: look,
    brand: { name: client?.name ?? studio, look: brand, set },
    others: brands.filter((b) => b.id !== video.client_id),
    title: video.title,
    hasClient: !!video.client_id,
  };
}
