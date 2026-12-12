import "server-only";
import { notFound } from "next/navigation";
import { requireRole, type Viewer } from "@/lib/auth";
import { asBeats, asShootPlan, type ShootPlan } from "@/lib/agent-types";
import { readAnswers } from "@/lib/questionnaire";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import type { Db } from "@/lib/supabase/admin";
import { parseShotList, type ScriptStatus } from "@/lib/workflow";
import type { Json } from "@/lib/database.types";
import { planFromScript } from "./script-plan";
import type { Plan, Take } from "./types";

// Who may use the Filming Director: the studio manager (every film of the studio), the
// videographer and the editor (their own films and those of the videos they work on), and
// clients (their own films only). Checked on the server for every page and every action.
export async function filmViewer(): Promise<Viewer> {
  return requireRole("admin", "editor", "videographer", "client");
}

export type Session = { id: string; title: string; clientId: string | null; videoId: string | null; plan: Plan; status: "filming" | "done"; createdAt: string; createdBy: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The videos this person may see, by the database's own rules for their role: a videographer
// sees the videos they shoot, an editor the ones they edit, a client their own.
export async function visibleVideo(videoId: string) {
  if (!UUID.test(videoId)) return null;
  const { data } = await (await createClient()).from("videos").select("id, title, client_id").eq("id", videoId).maybeSingle();
  return data;
}

// A session, if this person may see it. Null otherwise: the caller answers "not found".
export async function findSession(viewer: Viewer, id: string, db?: Db): Promise<Session | null> {
  if (!UUID.test(id)) return null;
  const client = db ?? (await agencyDb());
  const { data } = await client.from("film_sessions").select("id, title, client_id, video_id, plan, status, created_at, created_by").eq("id", id).maybeSingle();
  if (!data) return null;
  if (viewer.role === "client" && data.client_id !== viewer.clientId) return null;
  if ((viewer.role === "videographer" || viewer.role === "editor") && data.created_by !== viewer.id && !(data.video_id && (await visibleVideo(data.video_id)))) return null;
  return { id: data.id, title: data.title, clientId: data.client_id, videoId: data.video_id, plan: data.plan as unknown as Plan, status: data.status === "done" ? "done" : "filming", createdAt: data.created_at, createdBy: data.created_by };
}

// The shot list of a video's script (its shoot plan, else its shot list, else its beats), or
// null when the script has nothing to film from yet.
export async function scriptPlanFor(videoId: string, db: Db): Promise<Plan | null> {
  const [{ data: video }, { data: script }] = await Promise.all([
    db.from("videos").select("title, aspect").eq("id", videoId).maybeSingle(),
    db.from("scripts").select("beats, shot_list, shoot_plan").eq("video_id", videoId).maybeSingle(),
  ]);
  if (!video || !script) return null;
  return planOf(video.title, script, video.aspect);
}

export function planOf(title: string, script: { beats: Json | null; shot_list: Json; shoot_plan: Json | null }, aspect?: string | null): Plan | null {
  const shootPlan = asShootPlan(script.shoot_plan);
  return planFromScript({
    title,
    aspect,
    concept: shootPlan?.concept,
    scenes: shootPlan?.scenes,
    broll: shootPlan?.broll,
    shots: parseShotList(script.shot_list).map((s) => s.text),
    beats: asBeats(script.beats),
  });
}

// Everything the person filming needs to know about the client and the video, beside the
// shots: the brief, when and where, the script and its shoot plan, and the brand's rules.
export type FilmBrief = {
  client: string | null;
  video: { id: string; title: string; brief: string | null; format: string; aspect: string } | null;
  shoots: { at: string; location: string | null; needs: string | null }[];
  script: { body: string; beats: Json | null; status: ScriptStatus } | null;
  shootPlan: ShootPlan | null;
  kit: { colors: string[]; fonts: string[]; styleRules: string | null } | null;
  brand: { tone?: string; languages?: string; avoid?: string };
};

export async function filmBrief(session: Session, db: Db): Promise<FilmBrief | null> {
  if (!session.clientId && !session.videoId) return null;
  const clientId = session.clientId;
  const videoId = session.videoId;
  const none = Promise.resolve({ data: null });
  const [{ data: client }, { data: video }, { data: script }, { data: shoots }, { data: kit }, { data: answers }] = await Promise.all([
    clientId ? db.from("clients").select("name").eq("id", clientId).maybeSingle() : none,
    videoId ? db.from("videos").select("id, title, brief, format, aspect").eq("id", videoId).maybeSingle() : none,
    videoId ? db.from("scripts").select("body, beats, status, shoot_plan").eq("video_id", videoId).maybeSingle() : none,
    videoId ? db.from("shoots").select("starts_at, location, needs").eq("video_id", videoId).order("starts_at") : Promise.resolve({ data: [] }),
    clientId ? db.from("brand_kits").select("colors, fonts, style_rules").eq("client_id", clientId).maybeSingle() : none,
    clientId ? db.from("brand_questionnaires").select("answers").eq("client_id", clientId).maybeSingle() : none,
  ]);
  const a = readAnswers(answers?.answers);
  return {
    client: client?.name ?? null,
    video: video ?? null,
    shoots: (shoots ?? []).map((s) => ({ at: s.starts_at, location: s.location, needs: s.needs })),
    script: script?.body.trim() ? { body: script.body, beats: script.beats, status: script.status } : null,
    shootPlan: asShootPlan(script?.shoot_plan),
    kit: kit ? { colors: kit.colors ?? [], fonts: kit.fonts ?? [], styleRules: kit.style_rules } : null,
    brand: { tone: a.tone, languages: a.languages, avoid: a.avoid },
  };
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
