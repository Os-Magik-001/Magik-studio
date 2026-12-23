// The notes written on a version, frame by frame: the frame each one points at, with whatever was
// drawn on it, so the editor sees what the person who wrote it was looking at.

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { config } from "./config.ts";
import { run } from "./exec.ts";
import { download, probe } from "./media.ts";

export type PinnedNote = { timecodeMs: number | null; body: string; drawing?: unknown };
export type NoteFrame = { label: string; file: string };

const LONG = 768;
const MOST = 12;

const strokesOf = (drawing: unknown): [number, number][][] => {
  const strokes = (drawing as { strokes?: unknown } | null)?.strokes;
  return Array.isArray(strokes) ? strokes.filter((s): s is [number, number][] => Array.isArray(s) && s.length > 1) : [];
};

// `video`: a local copy of the version. Notes on the same frame share one picture, unless
// something is drawn on it.
export async function noteFrames(video: string, notes: PinnedNote[], dir: string): Promise<NoteFrame[]> {
  const { duration } = await probe(video);
  const out: NoteFrame[] = [];
  const seen = new Set<string>();
  for (const n of notes) {
    if (n.timecodeMs === null || out.length >= MOST) continue;
    const at = Math.min(Math.max(0, n.timecodeMs / 1000), Math.max(0, duration - 0.05));
    const strokes = strokesOf(n.drawing);
    const key = at.toFixed(2);
    if (!strokes.length && seen.has(key)) continue;
    seen.add(key);
    const file = path.join(dir, `note-${out.length + 1}.jpg`);
    await run(config.ffmpeg, ["-v", "error", "-y", "-ss", at.toFixed(3), "-i", video, "-frames:v", "1", "-vf", `scale='if(gt(iw,ih),${LONG},-2)':'if(gt(iw,ih),-2,${LONG})'`, "-q:v", "3", file]);
    if (strokes.length) {
      const image = await loadImage(await readFile(file));
      const canvas = createCanvas(image.width, image.height);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0);
      ctx.lineCap = ctx.lineJoin = "round";
      // A dark edge under the line, so it shows on any picture.
      for (const [width, color] of [[9, "rgba(0,0,0,0.65)"], [5, "#FF2D55"]] as const) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        for (const s of strokes) {
          ctx.beginPath();
          s.forEach(([x, y], i) => (i ? ctx.lineTo(x * image.width, y * image.height) : ctx.moveTo(x * image.width, y * image.height)));
          ctx.stroke();
        }
      }
      await writeFile(file, await canvas.encode("jpeg", 88));
    }
    out.push({ label: `The frame at ${at.toFixed(2)}s, about: "${n.body.slice(0, 300)}"${strokes.length ? " (the pink line was drawn on it by hand, to show what the note is about)" : ""}`, file });
  }
  return out;
}

// The frames of the notes left on a version, or none when its file can't be read.
export async function framesOfNotes(storagePath: string, notes: PinnedNote[], dir: string, warn: (msg: string) => void): Promise<NoteFrame[]> {
  if (!notes.some((n) => n.timecodeMs !== null)) return [];
  try {
    const file = path.join(dir, "previous.mp4");
    await download("versions", storagePath, file);
    return await noteFrames(file, notes, dir);
  } catch (err) {
    warn(`the frames of the notes are missing: ${err instanceof Error ? err.message : err}`);
    return [];
  }
}
