import "server-only";
import { cache } from "react";
import { requireRole, type Role, type Viewer } from "@/lib/auth";
import { requireApp } from "@/lib/brand-server";
import { clientFaces } from "@/lib/client-pictures";
import { signedUrls } from "@/lib/storage";
import type { Db } from "@/lib/supabase/admin";
import { agencyDb } from "@/lib/supabase/agency";
import { createClient } from "@/lib/supabase/server";
import { SENT_CUT, SENT_SCRIPT, byWait, follow, type Follow } from "./follow";

// The clients' videos and scripts, for whoever follows them with the clients: the client service
// and the managers (every client), an editor (their own). They read what the client reads: the
// scripts and the cuts the studio has sent, never a draft.

export const FOLLOW: Role[] = ["admin", "support", "editor"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// An editor reads as themselves, so only their clients' videos. The client service has no videos
// of its own in the database: it reads through here, inside its studio.
export const followDb = async (viewer: Viewer): Promise<Db> => (viewer.role === "editor" ? await createClient() : await agencyDb());

export async function followViewer(): Promise<{ viewer: Viewer; db: Db }> {
  await requireApp("service");
  const viewer = await requireRole(...FOLLOW);
  return { viewer, db: await followDb(viewer) };
}

const PICK = "id, title, status, aspect, updated_at, post_at, client:clients(id, name, contact_name), scripts(status, updated_at), versions(id, number, status, sent_at, created_at, storage_path), shoots(starts_at)";
const films = (db: Db) => db.from("videos").select(PICK).eq("internal", false).not("client_id", "is", null);
type Film = NonNullable<Awaited<ReturnType<typeof films>>["data"]>[number];

export type FollowRow = Follow & { id: string; title: string; updated: string; client: { id: string; name: string }; shootAt: string | null; postAt: string | null };

function read(v: Film, now: string) {
  const cut = v.versions.filter((x) => SENT_CUT.includes(x.status)).sort((a, b) => b.number - a.number)[0] ?? null;
  const shootAt = v.shoots.map((s) => s.starts_at).filter((at) => at > now).sort()[0] ?? null;
  const row: FollowRow = {
    ...follow({ status: v.status, script: v.scripts && { status: v.scripts.status, at: v.scripts.updated_at }, cut: cut && { number: cut.number, status: cut.status, at: cut.sent_at ?? cut.created_at }, nextShoot: shootAt }),
    id: v.id,
    title: v.title,
    updated: v.updated_at,
    client: { id: v.client!.id, name: v.client!.name },
    shootAt,
    postAt: v.post_at,
  };
  return { row, cut };
}

export const loadFollow = cache(async (viewer: Viewer): Promise<FollowRow[]> => {
  const { data } = await films(await followDb(viewer)).order("updated_at", { ascending: false }).limit(1000);
  const now = new Date().toISOString();
  return (data ?? []).filter((v) => v.client).map((v) => read(v, now).row).sort(byWait);
});

// Which client's video it is, when this person follows it.
export async function followedVideo(viewer: Viewer, videoId: string) {
  if (!FOLLOW.includes(viewer.role) || !UUID.test(videoId)) return null;
  const { data } = await (await followDb(viewer)).from("videos").select("id, title, client_id").eq("id", videoId).eq("internal", false).maybeSingle();
  return data?.client_id ? { ...data, client_id: data.client_id } : null;
}

// One of them with its script, its newest cut and what the client asked for so far.
export async function loadFollowed(viewer: Viewer, videoId: string) {
  if (!UUID.test(videoId)) return null;
  const db = await followDb(viewer);
  const { data: film } = await films(db).eq("id", videoId).maybeSingle();
  if (!film?.client) return null;
  const { row, cut } = read(film, new Date().toISOString());
  const [{ data: script }, { data: asks }, { data: comments }, urls, faces] = await Promise.all([
    db.from("scripts").select("status, body, beats, shot_list, shoot_plan").eq("video_id", videoId).in("status", SENT_SCRIPT).maybeSingle(),
    db.from("script_revisions").select("id, request, created_at").eq("video_id", videoId).eq("kind", "client").not("request", "is", null).order("created_at", { ascending: false }).limit(20),
    db.from("comments").select("id, body, timecode_ms, created_at, author:profiles!inner(role), version:versions!inner(video_id, number)").eq("version.video_id", videoId).eq("internal", false).in("author.role", ["client", "support"]).order("created_at", { ascending: false }).limit(20),
    signedUrls("versions", cut ? [cut.storage_path] : []),
    clientFaces(),
  ]);
  return {
    ...row,
    aspect: film.aspect,
    contact: film.client.contact_name,
    face: faces.get(film.client.id) ?? null,
    script: script?.body.trim() ? script : null,
    cut: cut && { id: cut.id, number: cut.number, url: urls.get(cut.storage_path) ?? null },
    asked: [
      ...(asks ?? []).map((a) => ({ id: a.id, body: a.request!, at: a.created_at, about: "script" as const, number: null, ms: null })),
      ...(comments ?? []).map((c) => ({ id: c.id, body: c.body, at: c.created_at, about: "cut" as const, number: c.version.number, ms: c.timecode_ms })),
    ].sort((a, b) => b.at.localeCompare(a.at)),
  };
}
export type Followed = NonNullable<Awaited<ReturnType<typeof loadFollowed>>>;
