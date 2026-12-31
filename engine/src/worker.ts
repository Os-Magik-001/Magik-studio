// Magik OS edit engine: claims queued edit jobs, has Claude plan the cut from the
// footage, renders it with ffmpeg and hands it to the editor for draft check.
//
//   node src/worker.ts          run forever, polling for jobs
//   node src/worker.ts --once   process at most one job, then exit

import { mkdir } from "node:fs/promises";
import os from "node:os";
import { config, db } from "./config.ts";
import { runFor } from "./agency.ts";
import { fetchClientPictures } from "./client-pictures.ts";
import { claim, log, processJob, recoverStale } from "./job.ts";
import { claimLibrarySync, recoverStaleLibraries, registerBuiltins, syncLibrary } from "./libraries.ts";
import { claimReference, recoverStaleReferences, runReference } from "./references.ts";
import { claimClip, claimProject, deliverClips, editWaiting, recoverStaleClips, runClip, runProject, tidyClips, type Step } from "./clips/job.ts";
import { claimThumbnails, recoverStaleThumbnails, runThumbnails } from "./thumbnails.ts";
import { claimResearch, recoverStaleResearch, runResearch } from "./research.ts";
import { transcriptionAvailable } from "./transcribe.ts";
import { claimOpening, recoverStaleOpenings, runOpening } from "./trial-openings.ts";

const once = process.argv.includes("--once");
const worker = `${os.hostname()}:${process.pid}`;
let stopping = false;
let current: string | null = null;
let currentResearch: string | null = null;
let currentReference: string | null = null;
let currentThumbnails: string | null = null;
let currentLibrary: string | null = null;
let currentOpening: string | null = null;
let currentClip: string | null = null;
// The clip projects being worked on: one fetching, one being chosen, one being listened to.
const currentProjects = new Set<string>();

// ---------------------------------------------------------------- loop

// A restart (an update, a reboot) shouldn't strand the job in progress: put it
// back in the queue so the next worker picks it up, then exit.
async function shutdown() {
  if (stopping) return;
  stopping = true;
  if (current) {
    await db.from("edit_jobs").update({ status: "queued", progress: null }).eq("id", current).eq("status", "running");
    log(current, "requeued: the engine is stopping");
  }
  if (currentThumbnails) {
    await db.from("thumbnail_jobs").update({ status: "queued", progress: null }).eq("id", currentThumbnails).eq("status", "running");
    log(currentThumbnails, "covers requeued: the engine is stopping");
  }
  if (currentOpening) {
    await db.from("trial_openings").update({ status: "queued" }).eq("id", currentOpening).eq("status", "running");
    log(currentOpening, "trial start requeued: the engine is stopping");
  }
  for (const id of currentProjects) {
    await db.from("clip_projects").update({ status: "waiting" }).eq("id", id).eq("status", "working").in("step", ["fetch", "listen", "choose"]);
    log(id, "clips requeued: the engine is stopping");
  }
  if (currentClip) {
    await db.from("clips").update({ status: "queued" }).eq("id", currentClip).eq("status", "making");
    log(currentClip, "clip requeued: the engine is stopping");
  }
  if (currentResearch) {
    await db.from("trend_reports").update({ status: "queued", progress: null }).eq("id", currentResearch).eq("status", "running");
    log(currentResearch, "research requeued: the engine is stopping");
  }
  if (currentReference) {
    await db.from("reference_videos").update({ status: "queued", progress: null }).eq("id", currentReference).eq("status", "running");
    log(currentReference, "reference requeued: the engine is stopping");
  }
  if (currentLibrary) {
    await db.from("sound_libraries").update({ status: "queued", progress: null }).eq("id", currentLibrary).eq("status", "running");
    log(currentLibrary, "library sync requeued: the engine is stopping");
  }
  log(null, "stopped");
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

log(null, `edit engine ${worker} started (model ${config.model}, transcription ${(await transcriptionAvailable()) ? "on" : "off"})`);
await mkdir(config.workDir, { recursive: true });
await recoverStale();
await recoverStaleResearch();
await recoverStaleReferences();
await recoverStaleThumbnails();
await recoverStaleLibraries().catch((err) => log(null, `library recovery failed: ${err.message}`));
// The app's Sound page lists the libraries this engine ships with.
await registerBuiltins().catch((err) => log(null, `couldn't list the built-in sound libraries: ${err.message}`));
await recoverStaleClips().catch((err) => log(null, `clip recovery failed: ${err.message}`));
let lastRecovery = Date.now();

// The clients' profile pictures, beside the queue.
async function pictures() {
  while (!stopping) {
    await fetchClientPictures().catch((err) => log(null, `client pictures: ${err.message}`));
    await new Promise((r) => setTimeout(r, config.pollMs));
  }
}
if (!once) void pictures();

// The other starts of a trial reel, beside the queue too: a few seconds each, and the person who
// asked is looking at the screen (or the trial has an hour to go out at).
async function openings() {
  let checked = 0;
  while (!stopping) {
    if (Date.now() - checked > 10 * 60_000) {
      await recoverStaleOpenings().catch((err) => log(null, `trial starts: ${err.message}`));
      checked = Date.now();
    }
    const opening = await claimOpening().catch(() => null);
    if (opening) {
      currentOpening = opening.id;
      await runFor(opening.agency_id, { videoId: opening.video_id }, () => runOpening(opening)).catch((err) => log(opening.id, `trial start: ${err.message}`));
      currentOpening = null;
      if (once) return;
      continue;
    }
    if (once) return;
    await new Promise((r) => setTimeout(r, config.pollMs));
  }
}
if (once) await openings();
else void openings();

// One step of a clip project, whoever's turn it is. False when there is nothing waiting there.
async function clipStep(step: Step) {
  const project = await claimProject(step).catch((err) => (log(null, `clips: the queue can't be read (${step}): ${err instanceof Error ? err.message : err}`), null));
  if (!project) return false;
  log(project.id, `claimed a clip project (${step})`);
  currentProjects.add(project.id);
  await runFor(project.agency_id, { clientId: project.client_id }, () => runProject(project, editWaiting)).catch((err) => log(project.id, `clips: ${err.message}`));
  currentProjects.delete(project.id);
  return true;
}

// Mass clipping, beside the queue: bringing the footage in, choosing the moments and sending the
// kept clips only use the network. Listening and rendering wait their turn below.
async function clipSide(work: () => Promise<boolean>) {
  while (!stopping) {
    const did = await work().catch((err) => (log(null, `clips: ${err.message}`), false));
    if (once && !did) return;
    if (!did) await new Promise((r) => setTimeout(r, config.pollMs));
  }
}
if (once) {
  await clipSide(() => clipStep("fetch"));
  await clipSide(() => clipStep("choose"));
  await clipSide(deliverClips);
} else {
  void clipSide(() => clipStep("fetch"));
  void clipSide(() => clipStep("choose"));
  void clipSide(deliverClips);
}
let lastTidy = 0;

while (!stopping) {
  if (!once && Date.now() - lastTidy > 6 * 3600_000) {
    lastTidy = Date.now();
    await tidyClips().catch((err) => log(null, `clips clean-up: ${err.message}`));
  }
  if (Date.now() - lastRecovery > 10 * 60_000) {
    await recoverStale();
    await recoverStaleResearch();
    await recoverStaleReferences();
    await recoverStaleThumbnails();
    await recoverStaleClips().catch((err) => log(null, `clip recovery failed: ${err.message}`));
    lastRecovery = Date.now();
  }
  const job = await claim();
  if (job) {
    log(job.id, `claimed ${job.source} job for video ${job.video_id.slice(0, 8)} (attempt ${job.attempts})`);
    current = job.id;
    // For the job's agency: its skills and sound sets, its name, its usage.
    await (job.agency_id ? runFor(job.agency_id, { videoId: job.video_id }, () => processJob(job)) : processJob(job));
    current = null;
    if (once) break;
    continue;
  }
  // Covers take a minute and someone is often waiting for them: right after the edits.
  const thumbnails = await claimThumbnails().catch(() => null);
  if (thumbnails) {
    log(thumbnails.id, `claimed covers for video ${thumbnails.video_id.slice(0, 8)}`);
    currentThumbnails = thumbnails.id;
    await runFor(thumbnails.agency_id, { videoId: thumbnails.video_id }, () => runThumbnails(thumbnails));
    currentThumbnails = null;
    if (once) break;
    continue;
  }
  // Then the references the studio added (a minute or two each), then research.
  const reference = await claimReference().catch(() => null);
  if (reference) {
    log(reference.id, `claimed a ${reference.platform} reference for client ${reference.client_id.slice(0, 8)}`);
    currentReference = reference.id;
    await runFor(reference.agency_id, { clientId: reference.client_id, videoId: reference.video_id }, () => runReference(reference));
    currentReference = null;
    if (once) break;
    continue;
  }
  const research = await claimResearch();
  if (research) {
    log(research.id, `claimed trend research for client ${research.client_id.slice(0, 8)}`);
    currentResearch = research.id;
    await runFor(research.agency_id, { clientId: research.client_id }, () => runResearch(research));
    currentResearch = null;
    if (once) break;
    continue;
  }
  // Mass clipping: hours of footage and dozens of clips, so one piece at a time and after
  // everything else. A new project is listened to before the clips of another are finished.
  if (await clipStep("listen")) {
    if (once) break;
    continue;
  }
  const clip = await claimClip().catch((err) => (log(null, `clips: the queue can't be read: ${err instanceof Error ? err.message : err}`), null));
  if (clip) {
    currentClip = clip.id;
    await runFor(clip.agency_id, {}, () => runClip(clip));
    currentClip = null;
    if (once) break;
    continue;
  }
  // Drive sound libraries sync last: measuring a big folder takes a while.
  const library = await claimLibrarySync().catch(() => null);
  if (library) {
    log(library.id, `syncing the sound library ${library.name}`);
    currentLibrary = library.id;
    await syncLibrary(library);
    currentLibrary = null;
    if (once) break;
    continue;
  }
  if (once) {
    log(null, "no queued jobs");
    break;
  }
  await new Promise((r) => setTimeout(r, config.pollMs));
}
log(null, "stopped");
