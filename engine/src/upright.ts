// Footage filmed with the camera on its side. A phone writes in the file which way it was held; a
// camera on a tripod doesn't, and the people come out lying down. The faces tell: from the eyes to
// the mouth is down. The file is then marked with the turn it needs, nothing is encoded again, and
// everything that reads it (the sheets, the cut, the masks) sees people upright.

import { spawn } from "node:child_process";
import { config } from "./config.ts";
import { run } from "./exec.ts";
import { trackTool } from "./clips/framing.ts";
import type { Clip, EditPlan } from "./plan.ts";

export type Turn = 0 | 90 | 180 | 270;

const SIDE = 640;
const FRAMES = 8;

// How far each face of a few frames leans, in degrees; one list per frame.
export async function leanings(file: string, duration: number, frames = FRAMES): Promise<number[][]> {
  const binary = await trackTool.binary();
  const every = Math.max(0.05, duration / frames);
  return new Promise((resolve, reject) => {
    const ff = spawn(config.ffmpeg, ["-v", "error", "-i", file, "-vf", `fps=${(1 / every).toFixed(5)},scale=${SIDE}:${SIDE}:force_original_aspect_ratio=decrease,pad=${SIDE}:${SIDE}:(ow-iw)/2:(oh-ih)/2`, "-frames:v", String(frames), "-f", "rawvideo", "-pix_fmt", "bgra", "-"], { stdio: ["ignore", "pipe", "ignore"] });
    const tool = spawn(binary, [String(SIDE), String(SIDE)], { stdio: ["pipe", "pipe", "ignore"] });
    ff.stdout.pipe(tool.stdin);
    ff.on("error", reject);
    tool.on("error", reject);
    tool.stdin.on("error", () => {});
    let out = "";
    tool.stdout.on("data", (d) => (out += d));
    tool.on("close", () => {
      try {
        resolve(out.trim().split("\n").filter(Boolean).map((line) => ((JSON.parse(line) as { faces: { lean?: number }[] }).faces ?? []).flatMap((f) => (f.lean === undefined ? [] : [f.lean]))));
      } catch (err) {
        reject(err);
      }
    });
  });
}

// The quarter turn, clockwise, that puts the people upright; null when no face says it clearly.
// People lie down and lean their heads: it takes most of the faces, in several frames.
export function turnFrom(frames: number[][]): Turn | null {
  const votes = new Map<Turn, number>();
  let faces = 0;
  let seen = 0;
  for (const leans of frames) {
    if (leans.length) seen++;
    for (const lean of leans) {
      faces++;
      const quarter = Math.round(lean / 90) * 90;
      if (Math.abs(lean - quarter) > 35) continue;
      const turn = (((-quarter % 360) + 360) % 360) as Turn;
      votes.set(turn, (votes.get(turn) ?? 0) + 1);
    }
  }
  const [turn, count] = [...votes].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
  return seen >= 3 && count >= 3 && count >= faces * 0.7 ? turn : null;
}

// The turns of a whole shoot. A clip where no face can be read (an object, a hand) follows the
// others when every one of them agrees: the camera stayed on its side.
export function turnsOf(read: { width: number; height: number; turn: Turn | null }[]): Turn[] {
  return read.map((c) => {
    if (c.turn !== null) return c.turn;
    const others = read.filter((o) => o.turn !== null && o.width === c.width && o.height === c.height);
    return others.length >= 2 && others.every((o) => o.turn === others[0].turn) ? others[0].turn! : 0;
  });
}

// How a file already says to turn it, as ffmpeg counts it (the other way round from ours).
async function saidTurn(file: string): Promise<number> {
  const { stdout } = await run(config.ffprobe, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream_side_data=rotation", "-of", "csv=p=0", file]);
  return Number(stdout.trim().split(/[\n,]/).find((x) => x.trim())) || 0;
}

// The same file, marked with a turn: sound and picture are copied as they are.
export async function turned(file: string, out: string, turn: Turn) {
  const already = await saidTurn(file);
  const degrees = (((already - turn) % 360) + 360) % 360;
  await run(config.ffmpeg, ["-v", "error", "-y", "-display_rotation:v:0", String(degrees), "-i", file, "-map", "0:v:0", "-map", "0:a?", "-c", "copy", "-movflags", "+faststart", out]);
  return out;
}

// Turns clips where they stand: their files, their size, their note of it. Their sheets are to be
// made again by whoever had them.
export async function turnClips(clips: Clip[], turns: Turn[], dir: string) {
  await Promise.all(
    clips.map(async (clip, i) => {
      const turn = turns[i];
      if (!turn) return;
      const name = `${clip.id}-${Date.now().toString(36)}`;
      const file = await turned(clip.file, `${dir}/${name}.mp4`, turn);
      clip.preview = clip.preview === clip.file ? file : await turned(clip.preview, `${dir}/${name}.preview.mp4`, turn);
      clip.file = file;
      if (turn !== 180) [clip.width, clip.height] = [clip.height, clip.width];
      clip.turn = (((clip.turn ?? 0) + turn) % 360) as Turn;
    }),
  );
}

type Point = { x: number; y: number };
// Where a point of the picture is once the picture is turned.
export const turnedPoint = (p: Point, turn: Turn): Point => (turn === 90 ? { x: 1 - p.y, y: p.x } : turn === 180 ? { x: 1 - p.x, y: 1 - p.y } : turn === 270 ? { x: p.y, y: 1 - p.x } : p);

export const turnsNow = (clips: Clip[]): Record<string, number> => Object.fromEntries(clips.flatMap((c) => (c.turn ? [[c.id, c.turn]] : [])));

// A plan made when some clips were still on their side, brought to the footage as it is now: the
// same shots, looking at the same people. `moved`: the clips it had never seen upright.
export function followTurns(plan: EditPlan, clips: Clip[]): { plan: EditPlan; moved: string[] } {
  const was = plan.turned ?? {};
  const by = new Map<string, Turn>(clips.map((c) => [c.id, ((((c.turn ?? 0) - (was[c.id] ?? 0)) % 360) + 360) % 360 as Turn]));
  const moved = [...by].filter(([id, turn]) => turn && plan.segments.some((s) => s.clip === id)).map(([id]) => id);
  if (![...by.values()].some(Boolean)) return { plan, moved };
  const point = <T extends { clip: string; focus: Point }>(x: T): T => ({ ...x, focus: turnedPoint(x.focus, by.get(x.clip) ?? 0) });
  return { plan: { ...plan, segments: plan.segments.map(point), overlays: plan.overlays.map(point), motion: plan.motion.map((m) => ({ ...m, people: m.people.map(point) })), turned: turnsNow(clips) }, moved };
}
