// One edit job: gather inputs, have Claude plan the cut, render, hand to the editor.

import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { config, db } from "./config.ts";
import { buildDesignBrief, designPass, type DesignAsset, type DirectorBrief } from "./design.ts";
import { run } from "./exec.ts";
import { contactSheets, download, fitUnder, probe } from "./media.ts";
import { driveWorkingCopy, pruneCache } from "./drive.ts";
import { driveLibraries } from "./libraries.ts";
import { clientMemory, musicMemory } from "./memory.ts";
import { describeLibrary, loadCatalog, loadLibrary, pruneMusic, trackFile, type Track } from "./music.ts";
import { parseStoredPlan, planEdit, timelineOf, timelineWords, validatePlan, type BrandKit, type Clip, type EditPlan, type PlanInput } from "./plan.ts";
import { editReferences, settleReferences, type EditReference } from "./references.ts";
import { render, type Brand } from "./render.ts";
import { reviewRender } from "./review.ts";
import { loadSfxCatalog, type SfxEntry } from "./sfx.ts";
import { scoreSound, type SoundReport, type SoundRequest, type TrendAudio } from "./sound.ts";
import { loadSkills } from "./skills.ts";
import { count, currentAgency, fairOrder, forTeam, lastStartedIn } from "./agency.ts";
import { clipSounds, refineEdits } from "./edits.ts";
import { checkCut } from "./qc.ts";
import { pictureCuts } from "./splits.ts";
import { anchorMotion, tighten } from "./tighten.ts";
import { transcribe, transcriptionAvailable } from "./transcribe.ts";
import { applyRestyle, describeTypography, pageTypography, parseTypography, type Typography } from "./typefaces.ts";
import { friendlyError } from "./errors.ts";
import { seconds, tell, type Said } from "./tell.ts";
import { framesOfNotes, type NoteFrame } from "./notes.ts";
import { savePreview } from "./preview.ts";

export const log = (job: string | null, msg: string) =>
  console.log(`${new Date().toISOString()} ${job ? `[${job.slice(0, 8)}] ` : ""}${msg}`);

export type Job = { id: string; video_id: string; source: "launch" | "editor_fix" | "client_changes"; instructions: string | null; base_version_id: string | null; attempts: number; agency_id?: string; restyle?: boolean };

// ---------------------------------------------------------------- queue

export async function recoverStale() {
  // A job left "running" for an hour means its worker died. Retry it, up to 3 tries.
  const cutoff = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { data } = await db.from("edit_jobs").select("id, attempts").eq("status", "running").lt("started_at", cutoff);
  for (const j of data ?? []) {
    await db
      .from("edit_jobs")
      .update(
        j.attempts >= 3
          ? { status: "failed", error: "The engine stopped while working on this edit.", progress: null, finished_at: new Date().toISOString() }
          : { status: "queued", progress: null },
      )
      .eq("id", j.id)
      .eq("status", "running");
  }
}

export async function claim(): Promise<Job | null> {
  const { data: queued } = await db
    .from("edit_jobs")
    .select("id, video_id, agency_id, created_at")
    .eq("status", "queued")
    .order("created_at")
    .limit(300);
  if (!queued?.length) return null;
  // Agencies take turns, each within its own limit of edits at once (see fairOrder).
  const [{ data: running }, { data: agencies }, lastStarted] = await Promise.all([
    db.from("edit_jobs").select("video_id, agency_id").eq("status", "running"),
    db.from("agencies").select("id, max_running_edits").in("id", [...new Set(queued.map((q) => q.agency_id))]),
    lastStartedIn("edit_jobs"),
  ]);
  const busy = new Map<string, number>();
  for (const r of running ?? []) busy.set(r.agency_id, (busy.get(r.agency_id) ?? 0) + 1);
  const limits = new Map((agencies ?? []).map((a) => [a.id, a.max_running_edits]));
  for (const candidate of fairOrder(queued, busy, lastStarted, limits)) {
    if (running?.some((r) => r.video_id === candidate.video_id)) continue; // one edit per video at a time
    const { data: current } = await db.from("edit_jobs").select("attempts").eq("id", candidate.id).single();
    // Conditional update: only one worker can move it out of "queued".
    const { data: claimed } = await db
      .from("edit_jobs")
      .update({
        status: "running",
        started_at: new Date().toISOString(),
        attempts: (current?.attempts ?? 0) + 1,
        progress: "Starting",
        error: null,
      })
      .eq("id", candidate.id)
      .eq("status", "queued")
      .select("id, video_id, source, instructions, base_version_id, attempts, agency_id, restyle")
      .maybeSingle();
    if (claimed) return claimed as Job;
  }
  return null;
}

const progress = (jobId: string, text: string) => {
  log(jobId, text);
  return db.from("edit_jobs").update({ progress: forTeam(text) }).eq("id", jobId).eq("status", "running");
};

async function notify(videoId: string, title: Said, body?: Said) {
  const { data: video } = await db.from("videos").select("editor_id, agency_id").eq("id", videoId).single();
  if (!video) return;
  // The studio managers of the video's own agency.
  const { data: admins } = await db.from("profiles").select("id").eq("role", "admin").eq("agency_id", video.agency_id);
  const ids = new Set<string>([...(admins ?? []).map((a) => a.id), ...(video?.editor_id ? [video.editor_id] : [])]);
  if (ids.size) await tell(ids, { video_id: videoId, kind: "version_ready" }, title, body);
}

// ---------------------------------------------------------------- one job

// ---------------------------------------------------------------- the edit itself

export type Source = { name: string; drive?: string | null; storage?: string | null; file?: string | null };
type Step = (text: string) => unknown;
type Note = (text: string) => void;

// Fetches (Drive), downloads (Storage) or takes (local files) every source, skipping
// anything that isn't video.
export async function prepareClips(sources: Source[], dir: string, step: Step, note: Note, cached: Set<string>) {
  const clips: Clip[] = [];
  for (const [i, f] of sources.entries()) {
    let file: string;
    let preview: string | null = null;
    if (f.drive) {
      const label = `Fetching ${f.name} from Google Drive (${i + 1} of ${sources.length})`;
      await step(label);
      let shown = 0;
      const copy = await driveWorkingCopy(f.drive, (fraction) => {
        const pct = Math.floor(fraction * 100);
        if (pct >= shown + 5) {
          shown = pct;
          void step(`${label}: ${pct}%`);
        }
      });
      if (copy.cached) note(`using the cached copy of ${f.name}`);
      file = copy.file;
      preview = copy.preview;
      cached.add(file).add(preview);
    } else if (f.storage) {
      file = path.join(dir, "footage", `${i}-${path.basename(f.storage)}`);
      await step(`Downloading footage ${i + 1} of ${sources.length}`);
      await download("footage", f.storage, file);
    } else if (f.file) file = f.file;
    else continue;
    const p = await probe(file);
    if (!p.hasVideo || p.duration < 0.5) {
      note(`Skipping ${f.name}: not a usable video`);
      continue;
    }
    clips.push({ id: `C${clips.length + 1}`, fileName: f.name, file, preview: preview ?? file, duration: p.duration, width: p.width, height: p.height, fps: p.fps, hasAudio: p.hasAudio, sheets: [], interval: 1, transcript: null });
  }
  if (!clips.length) throw new Error("None of the footage files could be read as video.");
  return clips;
}

// How Claude watches and listens: contact sheets sampled so the whole shoot fits in
// one look, and transcripts primed with the names it would otherwise mishear.
// `look: false` only listens: the cut is already made.
export async function watchClips(clips: Clip[], dir: string, hint: string, step: Step, look = true) {
  const total = clips.reduce((s, c) => s + c.duration, 0);
  const interval = Math.max(0.5, Math.ceil((total / config.maxFrames) * 2) / 2);
  if (look) await step("Watching the footage");
  for (const clip of clips) {
    clip.interval = interval;
    if (look) clip.sheets = await contactSheets(clip.preview, path.join(dir, "sheets", clip.id), interval);
    if (clip.hasAudio && (await transcriptionAvailable())) {
      await step(`Transcribing ${clip.id}`);
      clip.transcript = await transcribe(clip.preview, dir, hint);
    }
  }
}

export type EditRequest = Omit<PlanInput, "skills" | "clips" | "music" | "references"> & {
  formatKey: string;
  // The studio's reference videos: the editor reads all of each, the sound designer its sound,
  // the motion designer its look.
  references?: EditReference[];
  brand: Brand;
  selfReview?: boolean;
  clean?: boolean;
  bare?: boolean;
  // For the sound designer: the researcher's trending sounds, the music of the client's other
  // videos, and on a revision the sound of the version being revised.
  trend?: SoundRequest["trend"];
  soundMemory?: string | null;
  previousSound?: SoundReport | null;
  // Designed graphics: the motion designer draws every graphic over the cut (see DesignRequest).
  design?: DesignRequest | null;
  // A change of look only: this cut, drawn again in the brand's look. Nothing is planned.
  exact?: EditPlan | null;
};

// Whether a plan still fits the footage: a file taken off the video since moves the clips' names.
export const fitsFootage = (plan: EditPlan, clips: Clip[]) => plan.segments.every((s) => clips.some((c) => c.id === s.clip && s.end <= c.duration + 0.5));

export type DesignRequest = {
  // The motion director's brief from the script; without one, the designer works from the
  // script and the editor's suggestions.
  direction: DirectorBrief | null;
  assets: DesignAsset[];
  // On a revision of a designed version: its composition, and what was asked.
  from: string | null;
  changes: string | null;
};

// Every library the sound designer searches: the built-in ones and the studio's Drive folders.
// Only what the job's agency may use: its built-in sets and its own Drive folders.
async function soundCatalogs(note: Note): Promise<{ music: Track[]; sfx: SfxEntry[] }> {
  const agency = currentAgency();
  const drive = await driveLibraries(agency.id).catch((err) => (note(`Drive sound libraries unavailable: ${err.message}`), { music: [], sfx: [] }));
  const [music, sfx] = await Promise.all([loadCatalog(drive.music, agency.soundSets), loadSfxCatalog(drive.sfx, agency.soundSets)]);
  return { music, sfx };
}

// The cut with no graphics at all, for the design pass to design over: the plan's
// captions, titles and motion stay in the plan as the editor's suggestions.
// Character intros and cast lineups stay: only the engine can cut the person out for them.
export const KEPT_MOTION = new Set(["character_intro", "cast_lineup"]);
export const bareOf = (plan: EditPlan): EditPlan => ({ ...plan, captions: { ...plan.captions, mode: "off" }, on_screen_text: [], graphics: [], motion: plan.motion.filter((m) => KEPT_MOTION.has(m.template)), end_card: { ...plan.end_card, include: false } });

// Claude plans the cut, the plan is checked against the real footage, the sound designer
// scores it, and the edit renders to `output`. `sounder: null` keeps the editor's music.
export async function planAndRender(
  req: EditRequest,
  clips: Clip[],
  dir: string,
  output: string,
  step: Step,
  note: Note,
  planner: typeof planEdit = planEdit,
  sounder: typeof scoreSound | null = scoreSound,
  designer: typeof designPass = designPass,
) {
  const { formatKey, brand: asked, clean, trend, soundMemory, previousSound, design, exact, bare: _bare, ...rest } = req;
  // The look follows the brand; the plan changes it only where the notes ask for it.
  let brand = asked;
  let look: Typography | null = null;
  const restyled = (plan: EditPlan): EditPlan => {
    const { restyle, ...kept } = plan;
    const next = brand.typography && applyRestyle(brand.typography, restyle, note);
    if (next) {
      look = next;
      brand = { ...brand, typography: next };
      rest.typography = describeTypography(next);
      note(`look changed as asked: ${JSON.stringify(restyle)}`);
    }
    // The chosen way of writing captions wins over the plan's.
    const writing = brand.typography?.writing;
    return writing && !clean ? { ...kept, captions: { ...kept.captions, preset: writing } } : kept;
  };
  // Designed: the cut renders without graphics, then the motion designer draws them over it.
  const bare = !!req.bare || !!design;
  const cutFile = design ? output.replace(/\.mp4$/, "-bare.mp4") : output;
  const shown = (plan: EditPlan) => (bare ? bareOf(plan) : plan);
  // The picture of the last render, before its text and graphics: covers are made from it.
  let picture: string | null = null;
  // The editor picks from the studio's picks; a revision may keep a track the sound designer
  // chose from any library.
  const catalogs = await soundCatalogs(note);
  const known = catalogs.music.map((t) => t.id);

  const track = (plan: EditPlan) => catalogs.music.find((t) => t.id === plan.music.track);
  // A music download that fails shouldn't sink the edit: it goes out without music.
  const music = async (plan: EditPlan) => {
    const t = track(plan);
    return t ? await trackFile(t).catch((err) => (note(`music unavailable: ${err.message}`), null)) : null;
  };
  const sound = { sfxCatalog: catalogs.sfx, warn: note };

  // The motion designer draws the graphics over the finished cut. If it can't, the engine's own
  // graphics (the editor's suggestions) go out instead.
  type Final = Awaited<ReturnType<typeof finish>> & { sound: SoundReport | null };
  const designOver = async (cut: Final) => {
    if (!design) return { ...cut, look, picture, design: null };
    try {
      const { plan } = cut;
      // Screen recordings the editor put on a phone or a browser go to the designer as assets.
      const screens: DesignAsset[] = [];
      for (const m of plan.motion.filter((x) => x.screen)) {
        const clip = clips.find((c) => c.id === m.screen!.clip);
        if (!clip) continue;
        const file = path.join(dir, `screen-${screens.length + 1}.mp4`);
        await run(config.ffmpeg, ["-v", "error", "-y", "-ss", m.screen!.start.toFixed(2), "-i", clip.preview, "-t", Math.max(2, m.end - m.start + 1).toFixed(2), "-an", "-vf", "scale='min(1080,iw)':-2", file]);
        screens.push({ name: `screen-${screens.length + 1}`, file, kind: "video", description: `Screen recording from ${clip.fileName}, which the editor wanted on a ${m.template} at ${m.start.toFixed(1)}s` });
      }
      const assets = [...design.assets, ...screens];
      const t = track(plan);
      const brief = buildDesignBrief({
        clientName: rest.clientName,
        title: rest.title,
        format: rest.format,
        aspect: rest.aspect,
        brief: rest.brief,
        script: rest.script,
        instructions: rest.instructions,
        direction: design.direction,
        templates: [],
        summary: plan.summary,
        suggestions: { captions: plan.captions, on_screen_text: plan.on_screen_text, motion: plan.motion.filter((m) => !KEPT_MOTION.has(m.template)).map(({ people: _, ...m }) => m), look: plan.look },
        kept: plan.motion.filter((m) => KEPT_MOTION.has(m.template)).map((m) => ({ template: m.template, start: m.start, end: m.end, title: m.title })),
        music: t && cut.sound?.track ? { title: t.title, bpm: cut.sound.track.bpm, bars: cut.sound.bars ?? [] } : null,
        brand: { colors: brand.colors, fonts: rest.brandKit?.fonts ?? [], styleRules: rest.brandKit?.styleRules ?? null, typography: rest.typography ?? null },
        assets,
        references: rest.references?.flatMap((r) => (r.design ? [r.design] : [])).join("\n\n") || null,
      });
      const subtitles = plan.captions.mode === "translate" ? plan.on_screen_text.filter((x) => x.style === "caption").map((x) => ({ text: x.text, start: x.start, end: x.end })) : undefined;
      // Shots where the picture really changes (a split edit moves a cut off its sound edit).
      const cuts = pictureCuts(plan, clips);
      const designed = await designer({
        video: cutFile,
        words: timelineWords(plan, clips),
        subtitles,
        shots: timelineOf(plan).shots.map((s, i, all) => ({ start: cuts[i], end: i + 1 < all.length ? cuts[i + 1] : s.end, beat: s.seg.beat, purpose: s.seg.purpose, hold: s.seg.hold })),
        brief,
        brand: { colors: brand.colors, fonts: rest.brandKit?.fonts ?? [], typography: brand.typography ? pageTypography(brand.typography) : null },
        assets,
        workDir: path.join(dir, "design"),
        output,
        onStep: step,
        from: design.from ?? undefined,
        changes: design.changes,
        references: rest.references?.flatMap((r) => (r.design && r.sheet ? [{ label: r.label, sheet: r.sheet }] : [])),
      });
      designed.log.forEach((l) => note(`design ${l}`));
      return { ...cut, look, picture, design: { ...designed.comp, log: designed.log } };
    } catch (err) {
      note(`design pass skipped: ${err instanceof Error ? err.message : err}; the engine's own graphics go out instead`);
      await step("Rendering with the engine's graphics");
      await render({ plan: cut.plan, clips, aspect: req.aspect, brand, workDir: path.join(dir, "graphics"), output, words: timelineWords(cut.plan, clips), musicFile: await music(cut.plan), ...sound });
      return { ...cut, look, picture, design: null };
    }
  };

  const renderCut = async (plan: EditPlan, workDir: string) => {
    await render({ plan: shown(plan), clips, aspect: req.aspect, brand, workDir, output: cutFile, words: timelineWords(plan, clips), musicFile: await music(plan), ...sound });
    picture = path.join(workDir, "picture.mp4");
  };

  if (exact) {
    const plan = restyled(exact);
    const length = timelineOf(plan).length;
    await step(`Drawing the same cut in its new look, ${length.toFixed(1)}s`);
    await renderCut(plan, dir);
    return designOver({ plan, length, sound: previousSound ?? null });
  }

  const skills = await loadSkills(formatKey, undefined, note, clean ? "clean" : "dynamic", [rest.brief, rest.instructions, rest.title].filter(Boolean).join(" "));
  // The clean style is stated up front, so the plan is built for it rather than stripped after.
  const input = { ...rest, instructions: [clean && CLEAN, bare && DESIGNED, rest.instructions].filter(Boolean).join("\n\n") || null };
  note(`skills: ${skills.map((s) => s.name).join(", ") || "none"}`);
  await step("Claude is planning the cut");
  const library = currentAgency().soundSets.includes("studio") ? await loadLibrary().catch(() => []) : [];
  const { plan: raw, usage } = await planner({ ...input, skills, clips, music: library.length ? describeLibrary(library) : undefined });
  note(usage);
  let checked;
  try {
    checked = validatePlan(restyled(raw), clips, known, { clean });
  } catch (err) {
    // Keep what Claude sent, so a rejected plan can be looked at afterwards.
    const keep = path.join(config.workDir, "rejected", `${path.basename(dir)}.json`);
    await mkdir(path.dirname(keep), { recursive: true });
    await writeFile(keep, JSON.stringify(raw, null, 1));
    note(`rejected plan (saved to ${keep}): ${raw.segments.map((s) => `${s.clip} ${s.start}-${s.end}`).join(", ") || "no shots"}`);
    throw err;
  }
  const first = await finish(checked, clips, note);

  // The sound designer scores the locked cut. If it can't, the editor's music stays.
  const score = async (cut: Awaited<ReturnType<typeof finish>>): Promise<Awaited<ReturnType<typeof finish>> & { sound: SoundReport | null }> => {
    if (!sounder) return { ...cut, sound: null };
    try {
      await step("The sound designer is scoring the cut");
      const soundSkills = await loadSkills(formatKey, undefined, note, clean ? "clean" : "dynamic", [rest.brief, rest.instructions, rest.title].filter(Boolean).join(" "), "sound");
      const scored = await sounder(
        {
          clientName: rest.clientName,
          title: rest.title,
          format: rest.format,
          aspect: rest.aspect,
          brief: rest.brief,
          instructions: rest.instructions,
          source: rest.source,
          clean: !!clean,
          musicMood: rest.brandKit?.musicMood ?? null,
          styleRules: rest.brandKit?.styleRules ?? null,
          trend: trend ?? null,
          memory: soundMemory ?? null,
          previous: previousSound ?? null,
          references: rest.references?.flatMap((r) => (r.sound ? [r.sound] : [])).join("\n\n") || null,
          skills: soundSkills,
          catalog: catalogs.music,
          sfx: catalogs.sfx,
        },
        cut.plan,
        timelineWords(cut.plan, clips),
      );
      note(`${scored.usage}; sound skills: ${soundSkills.map((s) => s.name).join(", ") || "none"}`);
      scored.problems.forEach((p) => note(`sound: ${p}`));
      const r = scored.report;
      note(`sound: ${r.track ? `"${r.track.title}" (${r.track.library}) ${r.align}-aligned` : "no music"}, ${r.sfx.length} effects${r.trend ? `, post with "${r.trend.title}"` : ""}`);
      return { ...cut, plan: scored.plan, sound: r };
    } catch (err) {
      note(`sound designer skipped: ${err instanceof Error ? err.message : err}`);
      return { ...cut, sound: null };
    }
  };

  // The edit check on the final render: every cut heard on its own. What it repairs renders
  // once more; what it can't settle goes to the editor with the version's notes.
  const listened = async (cut: Final, workDir: string): Promise<Final> => {
    try {
      await step("Listening to every cut");
      const result = await checkCut({ dialogue: path.join(workDir, "picture.mp4"), plan: cut.plan, clips, sounds: await clipSounds(cut.plan, clips), workDir: path.join(workDir, "check"), language: languageOf(clips) });
      result.notes.forEach((n) => note(`edit check: ${n}`));
      result.flags.forEach((f) => note(`edit check, to listen to: ${f}`));
      let plan = result.plan;
      if (result.repaired) {
        await step("Rendering the cut with its repaired edits");
        await renderCut(plan, path.join(workDir, "checked"));
      }
      if (result.flags.length) plan = { ...plan, open_questions: [...plan.open_questions, ...result.flags.slice(0, 8).map((f) => `Edit check: ${f}.`)] };
      return { ...cut, plan, length: timelineOf(plan).length };
    } catch (err) {
      note(`edit check skipped: ${err instanceof Error ? err.message : err}`);
      return cut;
    }
  };

  if (req.selfReview === false) {
    const scored = await score(first);
    await step(`Rendering ${scored.length.toFixed(1)}s`);
    await renderCut(scored.plan, dir);
    return designOver(await listened(scored, dir));
  }
  await step(`Rendering ${first.length.toFixed(1)}s`);
  await renderCut(first.plan, dir);

  // Self-review: watch the render back, then revise it like a senior editor would.
  // Anything going wrong here leaves the first cut in place rather than failing the edit.
  let revised;
  try {
    await step("Watching the cut back");
    const review = await reviewRender(cutFile, first.plan, path.join(dir, "review"));
    note(`self-review: ${review.notes.length} note(s)${review.summary.length ? `: ${review.summary.join(" | ")}` : ""}`);
    await step("Claude is reviewing its own cut");
    const { plan: raw2, usage: usage2 } = await planner({
      ...input,
      skills,
      clips,
      music: library.length ? describeLibrary(library) : undefined,
      source: "editor_fix",
      previous: { number: 1, plan: first.plan, comments: review.notes },
      instructions: [SELF_REVIEW, input.instructions && `The original notes for this edit:\n${input.instructions}`].filter(Boolean).join("\n\n"),
      renderSheets: review.sheets,
    });
    note(`${usage2} (self-review)`);
    revised = await finish(validatePlan(restyled(raw2), clips, known, { clean }), clips, note);
  } catch (err) {
    // The first cut stands if the review can't be planned.
    note(`self-review skipped: ${err instanceof Error ? err.message : err}`);
  }
  const final = await score(revised ?? first);
  // Without a review or a new sound, the first render is already the final cut.
  if (revised || final.sound) {
    await step(`Rendering the ${revised ? "reviewed" : "scored"} cut, ${final.length.toFixed(1)}s`);
    await renderCut(final.plan, path.join(dir, "final"));
    return designOver(await listened(final, path.join(dir, "final")));
  }
  return designOver(await listened(final, dir));
}

// The language the clips were transcribed in, for listening to the cut (Whisper guessing the
// language of a two-second shot is a gamble).
const languageOf = (clips: Clip[]) => clips.flatMap((c) => c.transcript ?? []).find((l) => l.language)?.language ?? config.whisperLanguage;

const CLEAN = `EDITING STYLE: CLEAN (like Cluely's skits). Cuts, framing and subtitles only. Do not use motion templates, freeze frames (hold), titles, labels, stickers, graphics, cards, sound effects, transitions other than cut, pushes or highlight words: they will be removed. Music only as a section under the series intro clip, never under dialogue. All the quality comes from choosing the best takes and cutting them with perfect comic timing.`;

const DESIGNED = `GRAPHICS ARE DESIGNED AFTER YOU: a motion designer designs every caption, title, card, motion graphic and the end card over your finished cut. Still fill in captions, on_screen_text and motion as your suggestions (what text goes where and when, which moments deserve a graphic or a full-frame scene); they guide the designer and are not rendered as they are, except character_intro and cast_lineup, which the engine still draws because they cut the person out. Leave the end card out. Your job is the cut itself: takes, timing, shots, framing, holds where a graphic needs a still frame, music and sound effects.`;

const SELF_REVIEW = `Self-review. The previous cut is your own first cut; you are now the senior editor reviewing it before anyone sees it. Watch the render sheets and read the notes pinned to its timeline, then deliver the final cut:
- Natural timing, not maximum tightness: 0.25 to 0.45 s between lines on the same shot, about 0.5 to 0.7 s when a speaker change falls on a cut. Long gaps (over 0.9 s) go, unless they are the beat before a punchline or a reaction. No second take of a line, no stutter.
- Keep every line the script needs and the jokes' timing: keep the beat before a punchline, never cut away from a punchline before its last syllable, hold the reaction after it until it peaks (usually 0.6 to 1.2 s). Label each shot's beat (setup, punchline, reaction).
- Freezes for character intros 2.2 to 2.8 s, a comic freeze 0.8 to 1.2 s.
- Where it sags, tighten it: a tighter cut, a cut to the listener's reaction, a punch-in or a cutaway (or a motion graphic, unless the editing style is clean).
- Keep copying each speech shot's exact words into say: the engine times the cut from them.
- If a note is wrong (a deliberate pause), keep it as it is. Don't change what already works.`;

// Trim pass and edit pass after validation; logs what they changed.
async function finish(checked: ReturnType<typeof validatePlan>, clips: Clip[], note: Note) {
  checked.problems.forEach((p) => note(`plan fix: ${p}`));
  const tight = tighten(checked.plan, clips);
  if (tight.removed) note(`trim pass: removed ${tight.removed.toFixed(1)}s (${tight.notes.length ? tight.notes.join("; ") : "heads and tails"})`);
  // Every edit with sound placed again from the sound itself (see edits.ts). A clip that
  // can't be read leaves the cut as the trim pass left it.
  let cut = tight.plan;
  try {
    const refined = refineEdits(cut, clips, await clipSounds(cut, clips));
    if (refined.notes.length) note(`edit pass: ${refined.notes.join("; ")}`);
    cut = refined.plan;
  } catch (err) {
    note(`edit pass skipped: ${err instanceof Error ? err.message : err}`);
  }
  const plan = anchorMotion(cut);
  return { plan, length: timelineOf(plan).length };
}

// ---------------------------------------------------------------- one job

// The sound in one line for the version notes (the studio sees them, clients don't).
export function soundLine(s: SoundReport) {
  return [
    s.track ? `Music: "${s.track.title}" by ${s.track.artist} (${s.track.library})` : "No music",
    s.trend && `post with the trending sound "${s.trend.title}" by ${s.trend.artist}: ${s.trend.use}`,
    s.credits.length && `credit in the caption: ${s.credits.join(" ")}`,
  ]
    .filter(Boolean)
    .join("; ");
}

// `planner` and `sounder` are injectable so tests can run the whole pipeline without
// calling Claude (`sounder: null` skips the sound designer).
export async function processJob(job: Job, planner: typeof planEdit = planEdit, sounder: typeof scoreSound | null = scoreSound, designer: typeof designPass = designPass) {
  const dir = path.join(config.workDir, job.id);
  const began = Date.now();
  await mkdir(dir, { recursive: true });
  const cachedFiles = new Set<string>();
  const step = (text: string) => progress(job.id, text);
  const note = (text: string) => log(job.id, text);
  try {
    await step("Gathering the script, brand kit and footage");
    const { data: video } = await db.from("videos").select("*").eq("id", job.video_id).single();
    if (!video) throw new Error("The video no longer exists.");
    // A video made in Make a video may have no client: the studio's own, with no brand kit,
    // memories or research.
    const clientId = video.client_id;
    const none = Promise.resolve({ data: null });
    const [{ data: client }, { data: kit }, { data: script }, { data: footage }, memory, soundMemory, { data: research }] = await Promise.all([
      clientId ? db.from("clients").select("name").eq("id", clientId).single() : none,
      clientId ? db.from("brand_kits").select("*").eq("client_id", clientId).maybeSingle() : none,
      db.from("scripts").select("body, shot_list, status, design_templates, design_brief").eq("video_id", video.id).maybeSingle(),
      db.from("footage").select("storage_path, file_name, source, drive_file_id").eq("video_id", video.id).order("created_at"),
      // The edit goes ahead without the memories if they can't be read.
      clientId ? clientMemory(clientId, video.id, "edit").catch(() => null) : null,
      clientId ? musicMemory(clientId, video.id).catch(() => null) : null,
      clientId ? db.from("trend_reports").select("audio, findings").eq("client_id", clientId).eq("status", "done").order("finished_at", { ascending: false }).limit(1).maybeSingle() : none,
    ]);
    const trend = research ? { audio: Array.isArray(research.audio) ? (research.audio as unknown as TrendAudio[]) : [], notes: (research.findings as { audio?: string[] } | null)?.audio ?? [] } : null;
    // For now Claude can edit before the script is approved, or with no script (brief and footage only).
    if (!footage?.length) throw new Error("There's no footage on this video.");

    const clips = await prepareClips(
      footage.map((f) => ({ name: f.file_name, drive: f.source === "drive" ? f.drive_file_id : null, storage: f.storage_path })),
      dir,
      step,
      note,
      cachedFiles,
    );

    // Revisions start from the previous cut and its open comments.
    let previous = null;
    let previousSound: SoundReport | null = null;
    let previousDesign: unknown = null;
    let exact: EditPlan | null = null;
    let frames: NoteFrame[] = [];
    if (job.base_version_id) {
      const { data: base } = await db.from("versions").select("number, storage_path, edit_plan, sound, design").eq("id", job.base_version_id).single();
      previousSound = (base?.sound as SoundReport | null) ?? null;
      previousDesign = base?.design ?? null;
      const plan = parseStoredPlan(base?.edit_plan);
      if (base && plan) {
        const { data: comments } = await db
          .from("comments")
          .select("timecode_ms, body, drawing, author:profiles(role)")
          .eq("version_id", job.base_version_id)
          .eq("resolved", false)
          .is("parent_id", null)
          .order("timecode_ms", { ascending: true, nullsFirst: true });
        const notes = (comments ?? []).map((c) => ({ timecodeMs: c.timecode_ms, body: c.body, drawing: c.drawing, fromClient: c.author?.role === "client" }));
        previous = { number: base.number, plan, comments: notes };
        if (job.restyle && fitsFootage(plan, clips)) exact = plan;
        else frames = await framesOfNotes(base.storage_path, notes, dir, note);
      }
    }

    await watchClips(clips, dir, `${client?.name ?? ""}. ${video.title}. ${script?.body ?? ""}`, step, !exact);

    // The studio's reference videos: any the engine hasn't watched yet are watched first.
    if (clientId && !exact) await settleReferences(clientId, video.id, step).catch((err) => note(`references: ${err instanceof Error ? err.message : err}`));
    const references = clientId && !exact ? await editReferences(clientId, video.id, dir).catch((err) => (note(`references unavailable: ${err instanceof Error ? err.message : err}`), [] as EditReference[])) : [];
    if (references.length) note(`references: ${references.map((r) => r.label).join("; ")}`);

    let logoFile: string | null = null;
    if (kit?.logo_path) {
      logoFile = path.join(dir, "logo" + path.extname(kit.logo_path));
      await download("brand", kit.logo_path, logoFile).catch(() => (logoFile = null));
    }
    // The fonts and colors the editor chose before launching (typefaces.ts), or none.
    const typography = parseTypography(video.typography, note);
    if (typography) note(`fonts and colors: ${Object.values(typography.fonts).join(", ")}; ${Object.values(typography.colors).join(" ")}`);
    const brandKit: BrandKit | null = kit
      ? { colors: kit.colors, fonts: kit.fonts, musicMood: kit.music_mood, styleRules: kit.style_rules, hasLogo: !!logoFile }
      : null;
    const shots = Array.isArray(script?.shot_list)
      ? (script.shot_list as { text?: string }[]).map((s) => s?.text ?? "").filter(Boolean)
      : [];

    // Designed graphics (the client's brand kit, or templates chosen on the script): the
    // motion designer builds the motion director's brief over the cut; a revision changes
    // the previous version's design rather than starting again.
    let design: DesignRequest | null = null;
    // A change of look keeps the kind of graphics the version already has.
    if (exact ? previousDesign : kit?.graphics === "designed" || (script?.design_templates?.length ?? 0) > 0) {
      const direction = (script?.design_brief as DirectorBrief | null) ?? null;
      let from: string | null = null;
      if (previousDesign) {
        from = path.join(dir, "previous-design.json");
        await writeFile(from, JSON.stringify(previousDesign));
      }
      design = {
        direction,
        assets: logoFile ? [{ name: "logo", file: logoFile, kind: "image", description: "The brand's logo" }] : [],
        from,
        changes: job.source === "launch" ? null : job.instructions,
      };
      note(`designed graphics: ${direction ? `the motion director's brief, ${direction.scenes.length} scenes` : "no brief yet, designed from the script"}${from ? ", revising the previous design" : ""}`);
    }

    const out = path.join(dir, "cut.mp4");
    const { plan, sound, look, picture, design: drawn } = await planAndRender(
      {
        formatKey: video.format,
        clean: kit?.edit_style === "clean",
        brand: { colors: kit?.colors ?? [], fonts: kit?.fonts ?? [], logoFile, typography },
        clientName: client?.name ?? (clientId ? "Client" : `${currentAgency().studio} (the studio's own video)`),
        title: video.title,
        format: video.format.replace("_", " "),
        aspect: video.aspect,
        brief: video.brief,
        script: script?.body ?? "",
        shots,
        brandKit,
        typography: typography ? describeTypography(typography) : null,
        memory,
        // The motion director tells the editor where to leave room for its scenes.
        instructions: [job.instructions, design?.direction?.editor_notes && `The motion director's notes for the cut: ${design.direction.editor_notes}`].filter(Boolean).join("\n\n") || null,
        source: job.source,
        previous,
        trend,
        soundMemory,
        previousSound,
        design,
        references,
        exact,
        noteFrames: frames,
        // Notes on a version change what they ask for: a second pass over the whole cut would move
        // what nobody asked to move.
        selfReview: !(job.source === "editor_fix" && previous),
      },
      clips,
      dir,
      out,
      step,
      note,
      planner,
      sounder,
      designer,
    );
    const rendered = await probe(out);

    // The editor may have cancelled while Claude was working.
    const { data: still } = await db.from("edit_jobs").select("status").eq("id", job.id).single();
    if (still?.status !== "running") {
      log(job.id, `stopped: job is now ${still?.status}`);
      return;
    }

    let upload = out;
    const { size } = await stat(out);
    if (size > config.uploadBytes) {
      await progress(job.id, "Fitting the draft under the upload limit");
      upload = await fitUnder(out, path.join(dir, "cut-fit.mp4"), config.uploadBytes);
      note(`the draft was ${(size / 1e6).toFixed(1)} MB: encoded again to ${((await stat(upload)).size / 1e6).toFixed(1)} MB to fit the upload limit`);
    }

    await progress(job.id, "Uploading the draft");
    const { data: last } = await db.from("versions").select("number").eq("video_id", video.id).order("number", { ascending: false }).limit(1).maybeSingle();
    const number = (last?.number ?? 0) + 1;
    // The file's address shows in the link a client downloads from: it names the version, nothing else.
    const objectPath = `${video.id}/${randomUUID()}-edit-v${number}.mp4`;
    const { error: upErr } = await db.storage
      .from("versions")
      .upload(objectPath, await readFile(upload), { contentType: "video/mp4", upsert: false });
    if (upErr) throw new Error(`Upload failed: ${upErr.message}`);

    const notes = [
      plan.summary,
      plan.open_questions.length ? `Check: ${plan.open_questions.join(" ")}` : null,
      sound && soundLine(sound),
      drawn && `Graphics designed by the motion designer: ${drawn.concept}`,
    ]
      .filter(Boolean)
      .join("\n");
    const { data: version, error: vErr } = await db
      .from("versions")
      .insert({
        video_id: video.id,
        number,
        storage_path: objectPath,
        file_name: `${video.title} v${number}.mp4`,
        made_by: "claude",
        notes,
        edit_plan: plan,
        sound,
        design: drawn,
        preview: look || typography ? { look: look ?? typography } : null,
      })
      .select("id")
      .single();
    if (vErr || !version) {
      await db.storage.from("versions").remove([objectPath]);
      throw new Error(`Couldn't save the version: ${vErr?.message}`);
    }

    // A look the notes asked for stays on the video: its next versions start from it.
    if (look) await db.from("videos").update({ typography: look }).eq("id", video.id);
    // The editor's timeline, and the clean picture covers are made from. The version stands without.
    await progress(job.id, "Preparing the timeline");
    await savePreview(video, version.id, upload, picture, dir).catch((err) => note(`preview skipped: ${err instanceof Error ? err.message : err}`));
    // Covers for the first version, and again when the look changed.
    const { count: covers } = await db.from("thumbnails").select("id", { count: "exact", head: true }).eq("video_id", video.id);
    if (!covers || look || job.restyle) {
      const { error } = await db.from("thumbnail_jobs").insert({ video_id: video.id, version_id: version.id });
      if (error) note(`covers not asked for: ${error.message}`);
    }

    count("edits", 1, job.source, { version: number, worked_seconds: Math.round((Date.now() - began) / 1000) });
    await db
      .from("edit_jobs")
      .update({ status: "done", progress: null, finished_at: new Date().toISOString(), result_version_id: version.id })
      .eq("id", job.id)
      .eq("status", "running");
    await db.from("videos").update({ status: "editor_check" }).eq("id", video.id);
    await notify(video.id, { en: `v${number} is ready for your check: ${video.title}`, fr: `v${number} à vérifier : ${video.title}` }, seconds(rendered.duration));
    log(job.id, `done: v${number}, ${rendered.duration.toFixed(1)}s`);
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    log(job.id, `failed: ${raw}`);
    const message = friendlyError(raw);
    await db
      .from("edit_jobs")
      .update({ status: "failed", progress: null, error: message.slice(0, 1000), finished_at: new Date().toISOString() })
      .eq("id", job.id)
      .eq("status", "running");
    const { data: video } = await db.from("videos").select("title").eq("id", job.video_id).maybeSingle();
    if (video) await notify(job.video_id, { en: `The edit couldn't be finished: ${video.title}`, fr: `Le montage n'a pas pu se terminer : ${video.title}` }, { en: message, fr: "Ouvrez la vidéo pour voir ce qui bloque, puis relancez le montage." });
  } finally {
    await rm(dir, { recursive: true, force: true });
    await pruneCache(cachedFiles).catch((err) => log(job.id, `cache cleanup failed: ${err.message}`));
    await pruneMusic().catch((err) => log(job.id, `music cache cleanup failed: ${err.message}`));
  }
}
