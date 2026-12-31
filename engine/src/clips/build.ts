// Mass clipping: one clip, from its words to its file. The words are placed on the sound and the
// silences shortened (timing.ts), the faces are followed and each stretch framed (framing.ts),
// then it becomes an ordinary edit plan, drawn and rendered like any other edit (render.ts).

import { mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { config } from "../config.ts";
import { run } from "../exec.ts";
import { probe } from "../media.ts";
import { FPS, parseStoredPlan, PLAIN_SHOT, timelineOf, timelineWords, type Clip as Footage, type EditPlan } from "../plan.ts";
import type { Painter } from "../graphics.ts";
import { render, type Brand } from "../render.ts";
import { SPEECH, levelAt } from "../speech.ts";
import { AS_FILMED, camerasOf, gradeFilters, hdrFilter, hdrOf, lightAt, shadeAt, untouched, type Grade } from "./colour.ts";
import { posterAt, type Dress } from "./dress.ts";
import { aside, closerBy, EYES, frameStretches, shotsIn, trackingAvailable, watchFaces, type Frame, type FramingChoice, type Look, type Source, type Stretch } from "./framing.ts";
import { castOf, inSeat, voicesAt } from "./cast.ts";
import type { Talk } from "./listen.ts";
import type { Voice } from "./moments.ts";
import { rhythmOf } from "./rhythm.ts";
import { cutPieces, listenClosely, PACES, writtenOnce, type Piece, type Range, type Window } from "./timing.ts";

export type Order = {
  ranges: Range[];
  title: string | null;
  accent: string | null;
  highlight: string[];
  tone: "serious" | "warm" | "funny" | "energetic" | "informative";
  pace: "natural" | "tight";
  framing: FramingChoice;
  dress: Dress;
  // false: the footage keeps the colours it was filmed with.
  colour: boolean;
  // Captions a person corrected: the word's place in the talk, and the word.
  fixes: Record<string, string>;
  // Who says which words (moments.ts), when it is known: the frame goes to them.
  voices?: Voice[];
};

export type Built = { plan: EditPlan; painter: Painter; words: { text: string; start: number; end: number }[]; seconds: number; notes: string[] };

const frames = (t: number) => Math.round(t * FPS) / FPS;

// ---------------------------------------------------------------- the picture

type Watched = { from: number; to: number; looks: Look[]; shots: number[]; voiced: boolean[]; words: Window["words"] };

async function watch(src: Source, fps: number, window: Window): Promise<Watched> {
  const [looks, shots] = await Promise.all([
    trackingAvailable().then((ok) => (ok ? watchFaces(src, window.from, window.to) : [])),
    shotsIn(src, window.from, window.to, fps),
  ]);
  const voiced = looks.map((l) => [-0.06, 0, 0.06].some((d) => levelAt(window.map, l.t - window.from + d) > SPEECH));
  return { from: window.from, to: window.to, looks, shots, voiced, words: window.words };
}

// A camera that hasn't moved keeps one frame for the whole clip: measured stretch by stretch, the
// same face lands a few pixels off each time, and the head would jump at every cut.
function settle(stretches: Stretch[]): Stretch[] {
  const known: Extract<Frame, { kind: "fill" }>[] = [];
  return stretches.map((s) => {
    const f = s.frame;
    if (f.kind !== "fill" || f.path) return s;
    const same = known.find((k) => Math.abs(k.focus.x - f.focus.x) < 0.035 && Math.abs(k.focus.y - f.focus.y) < 0.05 && Math.abs(k.zoom / f.zoom - 1) < 0.12);
    // One frame for all of them, and room for wherever the head goes in any.
    if (same && f.head) same.head = same.head ? [Math.min(same.head[0], f.head[0]), Math.max(same.head[1], f.head[1])] : f.head;
    if (same) return { ...s, frame: same };
    const own = { ...f };
    known.push(own);
    return { ...s, frame: own };
  });
}

// ---------------------------------------------------------------- its colour

type Shot = { from: number; to: number; grade: Grade };

// Three looks at each shot the clip keeps, faces first, and one correction per camera.
async function colours(src: Source, watched: Watched[], pieces: Piece[], before: string): Promise<Shot[]> {
  const shots = watched.flatMap((w) => {
    const edges = [w.from, ...w.shots, w.to];
    return edges.slice(1).map((to, i) => ({ from: edges[i], to, looks: w.looks.filter((l) => l.t >= edges[i] && l.t < to) }));
  });
  const kept = shots.filter((s) => pieces.some((p) => p.start < s.to - 0.2 && p.end > s.from + 0.2));
  const shades = [];
  for (const s of kept) {
    const faced = s.looks.filter((l) => l.faces.length);
    const from = faced.length > 2 ? faced : s.looks.length ? s.looks : [0.2, 0.5, 0.8].map((k): Look => ({ t: s.from + (s.to - s.from) * k, faces: [] }));
    const picked = [0.2, 0.5, 0.8].map((k) => from[Math.floor(k * (from.length - 1))]);
    shades.push(await Promise.all(picked.map((l) => shadeAt(src.file, src, l.t, l.faces, before))));
  }
  const grades = camerasOf(shades);
  return kept.map((s, i) => ({ from: s.from, to: s.to, grade: grades[i] }));
}

// Another camera seen for less than this, at the edge of a cut, is a flash.
const FLASH = 0.4;

// ---------------------------------------------------------------- the plan

export async function buildClip(opts: { talk: Talk; source: Source & { fps: number; duration: number }; order: Order; brand: Brand; dir: string }): Promise<Built & { footage: Footage }> {
  const { talk, source, order, dir } = opts;
  await mkdir(dir, { recursive: true });
  const ranges = order.ranges.filter(([a, b]) => b >= a && b < talk.words.length);
  if (!ranges.length) throw new Error("The words of this clip aren't in the footage any more.");
  const windows = await listenClosely(talk, ranges, source.file, dir);
  const pace = order.tone === "funny" && order.pace === "natural" ? PACES.comic : PACES[order.pace];
  const pieces = cutPieces(ranges, windows, pace);
  if (!pieces.length) throw new Error("The words of this clip can't be found in the sound.");
  const notes: string[] = [];
  const through = pieces.filter((p) => p.joinedIn || p.joinedOut);
  if (through.length) notes.push(through.some((p) => p === pieces.at(-1) && p.joinedOut) ? "tight_end" : "tight_cut");

  const watched: Watched[] = [];
  for (const w of windows) if (pieces.some((p) => p.start < w.to && p.end > w.from)) watched.push(await watch(source, source.fps, w));

  const voices = order.voices ?? [];
  const cast = voices.length ? castOf(watched, voices) : new Map();
  const speaking = new Map(watched.map((w) => [w, voices.length ? voicesAt(w.looks, w.words, voices) : []]));

  const hdr = await hdrOf(source.file);
  const before = hdr ? await hdrFilter(hdr, dir) : "";
  const shades = order.colour ? await colours(source, watched, pieces, before) : [];
  const shadeOfShot = (start: number) => (shades.find((s) => start >= s.from - half && start < s.to - half) ?? shades.find((s) => start < s.to))?.grade ?? AS_FILMED;
  if (shades.some((s) => !untouched(s.grade))) notes.push("colour");

  // Each piece in stretches with one framing each, cut on whole frames so the picture and the
  // sound stay together.
  const half = 0.5 / Math.max(24, source.fps);
  let stretches: (Stretch & { piece: Piece; since?: number; until?: number })[] = [];
  for (const piece of pieces) {
    const w = watched.find((x) => piece.start >= x.from - 0.01 && piece.end <= x.to + 0.01)!;
    const cameras = w.shots.map((t) => t - half);
    // The footage changes camera right beside a cut: a few frames of another picture would flash.
    // The clip starts or stops there instead, or holds its own picture when a word is in the way.
    const [intoFirst, afterLast] = [cameras.findLast((t) => t > piece.start && t < piece.start + FLASH), cameras.find((t) => t > piece.end - FLASH && t < piece.end + 0.034)];
    let [since, until]: (number | undefined)[] = [undefined, undefined];
    if (intoFirst !== undefined) {
      if (piece.words[0].start > intoFirst + 0.03) piece.start = intoFirst;
      else since = intoFirst;
    }
    if (afterLast !== undefined && afterLast > piece.start + 0.5) {
      if (piece.words.at(-1)!.end < afterLast - 0.05) piece.end = Math.min(piece.end, afterLast);
      else if (afterLast < piece.end) until = afterLast;
    }
    // Whole frames, never one more than there is.
    const end = piece.start + Math.max(1, Math.floor((piece.end - piece.start) * FPS + 0.02)) / FPS;
    const gaps = piece.words.slice(1).map((x, i) => ({ start: piece.words[i].end, end: x.start }));
    const own = frameStretches(source, w.looks, w.voiced, cameras, since ?? piece.start, until ?? end, gaps, order.framing, (people, k) => inSeat(people, cast.get(speaking.get(w)![k] ?? "")));
    own.forEach((s, i) => {
      s.start = i ? own[i - 1].end : piece.start;
      s.end = i === own.length - 1 ? end : piece.start + frames(s.end - piece.start);
    });
    const long = own.filter((s) => s.end - s.start > 0.5 / FPS).map((s) => ({ ...s, piece, since: undefined as number | undefined, until: undefined as number | undefined }));
    if (long[0]) long[0].since = since;
    if (long.length) long.at(-1)!.until = until;
    stretches.push(...long);
  }
  stretches = settle(stretches).map((s, i) => ({ ...stretches[i], frame: s.frame }));
  if (!stretches.some((s) => s.who !== null || s.frame.kind === "split") && watched.some((w) => w.looks.length)) notes.push("no_face");

  const beats = rhythmOf(stretches.map((s) => ({ ...s, words: s.piece.words })), { tone: order.tone, pace: order.pace, fps: FPS, closerBy: (f) => closerBy(source, f) });
  const shots = beats.map((s, i): EditPlan["segments"][number] => {
    const same = i > 0 && beats[i - 1].piece === s.piece;
    const base = { ...PLAIN_SHOT, clip: "C1", start: s.start, end: s.end, purpose: s.listening ? "the one who listens" : same ? "same words, another frame" : "words kept" };
    const f = s.frame;
    if (f.kind === "split") return { ...base, frame: { kind: "split", top: f.top, bottom: f.bottom } };
    if (f.kind === "window") return { ...base, frame: order.dress.window(source.width / source.height, f) };
    const by = s.closer ? Math.max(1.12, closerBy(source, f)) : 1;
    const z = f.zoom * by;
    const share = heightShare(source, z);
    // Closer, the eyes go to the same height of the frame.
    const focus = !s.closer ? f.focus : f.eyes ? { x: aside(source, f.eyes.x, z, f.head), y: f.eyes.y + (0.5 - EYES) * share } : { x: f.focus.x, y: f.focus.y - (0.5 - EYES) * (by - 1) * share };
    return { ...base, zoom: { start: z, end: z }, focus: { x: hold(focus.x), y: hold(focus.y) }, frame: f.path ? { kind: "follow", path: f.path } : { kind: "still", ...(s.since === undefined ? {} : { since: s.since }), ...(s.until === undefined ? {} : { until: s.until }) } };
  });

  // How light the picture is behind the captions: white words on a white shirt need more help.
  const behind = await Promise.all(
    shots
      .filter((s) => s.frame?.kind === "still" || s.frame?.kind === "follow")
      .filter((_, i, all) => i % Math.ceil(all.length / 6) === 0)
      .map((s) => {
        const [tall, x, y] = [heightShare(source, s.zoom.start), s.focus.x, s.focus.y];
        const wide = (tall * source.height * 9) / 16 / source.width;
        const [left, top] = [Math.min(1 - wide, Math.max(0, x - wide / 2)), Math.min(1 - tall, Math.max(0, y - tall / 2))];
        return lightAt(source.file, source, (s.start + s.end) / 2, { x0: left + wide * 0.22, x1: left + wide * 0.78, y0: top + tall * 0.61, y1: top + tall * 0.71 }, shadeOfShot(s.start), before);
      }),
  );
  const lit = behind.filter((x): x is number => x !== null).sort((a, b) => a - b);

  // The captions: every word heard, as it was said or as someone corrected it.
  // One that starts mid-sentence, now that what came before is gone, takes a capital.
  const starts = new Set(ranges.flatMap(([a], i) => (!i || /[.!?…]["»”)]*$/.test(talk.words[ranges[i - 1][1]].text) ? [a] : [])));
  const capital = (s: string) => s.replace(/\p{L}/u, (c) => c.toLocaleUpperCase());
  const heard = writtenOnce(windows.flatMap((w) => w.words).map((w) => ({ start: w.start, end: Math.max(w.end, w.start + 0.05), text: order.fixes[w.index] ?? (starts.has(w.index) ? capital(w.text) : w.text) })));
  const wav = path.join(dir, "loudness.wav");
  await run(config.ffmpeg, ["-v", "error", "-y", ...pieces.flatMap((p) => ["-ss", p.start.toFixed(3), "-t", (p.end - p.start).toFixed(3), "-i", source.file]), "-filter_complex", `${pieces.map((_, i) => `[${i}:a:0]aresample=48000,aformat=channel_layouts=stereo[a${i}]`).join(";")};${pieces.map((_, i) => `[a${i}]`).join("")}concat=n=${pieces.length}:v=0:a=1[a]`, "-map", "[a]", wav]);
  const footage: Footage = { id: "C1", fileName: "footage", file: source.file, preview: wav, duration: source.duration, width: source.width, height: source.height, fps: source.fps, hasAudio: true, sheets: [], interval: 0, transcript: [{ start: 0, end: source.duration, text: "", words: heard }], colour: (start) => [...(before ? [before.replace(/,$/, "")] : []), ...gradeFilters(shadeOfShot(start))] };

  const bare = parseStoredPlan({ summary: "", segments: shots, on_screen_text: [], end_card: { include: false, headline: null, seconds: 0 }, open_questions: [] });
  if (!bare) throw new Error("The clip couldn't be laid out.");
  const words = timelineWords(bare, [footage]).filter((w) => w.text.trim());
  const timeline = timelineOf(bare);
  // The words are drawn by the look, not by the plan's captions.
  const plan: EditPlan = { ...bare, captions: { ...bare.captions, mode: "off" } };
  const painter = order.dress.painter({ words, length: timeline.length, title: order.title, accent: order.accent, highlight: order.highlight, behind: lit[Math.floor(lit.length * 0.7)] ?? 0 }, plan, timeline.shots);
  return { plan, painter, words, seconds: timeline.length, notes, footage };
}

const hold = (x: number) => Math.min(1, Math.max(0, x));
// The share of the footage's height the frame shows.
const heightShare = (src: Source, zoom: number) => 1920 / (src.height * Math.max(1080 / src.width, 1920 / src.height) * zoom);

// ---------------------------------------------------------------- the files

export async function renderClip(built: Built & { footage: Footage }, brand: Brand, dir: string) {
  const file = path.join(dir, "clip.mp4");
  await render({ plan: built.plan, clips: [built.footage], aspect: "9:16", brand, workDir: path.join(dir, "render"), output: file, words: built.words, painter: built.painter });
  const made = await probe(file);
  if (Math.abs(made.duration - built.seconds) > 0.2) throw new Error(`The clip came out at ${made.duration.toFixed(2)} s instead of ${built.seconds.toFixed(2)} s.`);
  await writeFile(path.join(dir, "plan.json"), JSON.stringify(built.plan));
  return { file, seconds: made.duration, bytes: (await stat(file)).size };
}

// The light copy to watch in the app, and the picture that stands for it.
export async function lightCopy(file: string, dir: string, seconds: number) {
  const [preview, poster] = [path.join(dir, "preview.mp4"), path.join(dir, "poster.jpg")];
  await run(config.ffmpeg, ["-v", "error", "-y", "-i", file, "-vf", "scale=540:-2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "27", "-maxrate", "1100k", "-bufsize", "2200k", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "80k", "-movflags", "+faststart", preview]);
  await run(config.ffmpeg, ["-v", "error", "-y", "-ss", posterAt(seconds).toFixed(2), "-i", file, "-frames:v", "1", "-vf", "scale=540:-2", "-q:v", "4", "-update", "1", poster]);
  return { preview, poster };
}
