import "server-only";
import { displayName } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { nextStep, type PipelineFacts } from "@/lib/pipeline";
import type { VersionStatus } from "@/lib/workflow";
import type { BoardCardData } from "@/components/pipeline-board";

// Every client video the person can see, with what it is waiting on: the Pipeline board and
// each client's line on the studio's desktop. Read the same way as on the video's own page.

export const pipelineToday = () => new Date().toISOString().slice(0, 10);
export const daysFrom = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);

const DAY_MS = 86_400_000;

// `crew`: the studio works with a videographer (brand.crew). `deliveredDays`: leaves out the
// videos delivered longer ago than that.
export async function pipelineCards(crew: boolean, deliveredDays?: number): Promise<BoardCardData[]> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  let list = supabase
    .from("videos")
    .select("id, title, status, format, due_on, updated_at, brief, footage_complete_at, editor_id, client:clients(id, name), editor:profiles!videos_editor_id_fkey(full_name, email)")
    // Videos made in Make a video skip these phases; they live in that app.
    .eq("internal", false)
    .order("updated_at", { ascending: false });
  if (deliveredDays !== undefined) list = list.or(`status.neq.delivered,updated_at.gte.${new Date(Date.now() - deliveredDays * DAY_MS).toISOString()}`);
  const { data: videos } = await list;
  if (!videos?.length) return [];
  const [{ data: scripts }, { data: footage }, { data: jobs }, { data: versions }, { data: shoots }, { data: references }] = await Promise.all([
    supabase.from("scripts").select("video_id, status, body, edit_prompt"),
    supabase.from("footage").select("video_id"),
    supabase.from("edit_jobs").select("video_id, status, progress, created_at").order("created_at", { ascending: false }).limit(1000),
    supabase.from("versions").select("video_id, number, status").order("number", { ascending: false }),
    supabase.from("shoots").select("video_id, starts_at").gte("starts_at", now).order("starts_at"),
    supabase.from("reference_videos").select("video_id, client_id"),
  ]);

  const by = <T extends { video_id: string | null }>(rows: T[] | null) => {
    const map = new Map<string, T[]>();
    for (const r of rows ?? []) if (r.video_id) map.set(r.video_id, [...(map.get(r.video_id) ?? []), r]);
    return map;
  };
  const scriptOf = new Map((scripts ?? []).map((s) => [s.video_id, s]));
  const footageOf = by(footage);
  const jobsOf = by(jobs);
  const versionsOf = by(versions);
  const shootsOf = by(shoots);
  const refsOf = by(references);
  const clientRefs = new Map<string, number>();
  for (const r of references ?? []) if (!r.video_id) clientRefs.set(r.client_id, (clientRefs.get(r.client_id) ?? 0) + 1);
  const day = pipelineToday();

  return videos.map((v) => {
    const s = scriptOf.get(v.id);
    const job = jobsOf.get(v.id)?.[0];
    const version = versionsOf.get(v.id)?.[0] as { number: number; status: VersionStatus } | undefined;
    const facts: PipelineFacts = {
      crew,
      status: v.status,
      hasBrief: !!v.brief?.trim(),
      script: s ? { status: s.status, hasBody: !!s.body.trim(), hasPrompt: !!s.edit_prompt?.trim() } : null,
      nextShoot: shootsOf.get(v.id)?.[0]?.starts_at ?? null,
      footage: footageOf.get(v.id)?.length ?? 0,
      footageComplete: !!v.footage_complete_at,
      job: job && (job.status === "queued" || job.status === "running" || job.status === "failed") ? { status: job.status, progress: job.progress } : null,
      version: version ? { number: version.number, status: version.status } : null,
    };
    const open = v.status !== "delivered";
    return {
      id: v.id,
      title: v.title,
      status: v.status,
      format: v.format,
      due: v.due_on,
      updated: v.updated_at,
      client: v.client,
      editor: v.editor ? displayName(v.editor) : null,
      editorId: v.editor_id,
      next: nextStep(facts),
      overdue: open && !!v.due_on && v.due_on < day,
      soon: open && !!v.due_on && v.due_on >= day && v.due_on <= daysFrom(day, 3),
      references: (refsOf.get(v.id)?.length ?? 0) + (v.client ? (clientRefs.get(v.client.id) ?? 0) : 0),
      version: version?.number ?? null,
    };
  });
}

// The most pressing first: overdue, then by due date, then the last one touched.
export const byUrgency = (a: BoardCardData, b: BoardCardData) => Number(b.overdue) - Number(a.overdue) || (a.due ?? "9999").localeCompare(b.due ?? "9999") || b.updated.localeCompare(a.updated);
