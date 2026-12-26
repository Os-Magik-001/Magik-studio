import "server-only";
import { requireRole, type Viewer } from "@/lib/auth";
import { requireApp } from "@/lib/brand-server";
import { clientFaces } from "@/lib/client-pictures";
import type { Database } from "@/lib/database.types";
import { downloadUrls, signedUrls } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";
import { readCut, readSettings, type ClipCut, type ClipSettings } from "./settings";
import { readTalk, secondsOf, stretchesOf, type Stretch, type TalkWord } from "./talk";

// What the Mass clipping app shows. Everything is read as the signed-in person: a manager sees
// every project, an editor the ones of their clients and the studio's own.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (v: string | undefined | null): v is string => !!v && UUID.test(v);

export async function clipsViewer(): Promise<Viewer> {
  await requireApp("clips");
  return requireRole("admin", "editor");
}

type ProjectRow = Database["public"]["Tables"]["clip_projects"]["Row"];
export type Step = "fetch" | "listen" | "choose" | "make" | "done";
export type Project = {
  id: string;
  title: string;
  client: string | null;
  clientId: string | null;
  face: string | null;
  step: Step;
  state: "waiting" | "working" | "done" | "failed";
  // 0 to 100, over the whole project.
  progress: number;
  detail: string | null;
  error: string | null;
  settings: ClipSettings;
  createdAt: string;
  clips: number;
  ready: number;
  // Ready clips nobody has judged yet, and the ones kept.
  toSee: number;
  kept: number;
  posters: string[];
};

// How much of the wait each step is, so the bar moves steadily.
const SHARE: Record<Step, [from: number, size: number]> = { fetch: [0, 25], listen: [25, 20], choose: [45, 10], make: [55, 45], done: [100, 0] };
type Counted = { status: string; decision: string; poster_path: string | null; number: number; version: number };

function progressOf(p: Pick<ProjectRow, "step" | "progress">, clips: Counted[]) {
  const [from, size] = SHARE[p.step as Step];
  const made = clips.length ? clips.filter((c) => c.status === "ready" || c.status === "failed").length / clips.length : 0;
  return Math.round(from + size * (p.step === "make" ? made : p.progress / 100));
}

const FIELDS = "id, title, client_id, step, status, progress, detail, error, settings, created_at, found, left_out, finished_at, clients(name), clips(status, decision, poster_path, number, version)" as const;
type Loaded = Pick<ProjectRow, "id" | "title" | "client_id" | "step" | "status" | "progress" | "detail" | "error" | "settings" | "created_at"> & { clients: { name: string } | null; clips: Counted[] };

const inOrder = <C extends { number: number; version: number }>(clips: C[]) => [...clips].sort((a, b) => a.number - b.number || a.version - b.version);

function projectOf(p: Loaded, faces: Map<string, string>, urls: Map<string, string>): Project {
  const ready = p.clips.filter((c) => c.status === "ready");
  return {
    id: p.id,
    title: p.title,
    client: p.clients?.name ?? null,
    clientId: p.client_id,
    face: p.client_id ? (faces.get(p.client_id) ?? null) : null,
    step: p.step as Step,
    state: p.status as Project["state"],
    progress: progressOf(p, p.clips),
    detail: p.detail,
    error: p.error,
    settings: readSettings(p.settings),
    createdAt: p.created_at,
    clips: p.clips.length,
    ready: ready.length,
    toSee: ready.filter((c) => c.decision === "new").length,
    kept: ready.filter((c) => c.decision === "kept").length,
    posters: postersOf(p.clips).flatMap((path) => urls.get(path) ?? []),
  };
}

// The pictures that stand for a project: its first clips, the kept ones before.
const postersOf = (clips: Counted[]) =>
  inOrder(clips.filter((c) => c.poster_path && c.decision !== "skipped"))
    .sort((a, b) => Number(b.decision === "kept") - Number(a.decision === "kept"))
    .slice(0, 3)
    .map((c) => c.poster_path!);

export async function loadProjects(): Promise<Project[]> {
  const { data } = await (await createClient()).from("clip_projects").select(FIELDS).order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as Loaded[];
  const [faces, urls] = await Promise.all([clientFaces(), signedUrls("clips", [...new Set(rows.flatMap((p) => postersOf(p.clips)))])]);
  return rows.map((p) => projectOf(p, faces, urls));
}

// ---------------------------------------------------------------- one project

export type ClipCard = {
  id: string;
  number: number;
  version: number;
  state: "queued" | "making" | "ready" | "failed";
  decision: "new" | "kept" | "skipped";
  title: string | null;
  why: string;
  seconds: number | null;
  poster: string | null;
  // The full file is there, to download or to send on.
  file: boolean;
  videoId: string | null;
  // What is in production is this very clip, not the one before a change.
  sent: boolean;
  error: string | null;
};
export type Source = { id: string; name: string; seconds: number | null; kind: string };
export type ProjectPage = Project & { cards: ClipCard[]; sources: Source[]; found: number | null; leftOut: { about: string; why: string }[] };

const CARD = "id, number, version, status, decision, title, why, seconds, poster_path, file_path, made, video_id, sent_made, error" as const;

export async function loadProject(id: string): Promise<ProjectPage | null> {
  if (!isId(id)) return null;
  const supabase = await createClient();
  const [{ data }, { data: cards }, { data: sources }] = await Promise.all([
    supabase.from("clip_projects").select(FIELDS).eq("id", id).maybeSingle(),
    supabase.from("clips").select(CARD).eq("project_id", id).order("number").order("version").limit(300),
    supabase.from("clip_sources").select("id, name, seconds, kind").eq("project_id", id).order("position"),
  ]);
  if (!data) return null;
  const [faces, urls] = await Promise.all([clientFaces(), signedUrls("clips", (cards ?? []).flatMap((c) => c.poster_path ?? []))]);
  const left = Array.isArray(data.left_out) ? (data.left_out as { about?: unknown; why?: unknown }[]) : [];
  return {
    ...projectOf(data as Loaded, faces, urls),
    cards: (cards ?? []).map((c) => ({
      id: c.id,
      number: c.number,
      version: c.version,
      state: c.status as ClipCard["state"],
      decision: c.decision as ClipCard["decision"],
      title: c.title,
      why: c.why,
      seconds: c.seconds === null ? null : Number(c.seconds),
      poster: c.poster_path ? (urls.get(c.poster_path) ?? null) : null,
      file: !!c.file_path,
      videoId: c.video_id,
      sent: !!c.video_id && c.sent_made === c.made && c.status === "ready",
      error: c.error,
    })),
    sources: (sources ?? []).map((s) => ({ id: s.id, name: s.name, seconds: s.seconds === null ? null : Number(s.seconds), kind: s.kind })),
    found: data.found,
    leftOut: left.flatMap((x) => (typeof x.about === "string" ? [{ about: x.about, why: typeof x.why === "string" ? x.why : "" }] : [])),
  };
}

// ---------------------------------------------------------------- one clip

export type ClipPage = ClipCard & {
  projectId: string;
  projectTitle: string;
  clientId: string | null;
  settings: ClipSettings;
  accent: string | null;
  post: string;
  hashtags: string[];
  notes: string[];
  cut: ClipCut;
  fixes: Record<string, string>;
  preview: string | null;
  download: string | null;
  // Waiting for its full file.
  wanted: boolean;
  source: string;
  stretches: Stretch[];
  // The times of the words shown, by their place in the talk.
  words: Record<number, TalkWord>;
  before: string | null;
  after: string | null;
  // The next one nobody has judged.
  next: string | null;
  place: { at: number; of: number };
};

export async function loadClip(projectId: string, clipId: string): Promise<ClipPage | null> {
  if (!isId(projectId) || !isId(clipId)) return null;
  const supabase = await createClient();
  const [{ data: c }, { data: all }] = await Promise.all([
    supabase.from("clips").select("*, clip_projects(title, client_id, settings), clip_sources(name, talk)").eq("id", clipId).eq("project_id", projectId).maybeSingle(),
    supabase.from("clips").select("id, status, decision, number, version").eq("project_id", projectId).order("number").order("version").limit(300),
  ]);
  if (!c?.clip_projects) return null;
  const list = all ?? [];
  const at = list.findIndex((x) => x.id === c.id);
  const later = [...list.slice(at + 1), ...list.slice(0, at)];
  const cut = readCut(c.cut);
  const talk = readTalk(c.clip_sources?.talk);
  const stretches = talk ? stretchesOf(talk, cut.ranges) : [];
  const words: Record<number, TalkWord> = {};
  if (talk) for (const s of stretches.flatMap((x) => x.sentences)) for (let i = 0; i < s.words.length; i++) words[s.first + i] = talk.words[s.first + i];
  const title = c.title || c.clip_projects.title;
  const [urls, files] = await Promise.all([
    signedUrls("clips", [c.preview_path, c.poster_path].filter((p): p is string => !!p)),
    c.file_path ? downloadUrls("clips", [{ path: c.file_path, name: `${String(c.number).padStart(2, "0")} ${title}` }]) : new Map<string, string>(),
  ]);
  return {
    id: c.id,
    number: c.number,
    version: c.version,
    state: c.status as ClipCard["state"],
    decision: c.decision as ClipCard["decision"],
    title: c.title,
    why: c.why,
    seconds: c.seconds === null ? (talk ? secondsOf((i) => words[i], cut.ranges) : null) : Number(c.seconds),
    poster: c.poster_path ? (urls.get(c.poster_path) ?? null) : null,
    file: !!c.file_path,
    videoId: c.video_id,
    sent: !!c.video_id && c.sent_made === c.made && c.status === "ready",
    error: c.error,
    projectId,
    projectTitle: c.clip_projects.title,
    clientId: c.clip_projects.client_id,
    settings: readSettings(c.clip_projects.settings),
    accent: c.title_accent,
    post: c.post,
    hashtags: c.hashtags,
    notes: c.notes,
    cut,
    fixes: (c.fixes ?? {}) as Record<string, string>,
    preview: c.preview_path ? (urls.get(c.preview_path) ?? null) : null,
    download: c.file_path ? (files.get(c.file_path) ?? null) : null,
    wanted: !!c.wanted_at && !c.file_path,
    source: c.clip_sources?.name ?? "",
    stretches,
    words,
    before: list[at - 1]?.id ?? null,
    after: list[at + 1]?.id ?? null,
    next: later.find((x) => x.decision === "new" && x.status === "ready")?.id ?? null,
    place: { at: at + 1, of: list.length },
  };
}

// The kept clips' full files, named and in order.
export async function keptFiles(projectId: string): Promise<{ id: string; name: string; url: string }[]> {
  if (!isId(projectId)) return [];
  const { data } = await (await createClient()).from("clips").select("id, number, version, title, file_path").eq("project_id", projectId).eq("decision", "kept").not("file_path", "is", null).order("number").order("version");
  const items = (data ?? []).map((c) => ({ id: c.id, path: c.file_path!, name: `${String(c.number).padStart(2, "0")}${c.version > 1 ? `-${c.version}` : ""} ${c.title ?? ""}`.trim() }));
  const urls = await downloadUrls("clips", items);
  return items.flatMap((i) => (urls.get(i.path) ? [{ id: i.id, name: i.name, url: urls.get(i.path)! }] : []));
}

// ---------------------------------------------------------------- a new project

// Who the clips can be for.
export async function clipClients(): Promise<{ id: string; name: string; face: string | null }[]> {
  const [{ data }, faces] = await Promise.all([(await createClient()).from("clients").select("id, name").order("name").limit(500), clientFaces()]);
  return (data ?? []).map((c) => ({ ...c, face: faces.get(c.id) ?? null }));
}

export type ShotVideo = { id: string; title: string; client: string | null; clientId: string | null; files: number; at: string };

// Videos of the studio whose footage is already there: an interview filmed for one video holds
// many clips.
export async function filmedVideos(): Promise<ShotVideo[]> {
  const { data } = await (await createClient()).from("videos").select("id, title, client_id, updated_at, clients(name), footage(id)").order("updated_at", { ascending: false }).limit(150);
  return (data ?? []).filter((v) => v.footage.length).slice(0, 40).map((v) => ({ id: v.id, title: v.title, client: v.clients?.name ?? null, clientId: v.client_id, files: v.footage.length, at: v.updated_at }));
}
