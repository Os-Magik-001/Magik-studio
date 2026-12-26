// Another start for an approved video, for its trial reel (trial_openings): the same video from a
// later moment ("start"), or with a strong moment shown first and then the whole video ("moment").
// Nothing is added and nothing is judged here: a person picked the place in the app. The cut is
// moved to the quietest instant around it, so no word loses its first or last letter.

import { mkdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { config, db } from "./config.ts";
import { fairOrder, lastStartedIn } from "./agency.ts";
import { run } from "./exec.ts";
import { BT709, download, fitUnder, probe } from "./media.ts";

const log = (id: string | null, msg: string) => console.log(`${new Date().toISOString()} ${id ? `[${id.slice(0, 8)}] ` : ""}${msg}`);

export type OpeningRow = { id: string; video_id: string; version_id: string; kind: string; from_s: number; to_s: number | null; attempts: number; agency_id: string };

// How far the cut may move to fall between two words, in seconds.
const REACH = 0.3;
// The shortest reel Instagram takes.
const SHORTEST = 3;

// ---------------------------------------------------------------- queue

export async function claimOpening(): Promise<OpeningRow | null> {
  const { data: waiting } = await db.from("trial_openings").select("id, attempts, agency_id, created_at").eq("status", "queued").order("created_at").limit(200);
  const [queued] = fairOrder(waiting ?? [], new Map(), await lastStartedIn("trial_openings"));
  if (!queued) return null;
  const { data } = await db
    .from("trial_openings")
    .update({ status: "running", started_at: new Date().toISOString(), attempts: queued.attempts + 1, error: null })
    .eq("id", queued.id)
    .eq("status", "queued")
    .select("id, video_id, version_id, kind, from_s, to_s, attempts, agency_id")
    .maybeSingle();
  return data;
}

// A start takes seconds: one left running for ten minutes means the engine stopped.
export async function recoverStaleOpenings() {
  const cutoff = new Date(Date.now() - 10 * 60_000).toISOString();
  const { data } = await db.from("trial_openings").select("id, attempts").eq("status", "running").lt("started_at", cutoff);
  for (const r of data ?? []) {
    await db
      .from("trial_openings")
      .update(r.attempts >= 3 ? { status: "failed", error: "The engine stopped while making this start.", finished_at: new Date().toISOString() } : { status: "queued" })
      .eq("id", r.id)
      .eq("status", "running");
  }
}

// ---------------------------------------------------------------- the cut

// The quietest instant within REACH of `at`, the nearer one when several are as quiet. `samples`:
// the sound around it, mono, `rate` a second, the first sample at `from`.
export function quietest(samples: Int16Array, rate: number, from: number, at: number): number {
  const window = Math.round(rate * 0.03);
  const step = Math.max(1, Math.round(rate * 0.005));
  let best = { at, cost: Infinity };
  for (let i = 0; i + window <= samples.length; i += step) {
    const middle = from + (i + window / 2) / rate;
    const away = Math.abs(middle - at);
    if (away > REACH) continue;
    let sum = 0;
    for (let j = i; j < i + window; j++) sum += samples[j] * samples[j];
    const db = 10 * Math.log10(sum / window / 32768 ** 2 + 1e-9);
    // Going the whole way has to buy 8 dB.
    const cost = Math.max(db, -55) + (away / REACH) * 8;
    if (cost < best.cost) best = { at: middle, cost };
  }
  return best.at;
}

async function between(file: string, at: number, dir: string, hasAudio: boolean, duration: number) {
  if (!hasAudio || at <= 0.05 || at >= duration - 0.05) return at;
  const from = Math.max(0, at - REACH - 0.05);
  const raw = path.join(dir, `around-${Math.round(at * 1000)}.pcm`);
  await run(config.ffmpeg, ["-v", "error", "-y", "-ss", String(from), "-t", String(2 * REACH + 0.1), "-i", file, "-vn", "-ac", "1", "-ar", "16000", "-f", "s16le", raw]);
  const bytes = await readFile(raw);
  return quietest(new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2)), 16_000, from, at);
}

export async function makeOpening(file: string, out: string, o: { kind: string; from: number; to: number | null }, dir: string) {
  const p = await probe(file);
  if (!p.hasVideo) throw new Error("The video can't be read.");
  const from = await between(file, Math.min(o.from, p.duration), dir, p.hasAudio, p.duration);
  const moment = o.kind === "moment";
  const to = moment ? await between(file, Math.min(o.to ?? from + 2.5, p.duration), dir, p.hasAudio, p.duration) : p.duration;
  if (to - from < (moment ? 0.8 : SHORTEST)) throw new Error("Too close to the end of the video.");
  // Edges of the sound rounded off for a few milliseconds, so a cut never clicks.
  const piece = (n: number, a: number, b: number, last: boolean) => [
    `[0:v]trim=start=${a.toFixed(3)}:end=${b.toFixed(3)},setpts=PTS-STARTPTS[v${n}]`,
    ...(p.hasAudio ? [`[0:a]atrim=start=${a.toFixed(3)}:end=${b.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.012${last ? "" : `,afade=t=out:st=${Math.max(0, b - a - 0.02).toFixed(3)}:d=0.02`}[a${n}]`] : []),
  ];
  const pieces = moment ? [...piece(0, from, to, false), ...piece(1, 0, p.duration, true)] : piece(0, from, p.duration, true);
  const count = moment ? 2 : 1;
  const joined = Array.from({ length: count }, (_, n) => `[v${n}]${p.hasAudio ? `[a${n}]` : ""}`).join("");
  const graph = [...pieces, `${joined}concat=n=${count}:v=1:a=${p.hasAudio ? 1 : 0}[v]${p.hasAudio ? "[a]" : ""}`].join(";");
  await run(config.ffmpeg, [
    "-v", "error", "-y", "-i", file, "-filter_complex", graph, "-map", "[v]", ...(p.hasAudio ? ["-map", "[a]"] : []),
    "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-maxrate", "20M", "-bufsize", "40M", "-pix_fmt", "yuv420p", ...BT709,
    ...(p.hasAudio ? ["-c:a", "aac", "-b:a", "192k", "-ar", "48000"] : []), "-movflags", "+faststart", out,
  ]);
  const made = await probe(out);
  const wanted = moment ? to - from + p.duration : p.duration - from;
  if (Math.abs(made.duration - wanted) > 0.25) throw new Error(`The start came out at ${made.duration.toFixed(2)} s instead of ${wanted.toFixed(2)} s.`);
  return { from, to: moment ? to : null, seconds: made.duration };
}

// ---------------------------------------------------------------- one job

export async function runOpening(row: OpeningRow) {
  const dir = path.join(config.workDir, `opening-${row.id}`);
  try {
    const { data: version, error } = await db.from("versions").select("storage_path").eq("id", row.version_id).single();
    if (error || !version) throw new Error("The version is gone.");
    await mkdir(dir, { recursive: true });
    const source = path.join(dir, "source.mp4");
    await download("versions", version.storage_path, source);
    let made = path.join(dir, "start.mp4");
    const cut = await makeOpening(source, made, { kind: row.kind, from: Number(row.from_s), to: row.to_s === null ? null : Number(row.to_s) }, dir);
    if ((await stat(made)).size > config.uploadBytes) made = await fitUnder(made, path.join(dir, "small.mp4"), config.uploadBytes);
    // Beside the version, so it goes when the video goes.
    const storagePath = `${row.video_id}/trials/${row.id}.mp4`;
    const { error: sent } = await db.storage.from("versions").upload(storagePath, await readFile(made), { contentType: "video/mp4", upsert: true });
    if (sent) throw new Error(`Upload failed: ${sent.message}`);
    // `status` guards a start removed in the app meanwhile: its file goes too.
    const { data: saved } = await db
      .from("trial_openings")
      .update({ status: "ready", storage_path: storagePath, seconds: Math.round(cut.seconds * 100) / 100, finished_at: new Date().toISOString() })
      .eq("id", row.id)
      .select("id");
    if (!saved?.length) await db.storage.from("versions").remove([storagePath]);
    log(row.id, `start made: ${row.kind} at ${cut.from.toFixed(2)} s, ${cut.seconds.toFixed(1)} s long`);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log(row.id, `start failed (attempt ${row.attempts}): ${message}`);
    // A bad connection gets another go; the rest is the same the second time.
    const again = row.attempts < 3 && /download|upload|fetch|network|timeout/i.test(message);
    await db.from("trial_openings").update(again ? { status: "queued" } : { status: "failed", error: message.slice(0, 300), finished_at: new Date().toISOString() }).eq("id", row.id);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
