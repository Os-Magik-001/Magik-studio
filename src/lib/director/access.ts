import "server-only";
import { notFound } from "next/navigation";
import { requireRole, type Viewer } from "@/lib/auth";
import { agencyDb } from "@/lib/supabase/agency";
import type { Db } from "@/lib/supabase/admin";
import type { Plan, Take } from "./types";

// Who may use the Filming Director: the studio's team (every session of the studio) and
// clients (their own sessions only). Checked on the server for every page and every action.
export async function filmViewer(): Promise<Viewer> {
  return requireRole("admin", "editor", "videographer", "client");
}

export type Session = { id: string; title: string; clientId: string | null; videoId: string | null; plan: Plan; status: "filming" | "done"; createdAt: string; createdBy: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A session, if this person may see it. Null otherwise: the caller answers "not found".
export async function findSession(viewer: Viewer, id: string, db?: Db): Promise<Session | null> {
  if (!UUID.test(id)) return null;
  const client = db ?? (await agencyDb());
  const { data } = await client.from("film_sessions").select("id, title, client_id, video_id, plan, status, created_at, created_by").eq("id", id).maybeSingle();
  if (!data) return null;
  if (viewer.role === "client" && data.client_id !== viewer.clientId) return null;
  return { id: data.id, title: data.title, clientId: data.client_id, videoId: data.video_id, plan: data.plan as unknown as Plan, status: data.status === "done" ? "done" : "filming", createdAt: data.created_at, createdBy: data.created_by };
}

export async function sessionOr404(viewer: Viewer, id: string, db?: Db): Promise<Session> {
  return (await findSession(viewer, id, db)) ?? notFound();
}

export async function takesOf(sessionId: string, db?: Db): Promise<Take[]> {
  const client = db ?? (await agencyDb());
  const { data } = await client.from("film_takes").select("id, shot_id, number, good, badge, note, seconds, thumb, uploaded, storage_path, created_at").eq("session_id", sessionId).order("created_at");
  return (data ?? []).map((t) => ({ id: t.id, shotId: t.shot_id, number: t.number, good: t.good, badge: t.badge, seconds: t.seconds, thumb: t.thumb, uploaded: t.uploaded, path: t.storage_path, note: t.note, createdAt: t.created_at }));
}

// The take that counts for each shot: the latest one kept.
export function keptByShot(takes: Take[]): Map<string, Take> {
  const kept = new Map<string, Take>();
  for (const take of takes) if (take.good) kept.set(take.shotId, take);
  return kept;
}
