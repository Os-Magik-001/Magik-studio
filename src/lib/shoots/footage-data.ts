import "server-only";
import { clientVideo } from "@/lib/access";
import type { Viewer } from "@/lib/auth";
import type { Db } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { notify } from "@/lib/notify";
import type { DriveFile } from "@/lib/drive";
import { videoStatusIndex } from "@/lib/workflow";
import { l } from "@/lib/i18n";

// The footage of a shoot, one video at a time: what the drop page shows, and how files join,
// leave or change video.

const HEX = /^#[0-9a-f]{6}$/i;

// All its footage was handed over: said so, or the edit has started since.
export const footageDone = (v: { footage_complete_at: string | null; status: Parameters<typeof videoStatusIndex>[0] }) => !!v.footage_complete_at || videoStatusIndex(v.status) >= videoStatusIndex("editing");

export type DropFile = { id: string; name: string; size: number | null; drive: boolean; mine: boolean };
export type DropVideo = {
  id: string;
  title: string;
  files: DropFile[];
  done: boolean;
  // Files that came after the footage was said to be complete.
  late: number;
  // The edit is being made: its files stay where they are.
  editing: boolean;
};
export type ShootDrop = {
  client: { id: string; name: string };
  colors: string[];
  startsAt: string | null;
  location: string | null;
  videos: DropVideo[];
};

const byOrder = (a: { created_at: string; title: string }, b: { created_at: string; title: string }) => a.created_at.localeCompare(b.created_at) || a.title.localeCompare(b.title, undefined, { numeric: true });

// The videos filmed in the same shoot as this one, in their order: the same client at the same
// time, among the ones this person can see. A video with no shoot planned stands alone.
export async function shootOf(videoId: string) {
  const video = await clientVideo(videoId);
  if (!video) return null;
  const supabase = await createClient();
  const { data: shoots } = await supabase.from("shoots").select("starts_at, location").eq("video_id", videoId);
  // Filmed twice: the shoot closest to today is the one being handed over.
  const away = (s: { starts_at: string }) => Math.abs(Date.parse(s.starts_at) - Date.now());
  const shoot = (shoots ?? []).sort((a, b) => away(a) - away(b))[0] ?? null;
  const columns = "id, title, status, footage_complete_at, created_at";
  const { data: together } = shoot
    ? await supabase.from("shoots").select(`videos!inner(${columns}, client_id, internal)`).eq("starts_at", shoot.starts_at).eq("videos.client_id", video.client_id).eq("videos.internal", false)
    : { data: null };
  const { data: alone } = together?.length ? { data: null } : await supabase.from("videos").select(columns).eq("id", videoId);
  const all = together?.length ? together.flatMap((s) => (s.videos ? [s.videos] : [])) : (alone ?? []);
  const videos = [...new Map(all.map((v) => [v.id, v])).values()].sort(byOrder);
  return { clientId: video.client_id, shoot, videos };
}

export async function shootDrop(videoId: string, viewer: Viewer): Promise<ShootDrop | null> {
  const found = await shootOf(videoId);
  if (!found) return null;
  const ids = found.videos.map((v) => v.id);
  const [supabase, db] = await Promise.all([createClient(), agencyDb()]);
  const [{ data: client }, { data: kit }, { data: files }, { data: jobs }] = await Promise.all([
    supabase.from("clients").select("id, name").eq("id", found.clientId).maybeSingle(),
    supabase.from("brand_kits").select("colors").eq("client_id", found.clientId).maybeSingle(),
    supabase.from("footage").select("id, video_id, file_name, size_bytes, source, uploaded_by, created_at").in("video_id", ids).order("created_at").order("file_name"),
    db.from("edit_jobs").select("video_id").in("video_id", ids).in("status", ["queued", "running"]),
  ]);
  const editing = new Set((jobs ?? []).map((j) => j.video_id));
  return {
    client: { id: found.clientId, name: client?.name ?? "" },
    colors: (kit?.colors ?? []).filter((c) => HEX.test(c)),
    startsAt: found.shoot?.starts_at ?? null,
    location: found.shoot?.location ?? null,
    videos: found.videos.map((v) => {
      const own = (files ?? []).filter((f) => f.video_id === v.id);
      return {
        id: v.id,
        title: v.title,
        files: own.map((f) => ({ id: f.id, name: f.file_name, size: f.size_bytes, drive: f.source === "drive", mine: viewer.role !== "videographer" || f.uploaded_by === viewer.id })),
        done: footageDone(v),
        late: v.footage_complete_at ? own.filter((f) => f.created_at > v.footage_complete_at!).length : 0,
        editing: editing.has(v.id),
      };
    }),
  };
}

// The editor hears that a video's footage is coming in: once, not for each of forty clips. Asked
// before the new files are written down.
const QUIET_MS = 30 * 60_000;
export async function firstOfBatch(db: Db, videoId: string) {
  const { count } = await db.from("footage").select("id", { count: "exact", head: true }).eq("video_id", videoId).gte("created_at", new Date(Date.now() - QUIET_MS).toISOString());
  return !count;
}

// Links Drive files to a video, leaving out the ones it already has and (`others`) the ones
// that already belong to another video of the same shoot.
export async function linkDriveFiles(db: Db, video: { id: string; title: string }, files: DriveFile[], by: string, others: string[] = []) {
  const { data: existing } = await db.from("footage").select("drive_file_id, video_id").in("video_id", [video.id, ...others]).not("drive_file_id", "is", null);
  const here = new Set(existing?.filter((f) => f.video_id === video.id).map((f) => f.drive_file_id));
  const there = new Map(existing?.filter((f) => f.video_id !== video.id).map((f) => [f.drive_file_id, f.video_id]));
  const fresh = files.filter((f) => !here.has(f.id) && !there.has(f.id));
  const elsewhere = files.filter((f) => !here.has(f.id) && there.has(f.id));
  const result = { added: fresh.length, first: fresh[0]?.name ?? null, elsewhere: elsewhere.length, elsewhereIn: elsewhere.length ? there.get(elsewhere[0].id)! : null, error: false };
  if (!fresh.length) return result;
  const first = await firstOfBatch(db, video.id);
  const { error } = await db.from("footage").insert(
    fresh.map((f) => ({ video_id: video.id, source: "drive" as const, drive_file_id: f.id, drive_url: f.webViewLink, file_name: f.name, size_bytes: f.size, content_type: f.mimeType, uploaded_by: by })),
  );
  if (error) return { ...result, added: 0, error: true };
  await db.from("videos").update({ status: "footage_in" }).eq("id", video.id).in("status", ["script", "shoot"]);
  if (first) await notify({ videoId: video.id, editor: true, exclude: by }, { kind: "footage_in", title: l(`Footage arrived: ${video.title}`, `Images reçues : ${video.title}`), body: fresh.length === 1 ? fresh[0].name : l(`${fresh.length} files from Google Drive`, `${fresh.length} fichiers de Google Drive`) });
  return result;
}

// A video whose last file left has no footage to wait on any more: back to its shoot.
export async function settleEmpty(db: Db, videoId: string) {
  const { count } = await db.from("footage").select("id", { count: "exact", head: true }).eq("video_id", videoId);
  if (count === 0) await db.from("videos").update({ status: "shoot", footage_complete_at: null }).eq("id", videoId).eq("status", "footage_in");
}
