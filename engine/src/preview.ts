// What the editor needs to walk through a version without loading all of it: a sheet of small
// frames for the timeline, the sound's peaks, and a clean copy of the picture (no text or
// graphics on it) that any cover can be made from. Saved with the version (versions.preview).

import { spawn } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { config, db } from "./config.ts";
import { run } from "./exec.ts";
import { BT709, fitUnder, probe } from "./media.ts";
import { FPS } from "./plan.ts";
import type { Json } from "../../src/lib/database.types.ts";

export type Preview = {
  fps: number;
  duration: number;
  strip: { path: string; cols: number; count: number; every: number; w: number; h: number } | null;
  peaks: number[];
  clean: string | null;
  // The fonts and colors this version was drawn in, written with the version itself.
  look?: Json;
};

const COLS = 20;
const STRIP_H = 120;

// Two frames a second, at most 160 in all: frame i shows the middle of its slot.
export async function makeStrip(file: string, out: string) {
  const { duration, width, height } = await probe(file);
  const count = Math.max(1, Math.min(160, Math.ceil(duration * 2)));
  const every = duration / count;
  const cols = Math.min(COLS, count);
  const w = Math.max(2, Math.round((STRIP_H * width) / height / 2) * 2);
  await run(config.ffmpeg, [
    "-v", "error", "-y", "-i", file, "-an",
    "-vf", `trim=start=${(every / 2).toFixed(4)},setpts=PTS-STARTPTS,fps=${(1 / every).toFixed(6)}:round=up,tpad=stop_mode=clone:stop=3,trim=end_frame=${count},scale=${w}:${STRIP_H}:flags=bicubic+accurate_rnd,tile=${cols}x${Math.ceil(count / cols)}`,
    "-frames:v", "1", "-q:v", "5", out,
  ]);
  return { cols, count, every, w, h: STRIP_H };
}

// The loudest moment of each twentieth of a second, 0 to 100 against the video's own peak.
export async function soundPeaks(file: string, seconds: number): Promise<number[]> {
  const RATE = 8000;
  const per = Math.max(RATE / 20, Math.ceil((seconds * RATE) / 3000));
  const pcm = await new Promise<Buffer>((resolve, reject) => {
    const child = spawn(config.ffmpeg, ["-v", "error", "-i", file, "-vn", "-ac", "1", "-ar", String(RATE), "-f", "s16le", "-"], { stdio: ["ignore", "pipe", "ignore"] });
    const parts: Buffer[] = [];
    child.stdout.on("data", (d) => parts.push(d));
    child.on("error", reject);
    child.on("close", () => resolve(Buffer.concat(parts)));
  });
  const samples = Math.floor(pcm.length / 2);
  const peaks: number[] = [];
  for (let i = 0; i < samples; i += per) {
    let top = 0;
    for (let k = i; k < Math.min(samples, i + per); k += 2) top = Math.max(top, Math.abs(pcm.readInt16LE(k * 2)));
    peaks.push(top);
  }
  const max = Math.max(...peaks, 1);
  // Nothing louder than a whisper: silence, not noise blown up to full height.
  return max < 200 ? [] : peaks.map((p) => Math.round((p / max) * 100));
}

const upload = async (at: string, file: string, contentType: string) => {
  const { error } = await db.storage.from("versions").upload(at, await readFile(file), { contentType, upsert: true });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return at;
};

// `picture`: the cut before its text and graphics, when the engine made it.
export async function savePreview(video: { id: string }, versionId: string, file: string, picture: string | null, dir: string): Promise<Preview> {
  const { duration, hasAudio } = await probe(file);
  const strip = path.join(dir, "strip.jpg");
  const sheet = await makeStrip(file, strip);
  const at = `${video.id}/preview/${versionId}`;
  let clean: string | null = null;
  if (picture) {
    // A keyframe every half second, so a frame comes out of it quickly.
    let copy = path.join(dir, "clean.mp4");
    await run(config.ffmpeg, ["-v", "error", "-y", "-i", picture, "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-g", "15", "-pix_fmt", "yuv420p", ...BT709, "-movflags", "+faststart", copy]);
    if ((await stat(copy)).size > config.uploadBytes) copy = await fitUnder(copy, path.join(dir, "clean-fit.mp4"), config.uploadBytes);
    clean = await upload(`${at}-clean.mp4`, copy, "video/mp4");
  }
  const { data: row } = await db.from("versions").select("preview").eq("id", versionId).maybeSingle();
  const look = (row?.preview as Preview | null)?.look;
  const preview: Preview = {
    fps: FPS,
    duration,
    strip: { path: await upload(`${at}-strip.jpg`, strip, "image/jpeg"), ...sheet },
    peaks: hasAudio ? await soundPeaks(file, duration) : [],
    clean,
    ...(look ? { look } : {}),
  };
  const { error } = await db.from("versions").update({ preview }).eq("id", versionId);
  if (error) throw new Error(error.message);
  await dropOldCopies(video.id, versionId);
  return preview;
}

// Only the newest version keeps its clean copy: they are as heavy as the video.
async function dropOldCopies(videoId: string, keep: string) {
  const { data } = await db.from("versions").select("id, preview").eq("video_id", videoId).neq("id", keep).not("preview", "is", null);
  for (const v of data ?? []) {
    const p = v.preview as Preview | null;
    if (!p?.clean) continue;
    await db.storage.from("versions").remove([p.clean]);
    await db.from("versions").update({ preview: { ...p, clean: null } }).eq("id", v.id);
  }
}
