// Mass clipping: a project from its footage to its clips (clip_projects, clip_sources, clips).
//   fetch    the footage comes to this machine            (network: beside the edits)
//   listen   what is said is written down                 (this machine: after the edits, and it
//                                                           steps aside when one comes in)
//   choose   the moments are found and cut on paper       (network: beside the edits)
//   make     each clip is framed, captioned and rendered  (this machine: one clip at a time,
//                                                           after the edits)
// A light copy of each clip goes to the app; the full file stays here until someone keeps it.

import { copyFile, mkdir, readFile, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import type { Json, Tables } from "../config.ts";
import { config, db } from "../config.ts";
import { fairOrder, lastStartedIn } from "../agency.ts";
import { friendlyError } from "../errors.ts";
import { download, fitUnder, probe } from "../media.ts";
import { loadSkills } from "../skills.ts";
import { tell } from "../tell.ts";
import { parseTypography } from "../typefaces.ts";
import { buildClip, lightCopy, renderClip } from "./build.ts";
import { dressOf } from "./dress.ts";
import { listenTo, packTalk, unpackTalk, type Talk } from "./listen.ts";
import { makeCuts, rangesOf, spellingOf, voicesOf, wordsOf, type Clip, type Left, type Take } from "./moments.ts";
import { clipSettings, StoredCut } from "./settings.ts";
import { fetchSource, LONGEST } from "./source.ts";
import { PACES } from "./timing.ts";

const log = (id: string | null, msg: string) => console.log(`${new Date().toISOString()} ${id ? `[${id.slice(0, 8)}] ` : ""}${msg}`);

type ProjectRow = Tables["clip_projects"]["Row"];
type SourceRow = Tables["clip_sources"]["Row"];
type ClipRow = Tables["clips"]["Row"];
export type Step = "fetch" | "listen" | "choose";

const TRIES = 3;
const now = () => new Date().toISOString();

// ---------------------------------------------------------------- queues

// A project waiting at one of the first steps.
export async function claimProject(step: Step): Promise<ProjectRow | null> {
  const { data: waiting } = await db.from("clip_projects").select("id, attempts, agency_id, created_at").eq("step", step).eq("status", "waiting").order("created_at").limit(100);
  const [next] = fairOrder(waiting ?? [], new Map(), await lastStartedIn("clips"));
  if (!next) return null;
  const { data } = await db
    .from("clip_projects")
    .update({ status: "working", started_at: now(), attempts: next.attempts + 1, error: null, progress: 0, detail: null })
    .eq("id", next.id)
    .eq("step", step)
    .eq("status", "waiting")
    .select("*")
    .maybeSingle();
  return data;
}

// A clip to make: one that someone changed is made before the ones still to come.
export async function claimClip(): Promise<ClipRow | null> {
  const { data: waiting } = await db.from("clips").select("id, attempts, agency_id, created_at, made, number, version").eq("status", "queued").order("made", { ascending: false }).order("created_at").order("number").order("version").limit(300);
  if (!waiting?.length) return null;
  const again = waiting.filter((c) => c.made > 0);
  // Several clips are written at the same moment: their number keeps the best first.
  const pool = (again.length ? again : waiting).map((c, i) => ({ ...c, created_at: `${c.created_at}/${String(i).padStart(4, "0")}` }));
  const [next] = fairOrder(pool, new Map(), await lastStartedIn("clips"));
  const { data } = await db.from("clips").update({ status: "making", started_at: now(), attempts: next.attempts + 1, error: null }).eq("id", next.id).eq("status", "queued").select("*").maybeSingle();
  return data;
}

// The engine stopped in the middle of something: it is tried again, three times at most.
// Progress touches the project's row, so one that hasn't moved for twenty minutes is stranded.
export async function recoverStaleClips() {
  const [quiet, long] = [20, 45].map((m) => new Date(Date.now() - m * 60_000).toISOString());
  const { data: projects } = await db.from("clip_projects").select("id, attempts").eq("status", "working").in("step", ["fetch", "listen", "choose"]).lt("updated_at", quiet);
  for (const p of projects ?? []) {
    await db.from("clip_projects").update(p.attempts >= TRIES ? { status: "failed", error: "The engine stopped while working on this footage." } : { status: "waiting" }).eq("id", p.id).eq("status", "working").lt("updated_at", quiet);
  }
  const { data: clips } = await db.from("clips").select("id, attempts, project_id").eq("status", "making").lt("started_at", long);
  for (const c of clips ?? []) {
    await db.from("clips").update(c.attempts >= TRIES ? { status: "failed", error: "The engine stopped while making this clip." } : { status: "queued" }).eq("id", c.id).eq("status", "making");
    await settle(c.project_id);
  }
}

// ---------------------------------------------------------------- the first steps

// Thrown to step aside: the project goes back to waiting where it was.
class Aside extends Error {}

const sourcesOf = async (projectId: string): Promise<SourceRow[]> => {
  const { data, error } = await db.from("clip_sources").select("*").eq("project_id", projectId).order("position");
  if (error) throw new Error(`Couldn't read the footage: ${error.message}`);
  if (!data.length) throw new Error("There's no footage in this project.");
  return data;
};

// How far a step is. Saved at most every few seconds, and only while the project is still ours:
// someone may have deleted it meanwhile.
function teller(project: ProjectRow) {
  let last = { at: 0, progress: -1, detail: "" };
  return async (fraction: number, detail = last.detail) => {
    const progress = Math.max(0, Math.min(99, Math.round(fraction * 100)));
    if (detail === last.detail && (progress === last.progress || Date.now() - last.at < 4000)) return;
    last = { at: Date.now(), progress, detail };
    const { data, error } = await db.from("clip_projects").update({ progress, detail: detail || null }).eq("id", project.id).eq("status", "working").select("id");
    if (!error && !data.length) throw new Aside("gone");
  };
}

async function fetchStep(project: ProjectRow) {
  const say = teller(project);
  const sources = await sourcesOf(project.id);
  for (const [i, s] of sources.entries()) {
    const part = (f: number) => (i + f) / sources.length;
    await say(part(0), s.name);
    const { file, name } = await fetchSource(s, (f) => void say(part(f)).catch(() => {}));
    const p = await probe(file);
    if (!p.hasVideo) throw new Error(`${name} has no picture.`);
    if (!p.hasAudio) throw new Error(`${name} has no sound: clips are cut on what people say.`);
    if (p.duration > LONGEST) throw new Error(`${name} is over 5 hours long. Cut it in parts first.`);
    await db.from("clip_sources").update({ status: "ready", error: null, name: s.name || name, seconds: Math.round(p.duration * 10) / 10, width: p.width, height: p.height }).eq("id", s.id);
  }
}

const talkDir = (sourceId: string) => path.join(config.clipsDir, `talk-${sourceId}`);

async function listenStep(project: ProjectRow, busy: () => Promise<boolean>) {
  const say = teller(project);
  const settings = clipSettings(project.settings);
  const sources = await sourcesOf(project.id);
  const total = sources.reduce((n, s) => n + Number(s.seconds ?? 0), 0) || 1;
  let before = 0;
  for (const s of sources) {
    const own = Number(s.seconds ?? 0);
    if (!unpackTalk(s.talk)) {
      const { file } = await fetchSource(s);
      const dir = path.join(config.workDir, `clips-${project.id}`);
      try {
        const talk = await listenTo(file, dir, talkDir(s.id), {
          hint: project.title,
          language: settings.language === "auto" ? undefined : settings.language,
          onProgress: async (f) => {
            await say((before + f * own) / total, s.name);
            // An edit came in: it goes first. What was heard is kept.
            if (f < 0.97 && (await busy())) throw new Aside("an edit came in");
          },
        });
        if (talk.words.length < 40) throw new Error(`Nobody speaks in ${s.name || "this footage"}: clips are cut on what people say.`);
        const { error } = await db.from("clip_sources").update({ talk: packTalk(talk) as unknown as Json, language: talk.language, seconds: Math.round(talk.duration * 10) / 10 }).eq("id", s.id);
        if (error) throw new Error(`Couldn't save what was said: ${error.message}`);
        await rm(talkDir(s.id), { recursive: true, force: true });
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    }
    before += own;
  }
}

// What the footage is, for the people who choose.
async function aboutOf(project: ProjectRow) {
  if (!project.client_id) return `"${project.title}", footage of the studio's own.`;
  const [{ data: client }, { data: niche }] = await Promise.all([
    db.from("clients").select("name").eq("id", project.client_id).maybeSingle(),
    db.from("brand_questionnaires").select("answers").eq("client_id", project.client_id).maybeSingle(),
  ]);
  const answers = (niche?.answers ?? {}) as Record<string, unknown>;
  const said = (["business", "audience"] as const).flatMap((k) => (typeof answers[k] === "string" && answers[k] ? [`${k === "business" ? "Their business" : "Who they speak to"}: ${answers[k].slice(0, 240)}`] : []));
  return `"${project.title}", for ${client?.name ?? "a client"}. ${said.join(" ")}`.trim();
}

async function chooseStep(project: ProjectRow) {
  const say = teller(project);
  const settings = clipSettings(project.settings);
  const sources = await sourcesOf(project.id);
  const talks = sources.map((s) => ({ source: s, talk: unpackTalk(s.talk) })).filter((x): x is { source: SourceRow; talk: Talk } => !!x.talk);
  if (!talks.length) throw new Error("What was said in this footage is missing.");
  const about = await aboutOf(project);
  const total = talks.reduce((n, t) => n + t.talk.duration, 0);
  const request = `${project.title} ${settings.notes}`;
  const skills = { scout: await loadSkills("clip", undefined, undefined, undefined, request, "clip_scout"), cutter: await loadSkills("clip", undefined, undefined, undefined, request, "clip_cutter") };

  // Several recordings: each gives its share of the clips, by its length.
  const batches: { source: SourceRow; talk: Talk; clips: Clip[] }[] = [];
  let found = 0;
  const left: Left[] = [];
  const AT = { scout: 0, choose: 0.45, cut: 0.6, read: 0.85 };
  for (const [i, { source, talk }] of talks.entries()) {
    const wanted = settings.count === null ? null : Math.max(1, Math.round((settings.count * talk.duration) / total));
    const result = await makeCuts(talk, { count: wanted, length: settings.length, about, notes: settings.notes, titles: settings.titles, versions: settings.versions }, PACES[settings.pace], skills, (s) =>
      say((i + AT[s.step] + (s.step === "scout" ? (0.45 * s.done) / Math.max(1, s.all) : 0)) / talks.length, s.step),
    );
    batches.push({ source, talk, clips: result.clips });
    found += result.found;
    left.push(...result.dropped);
    log(project.id, `clips: ${source.name}: ${result.found} moments found, ${result.clips.length} kept, ${result.dropped.length} left out`);
  }

  // The best of each recording first, turn by turn.
  const rows: Tables["clips"]["Insert"][] = [];
  const most = Math.max(...batches.map((b) => b.clips.length), 0);
  let number = 0;
  for (let k = 0; k < most; k++) {
    for (const { source, talk, clips } of batches) {
      const c = clips[k];
      if (!c) continue;
      number++;
      const row = (take: Take, version: number): Tables["clips"]["Insert"] | null => {
        const opening = take.opens_with ? rangesOf(talk, take.opens_with).length : 0;
        const ranges = wordsOf(talk, take);
        if (ranges.length <= opening) return null;
        return {
          project_id: project.id,
          source_id: source.id,
          number,
          version,
          why: (c.cut.why || c.moment.why).slice(0, 400),
          title: take.title?.slice(0, 120) ?? null,
          title_accent: take.title_accent,
          post: c.cut.post.slice(0, 2000),
          hashtags: c.cut.hashtags,
          fixes: spellingOf(talk, ranges, c.cut.spelling),
          cut: { ranges, opening, highlight: c.cut.highlight.slice(0, 12), tone: c.cut.tone, picture: c.cut.picture, voices: voicesOf(talk, c.cut.voices), check: c.cut.check, ...(c.doubt && version === 1 ? { doubt: c.doubt } : {}) } satisfies StoredCut as unknown as Json,
        };
      };
      const versions = [
        row(c.cut, 1),
        ...c.cut.others.map((o, v) => {
          const from = o.starts_at ? { ...c.cut.parts[0], from: o.starts_at, first_words: "" } : c.cut.parts[0];
          // A start that isn't inside the clip leaves it where it was.
          const parts = rangesOf(talk, from).length ? [from, ...c.cut.parts.slice(1)] : c.cut.parts;
          return row({ opens_with: o.opens_with, parts, title: settings.titles ? o.title : null, title_accent: o.title_accent }, v + 2);
        }),
      ];
      rows.push(...versions.filter((r) => r !== null));
    }
  }
  // A second try starts from nothing.
  await db.from("clips").delete().eq("project_id", project.id).eq("made", 0).eq("decision", "new");
  if (rows.length) {
    const { error } = await db.from("clips").insert(rows);
    if (error) throw new Error(`Couldn't save the clips: ${error.message}`);
  }
  await db.from("clip_projects").update({ found, left_out: left.slice(0, 60) as unknown as Json }).eq("id", project.id);
  return rows.length;
}

export async function runProject(project: ProjectRow, busy: () => Promise<boolean> = async () => false) {
  const step = project.step as Step;
  try {
    let next: Partial<ProjectRow> = {};
    if (step === "fetch") {
      await fetchStep(project);
      next = { step: "listen", status: "waiting" };
    } else if (step === "listen") {
      await listenStep(project, busy);
      next = { step: "choose", status: "waiting" };
    } else {
      const made = await chooseStep(project);
      next = made ? { step: "make", status: "working" } : { step: "done", status: "done", finished_at: now() };
    }
    await db.from("clip_projects").update({ ...next, progress: 0, detail: null, error: null, attempts: 0 }).eq("id", project.id).eq("status", "working");
    log(project.id, `clips: ${step} done`);
    if (next.step === "done") await sayDone(project.id);
  } catch (e) {
    if (e instanceof Aside) {
      log(project.id, `clips: ${step} set aside (${e.message})`);
      await db.from("clip_projects").update({ status: "waiting", attempts: Math.max(0, project.attempts - 1) }).eq("id", project.id).eq("status", "working");
      return;
    }
    const message = e instanceof Error ? e.message : String(e);
    log(project.id, `clips: ${step} failed (attempt ${project.attempts}): ${message}`);
    const again = project.attempts < TRIES && PASSING.test(message);
    await db.from("clip_projects").update(again ? { status: "waiting" } : { status: "failed", error: friendlyError(message).slice(0, 300) }).eq("id", project.id).eq("status", "working");
    if (!again && project.created_by) {
      await tell([project.created_by], { client_id: project.client_id, video_id: null, kind: "clips_failed" }, { en: `Clips stopped: ${project.title}`, fr: `Clips arrêtés : ${project.title}` }, { en: "Press to see why, and try again.", fr: "Appuyez pour voir pourquoi, et réessayer." }).catch(() => {});
    }
  }
}

// A bad connection or a busy service gets another go; the rest would fail the same way.
const PASSING = /network|timeout|timed out|fetch failed|ECONN|socket|busy|couldn't reach|overloaded|50\d\b|incomplete/i;

// ---------------------------------------------------------------- one clip

const fullFile = (clipId: string) => path.join(config.clipsDir, `${clipId}.mp4`);
const place = (clip: Pick<ClipRow, "project_id" | "id">, made: number, what: string) => `${clip.project_id}/${clip.id}-${made}${what}`;

async function upload(at: string, file: string, contentType: string) {
  const { error } = await db.storage.from("clips").upload(at, await readFile(file), { contentType, upsert: true });
  if (error) throw new Error(`Upload failed: ${error.message}`);
}

export async function runClip(clip: ClipRow) {
  const dir = path.join(config.workDir, `clip-${clip.id}`);
  const began = Date.now();
  try {
    const [{ data: project }, { data: source }] = await Promise.all([
      db.from("clip_projects").select("*").eq("id", clip.project_id).maybeSingle(),
      db.from("clip_sources").select("*").eq("id", clip.source_id).maybeSingle(),
    ]);
    const talk = unpackTalk(source?.talk);
    if (!project || !source || !talk) throw new Error("The footage of this clip is gone.");
    await mkdir(dir, { recursive: true });
    const settings = clipSettings(project.settings);
    const cut = StoredCut.parse(clip.cut);
    const { file } = await fetchSource(source);
    const p = await probe(file);
    const brand = await brandOf(project.client_id, dir);
    const dress = dressOf(cut.look ?? settings.look, brand, { label: settings.label, language: talk.language });
    const built = await buildClip({
      talk,
      source: { file, width: p.width, height: p.height, fps: p.fps, duration: p.duration },
      order: {
        ranges: cut.ranges,
        title: clip.title,
        accent: clip.title_accent,
        highlight: cut.highlight,
        tone: cut.tone,
        pace: cut.pace ?? settings.pace,
        framing: cut.framing ?? (cut.picture === "screen" ? "window" : settings.framing),
        dress,
        colour: cut.colour !== "filmed",
        fixes: (clip.fixes ?? {}) as Record<string, string>,
        voices: cut.voices,
      },
      brand: dress.brand,
      dir,
    });
    const full = await renderClip(built, dress.brand, dir);
    const light = await lightCopy(full.file, dir, built.seconds);
    const made = clip.made + 1;
    await upload(place(clip, made, ".mp4"), light.preview, "video/mp4");
    await upload(place(clip, made, ".jpg"), light.poster, "image/jpeg");
    await mkdir(config.clipsDir, { recursive: true });
    await copyFile(full.file, fullFile(clip.id));
    const { data: saved } = await db
      .from("clips")
      .update({
        status: "ready",
        attempts: 0,
        made,
        preview_path: place(clip, made, ".mp4"),
        poster_path: place(clip, made, ".jpg"),
        // The file someone kept is the old one now: the new one goes in its place.
        file_path: null,
        seconds: Math.round(built.seconds * 10) / 10,
        size_bytes: full.bytes,
        notes: [...built.notes, ...(cut.doubt ? [cut.doubt] : [])],
      })
      .eq("id", clip.id)
      .eq("status", "making")
      .select("id");
    const old = [clip.preview_path, clip.poster_path, clip.file_path].filter((x): x is string => !!x);
    // Changed or deleted while it was being made: this copy is for nobody.
    if (!saved?.length) await db.storage.from("clips").remove([place(clip, made, ".mp4"), place(clip, made, ".jpg")]);
    else if (old.length) await db.storage.from("clips").remove(old);
    log(clip.id, `clip made: ${built.seconds.toFixed(1)} s in ${((Date.now() - began) / 1000).toFixed(0)} s`);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log(clip.id, `clip failed (attempt ${clip.attempts}): ${message}`);
    const again = clip.attempts < TRIES && PASSING.test(message);
    await db.from("clips").update(again ? { status: "queued" } : { status: "failed", error: friendlyError(message).slice(0, 300) }).eq("id", clip.id).eq("status", "making");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  await settle(clip.project_id);
}

async function brandOf(clientId: string | null, dir: string) {
  if (!clientId) return { colors: [], fonts: [], logoFile: null, typography: null };
  const { data: kit } = await db.from("brand_kits").select("colors, fonts, logo_path, typography").eq("client_id", clientId).maybeSingle();
  let logoFile: string | null = null;
  if (kit?.logo_path) {
    logoFile = path.join(dir, `logo${path.extname(kit.logo_path)}`);
    await download("brand", kit.logo_path, logoFile).catch(() => (logoFile = null));
  }
  return { colors: kit?.colors ?? [], fonts: kit?.fonts ?? [], logoFile, typography: parseTypography(kit?.typography, () => {}) };
}

// The last clip is made: the project is done, and the person who asked is told.
async function settle(projectId: string) {
  const { count: left, error } = await db.from("clips").select("id", { count: "exact", head: true }).eq("project_id", projectId).in("status", ["queued", "making"]);
  if (error || left) return;
  const { data } = await db.from("clip_projects").update({ step: "done", status: "done", progress: 100, finished_at: now() }).eq("id", projectId).eq("step", "make").select("id");
  if (data?.length) await sayDone(projectId);
}

async function sayDone(projectId: string) {
  const { data: project } = await db.from("clip_projects").select("title, client_id, created_by").eq("id", projectId).maybeSingle();
  const { count: ready } = await db.from("clips").select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("status", "ready");
  if (!project?.created_by) return;
  const n = ready ?? 0;
  await tell(
    [project.created_by],
    { client_id: project.client_id, video_id: null, kind: "clips_ready" },
    n ? { en: `${n} ${n === 1 ? "clip is" : "clips are"} ready`, fr: `${n} ${n === 1 ? "clip est prêt" : "clips sont prêts"}` } : { en: "No clip found", fr: "Aucun clip trouvé" },
    { en: project.title, fr: project.title },
  ).catch(() => {});
}

// ---------------------------------------------------------------- the full files

// Someone kept a clip or wants to download it: its full file goes up. If this machine has put it
// away since, the clip is made again.
export async function deliverClips(): Promise<boolean> {
  const { data: wanted } = await db.from("clips").select("*").eq("status", "ready").not("wanted_at", "is", null).is("file_path", null).order("wanted_at").limit(1);
  const clip = wanted?.[0];
  if (!clip) return false;
  const file = fullFile(clip.id);
  if (!(await stat(file).catch(() => null))) {
    await db.from("clips").update({ status: "queued", attempts: 0 }).eq("id", clip.id).eq("status", "ready");
    return true;
  }
  let out = file;
  const small = `${file}.small.mp4`;
  try {
    if ((await stat(file)).size > config.uploadBytes) out = await fitUnder(file, small, config.uploadBytes);
    const at = place(clip, clip.made, "-full.mp4");
    await upload(at, out, "video/mp4");
    const { data } = await db.from("clips").update({ file_path: at, size_bytes: (await stat(out)).size }).eq("id", clip.id).eq("made", clip.made).eq("status", "ready").select("id");
    if (!data?.length) await db.storage.from("clips").remove([at]);
    log(clip.id, "clip sent at full quality");
  } finally {
    await rm(small, { force: true });
  }
  return true;
}

const DAY = 24 * 3600_000;

// Room, on this machine and in the app's storage: full files unused for two weeks go (a clip can
// always be made again), then the copies of clips skipped for a day, and the full files of clips
// kept over a month ago.
export async function tidyClips() {
  for (const name of await readdir(config.clipsDir).catch(() => [] as string[])) {
    const file = path.join(config.clipsDir, name);
    const s = await stat(file).catch(() => null);
    if (s && Date.now() - s.mtimeMs > 14 * DAY) await rm(file, { recursive: true, force: true });
  }
  const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
  const { data: skipped } = await db.from("clips").select("id, preview_path, file_path").eq("decision", "skipped").lt("decided_at", ago(1)).or("preview_path.not.is.null,file_path.not.is.null").limit(200);
  const { data: old } = await db.from("clips").select("id, file_path").eq("decision", "kept").not("file_path", "is", null).lt("wanted_at", ago(30)).limit(200);
  const files = [...(skipped ?? []).flatMap((c) => [c.preview_path, c.file_path]), ...(old ?? []).map((c) => c.file_path)].filter((x): x is string => !!x);
  if (files.length) {
    const { error } = await db.storage.from("clips").remove(files);
    if (error) return;
  }
  // Its picture stays, so it can be seen and taken back.
  if (skipped?.length) await db.from("clips").update({ preview_path: null, file_path: null, wanted_at: null }).in("id", skipped.map((c) => c.id));
  if (old?.length) await db.from("clips").update({ file_path: null, wanted_at: null }).in("id", old.map((c) => c.id));
}

export const editWaiting = async () => {
  const { count: n } = await db.from("edit_jobs").select("id", { count: "exact", head: true }).eq("status", "queued");
  return !!n;
};
