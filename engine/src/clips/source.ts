// Mass clipping: the footage of a project, on this machine. A Drive file, a file of the footage
// bucket, or a video online that the studio has the right to use. What is fetched stays in the
// engine's cache, so changing a clip later doesn't fetch it again; if it was dropped meanwhile,
// it is.

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readdir, rename, rm, stat, utimes } from "node:fs/promises";
import path from "node:path";
import { config } from "../config.ts";
import { driveLongCopy, makeRoom } from "../drive.ts";
import { run } from "../exec.ts";
import { download } from "../media.ts";

export type SourceRow = { kind: string; drive_file_id: string | null; url: string | null; storage_path: string | null };

// Longer than this, it is several recordings: give them one by one.
export const LONGEST = 5 * 3600;

const touched = async (file: string) => {
  if (!(await stat(file).catch(() => null))) return null;
  const now = new Date();
  await utimes(file, now, now);
  return file;
};

export async function fetchSource(row: SourceRow, onProgress: (fraction: number) => void = () => {}): Promise<{ file: string; name: string }> {
  if (row.kind === "drive" && row.drive_file_id) return driveLongCopy(row.drive_file_id, onProgress);
  await mkdir(config.cacheDir, { recursive: true });
  if (row.kind === "storage" && row.storage_path) {
    const file = path.join(config.cacheDir, `long-${short(row.storage_path)}.mp4`);
    if (!(await touched(file))) {
      await download("footage", row.storage_path, `${file}.partial.mp4`);
      await rename(`${file}.partial.mp4`, file);
    }
    return { file, name: path.basename(row.storage_path) };
  }
  if (row.kind === "link" && row.url) return fetchLink(row.url, onProgress);
  throw new Error("This footage can't be found.");
}

const short = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 24);

// Only the sites people publish long videos on: the engine runs on the studio's own network, and
// a link typed in the app must never make it open anything else there.
const SITES = ["youtube.com", "youtu.be", "vimeo.com", "twitch.tv", "kick.com", "loom.com"];
export function onlineVideo(link: string): string | null {
  try {
    const url = new URL(link);
    const host = url.hostname.toLowerCase().replace(/^(www|m|music|player)\./, "");
    return url.protocol === "https:" && !url.username && !url.port && SITES.includes(host) ? url.href : null;
  } catch {
    return null;
  }
}

async function fetchLink(link: string, onProgress: (fraction: number) => void) {
  const url = onlineVideo(link);
  if (!url) throw new Error("This link can't be used. Put the video in Google Drive and paste its link.");
  const file = path.join(config.cacheDir, `long-${short(url)}.mkv`);
  const common = ["--ignore-config", "--no-playlist", "--no-warnings", "--no-exec", "--js-runtimes", "node"];
  const info = await run(config.ytdlp, [...common, "--skip-download", "--print", "%(title)s\t%(duration)s\t%(is_live)s\t%(filesize_approx)s", "-f", FORMAT, "--", url], { timeout: 120_000 }).catch((err) => {
    throw new Error(/ENOENT|could not start/i.test(String(err)) ? "Links can't be fetched on this engine yet. Put the video in Google Drive and paste its link." : reason(String(err)));
  });
  const [name, seconds, live, size] = info.stdout.trim().split("\n")[0].split("\t");
  if (live === "True") throw new Error("This video is still live. Try again once it is over.");
  if (Number(seconds) > LONGEST) throw new Error("This video is over 5 hours long. Cut it in parts and put them in Google Drive.");
  if (await touched(file)) return { file, name };
  if (!(await makeRoom((Number(size) || Number(seconds) * 1e6) * 1.3 + 3 * 1024 ** 3))) throw new Error("The engine's disk is full: there's no room for this footage.");
  const partial = `long-${short(url)}.partial`;
  try {
    await new Promise<void>((resolve, reject) => {
      const p = spawn(config.ytdlp, [...common, "--newline", "--no-part", "-f", FORMAT, "--merge-output-format", "mkv", "--ffmpeg-location", config.ffmpeg, "-o", path.join(config.cacheDir, `${partial}.%(ext)s`), "--", url], { stdio: ["ignore", "pipe", "pipe"] });
      let err = "";
      p.stderr.on("data", (d) => (err = (err + d).slice(-3000)));
      p.stdout.on("data", (d: Buffer) => {
        const m = d.toString().match(/([\d.]+)% of/g)?.at(-1);
        if (m) onProgress(Math.min(0.99, parseFloat(m) / 100));
      });
      p.on("error", (e) => reject(e));
      p.on("close", (code) => (code === 0 ? resolve() : reject(new Error(reason(err)))));
    });
    await rename(path.join(config.cacheDir, `${partial}.mkv`), file);
  } finally {
    for (const left of (await readdir(config.cacheDir)).filter((f) => f.startsWith(partial))) await rm(path.join(config.cacheDir, left), { force: true });
  }
  return { file, name };
}

// Up to 1440p: a vertical crop of it is still sharp, and an hour stays under a few gigabytes.
const FORMAT = "bv*[height<=1440]+ba/b[height<=1440]/b";

function reason(err: string) {
  if (/private|sign in|login|members/i.test(err)) return "This video is private. Put it in Google Drive and paste its link.";
  if (/unavailable|removed|not exist|404/i.test(err)) return "This video isn't online any more.";
  if (/drm/i.test(err)) return "This video is protected. Put the original in Google Drive and paste its link.";
  return "This video can't be fetched. Put it in Google Drive and paste its link.";
}
