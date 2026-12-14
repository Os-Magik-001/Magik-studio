// Trains the Director's shot recognition on the studio's own footage. Needs ffmpeg and Chrome,
// and Playwright for the models (npm i --no-save playwright-core). Work happens in a folder
// outside the repo; only numbers are saved in it (src/lib/director/training/frames.json).
//
//   node scripts/director-train.mjs frames <work> <video>…   one still per shot of each video
//   node scripts/director-train.mjs sheets <work>            numbered contact sheets to label
//   (write <work>/labels.json by hand: { "<still>.jpg": { "focus": "person", "size": "ms" } })
//   node scripts/director-train.mjs read <work>              the models on every still
//   node scripts/director-train.mjs crops <work>             tighter shots cut at the neck and chest
//   node scripts/director-train.mjs save <work>              adds them to the training set
//   node --test src/lib/director/                            the scores, against the floor
//
// Sizes: ecu cu mcu ms mws ws ews, by where the frame's bottom falls on the body (the chin, the
// neck, the chest, the waist, the knees, the feet, a person small in the place). Focus: person,
// hands, object, place. Leave out stills that are graphics, blurred, or that you can't name.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const [command, work, ...rest] = process.argv.slice(2);
if (!command || !work) {
  console.log(readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(0, 16).join("\n"));
  process.exit(1);
}
const dir = (...p) => path.join(work, ...p);
const json = (file, fallback = {}) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);
const ffmpeg = (...args) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", ...args, "-y"]);
const tagOf = (file) => path.basename(file).replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9]/g, "").slice(0, 14);

async function chrome() {
  const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? "playwright-core");
  return chromium.launch({ channel: "chrome", headless: true });
}

// One still in the middle of each shot (cuts found by ffmpeg), or every 3 s when it finds none.
function frames(videos) {
  mkdirSync(dir("frames"), { recursive: true });
  for (const video of videos) {
    const duration = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video]).toString());
    const log = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", video, "-vf", "select='gt(scene,0.32)',showinfo", "-an", "-f", "null", "-"], { encoding: "utf8" }).stderr;
    const cuts = [0, ...[...log.matchAll(/pts_time:([0-9.]+)/g)].map((m) => Number(m[1])), duration];
    let picks = cuts.slice(0, -1).flatMap((a, i) => (cuts[i + 1] - a >= 0.8 ? [a + (cuts[i + 1] - a) / 2] : []));
    if (picks.length < 3) picks = Array.from({ length: Math.floor((duration - 1) / 3) }, (_, i) => 1.2 + i * 3);
    const step = Math.max(1, picks.length / 16);
    const chosen = Array.from({ length: Math.min(16, picks.length) }, (_, i) => picks[Math.floor(i * step)]);
    chosen.forEach((t, i) => ffmpeg("-ss", String(t), "-i", video, "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "3", dir("frames", `${tagOf(video)}_${String(i + 1).padStart(2, "0")}.jpg`)));
    console.log(`${path.basename(video)}: ${chosen.length} stills`);
  }
}

async function sheets() {
  mkdirSync(dir("sheets"), { recursive: true });
  const names = readdirSync(dir("frames")).filter((f) => f.endsWith(".jpg")).sort();
  const browser = await chrome();
  const page = await browser.newPage({ viewport: { width: 1240, height: 900 } });
  for (let s = 0; s * 24 < names.length; s++) {
    const cells = names.slice(s * 24, (s + 1) * 24).map((n) => `<figure><img src="data:image/jpeg;base64,${readFileSync(dir("frames", n)).toString("base64")}"><b>${n.replace(".jpg", "")}</b></figure>`).join("");
    await page.setContent(`<style>body{margin:0;background:#222;display:grid;grid-template-columns:repeat(8,150px);gap:4px;padding:4px;width:max-content}figure{margin:0;position:relative;width:150px;height:267px;background:#555;display:flex;align-items:center}img{width:150px;max-height:267px;object-fit:contain}b{position:absolute;top:2px;left:2px;background:#000c;color:#ff0;font:bold 10px sans-serif;padding:1px 3px}</style>${cells}`);
    await page.locator("body").screenshot({ path: dir("sheets", `sheet${String(s).padStart(2, "0")}.jpg`), type: "jpeg", quality: 70 });
  }
  await browser.close();
  console.log(`${names.length} stills on ${Math.ceil(names.length / 24)} sheets in ${dir("sheets")}`);
}

// The Director's own models, as the live camera runs them (360 px wide), on every still.
async function read(sub = "") {
  const folder = dir(sub, "frames");
  const names = readdirSync(folder).filter((f) => f.endsWith(".jpg")).sort();
  const html = `<!doctype html><script type="module">
import { FilesetResolver, FaceLandmarker, PoseLandmarker, HandLandmarker, ObjectDetector } from "/vision_bundle.mjs";
const files = await FilesetResolver.forVisionTasks("/m");
const opt = (p) => ({ baseOptions: { modelAssetPath: "/m/" + p, delegate: "CPU" }, runningMode: "IMAGE" });
const face = await FaceLandmarker.createFromOptions(files, { ...opt("face_landmarker.task"), numFaces: 1 });
const pose = await PoseLandmarker.createFromOptions(files, { ...opt("pose_landmarker_lite.task"), numPoses: 3 });
const hands = await HandLandmarker.createFromOptions(files, { ...opt("hand_landmarker.task"), numHands: 2 });
const things = await ObjectDetector.createFromOptions(files, { ...opt("efficientdet_lite0.tflite"), scoreThreshold: 0.3, maxResults: 6 });
window.read = async (src) => {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement("canvas"); c.width = 360; c.height = Math.round(360 * img.height / img.width);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return JSON.parse(JSON.stringify({ w: c.width, h: c.height, face: face.detect(c), pose: pose.detect(c), hands: hands.detect(c), things: things.detect(c) }));
};
window.ready = true;
</script>`;
  const { readFace, readHands, readThings } = await import(path.join(repo, "src/lib/director/vision.ts"));
  const browser = await chrome();
  const page = await browser.newPage();
  await page.route("http://train.local/**", (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname);
    if (p === "/") return route.fulfill({ body: html, contentType: "text/html" });
    if (p === "/vision_bundle.mjs") return route.fulfill({ body: readFileSync(path.join(repo, "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs")), contentType: "text/javascript" });
    if (p.startsWith("/m/")) return route.fulfill({ body: readFileSync(path.join(repo, "public/vendor/mediapipe", p.slice(3))), contentType: p.endsWith(".js") ? "text/javascript" : p.endsWith(".wasm") ? "application/wasm" : "application/octet-stream" });
    if (p.startsWith("/img/")) return route.fulfill({ body: readFileSync(path.join(folder, p.slice(5))), contentType: "image/jpeg" });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.goto("http://train.local/");
  await page.waitForFunction(() => window.ready === true, null, { timeout: 90_000 });
  const out = {};
  for (const name of names) {
    const raw = await page.evaluate((src) => window.read(src), `/img/${encodeURIComponent(name)}`);
    const canvas = { width: raw.w, height: raw.h };
    out[name] = {
      w: raw.w,
      h: raw.h,
      face: readFace({ detect: () => raw.face }, canvas)?.box ?? null,
      hands: readHands({ detect: () => raw.hands }, canvas),
      things: readThings({ detect: () => raw.things }, canvas),
      poses: (raw.pose.landmarks ?? []).map((lm) => lm.map((p) => [p.x, p.y, p.visibility ?? 1])),
    };
  }
  writeFileSync(dir(sub, "reads.json"), JSON.stringify(out));
  await browser.close();
  console.log(`${names.length} stills read`);
}

// Close-ups and medium close-ups cut from the labelled people at the neck and the mid-chest.
async function crops() {
  const reads = json(dir("reads.json"));
  const labels = json(dir("labels.json"));
  mkdirSync(dir("crops", "frames"), { recursive: true });
  const out = {};
  for (const [name, label] of Object.entries(labels)) {
    const x = reads[name];
    if (!x || label.focus !== "person" || !x.face || x.w > x.h) continue;
    const f = x.face;
    const head = f.h * 1.35;
    const top = f.y - f.h * 0.33;
    const middle = f.x + f.w / 2;
    const pose = x.poses.find((p) => p[11][2] > 0.5 && p[12][2] > 0.5 && Math.abs((p[11][0] + p[12][0]) / 2 - middle) < 0.15);
    if (!pose) continue;
    const shoulders = (pose[11][1] + pose[12][1]) / 2;
    for (const [size, from, to] of [["cu", top - head * 0.12, shoulders + head * 0.2], ["mcu", top - head * 0.3, shoulders + head * 1.15]]) {
      const h = Math.round((to - from) * x.h * (640 / x.h));
      const w = Math.round((h * 9) / 16);
      const left = Math.round(middle * 360 - w / 2);
      const y = Math.round(from * 640);
      if (w < 90 || left < 0 || left + w > 360 || y < 0 || y + h > 640) continue;
      const file = `${name.replace(".jpg", "")}-${size}.jpg`;
      ffmpeg("-i", dir("frames", name), "-vf", `crop=${w}:${h}:${left}:${y},scale=360:640`, "-q:v", "3", dir("crops", "frames", file));
      out[file] = { focus: "person", size };
    }
  }
  writeFileSync(dir("crops", "labels.json"), JSON.stringify(out));
  console.log(`${Object.keys(out).length} crops`);
  await read("crops");
}

// The labelled reads into the training set: numbers only, the stills' names replaced.
function save() {
  const file = path.join(repo, "src/lib/director/training/frames.json");
  const set = json(file, { about: "", frames: [] });
  const reads = { ...json(dir("reads.json")), ...json(dir("crops", "reads.json")) };
  const labels = { ...json(dir("labels.json")), ...json(dir("crops", "labels.json")) };
  const KEEP = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const box = (b) => b && { x: r3(b.x), y: r3(b.y), w: r3(b.w), h: r3(b.h) };
  const shoots = new Map();
  const first = 1 + Math.max(0, ...set.frames.map((f) => Number(f.id.slice(1, 3)) || 0));
  let added = 0;
  for (const [name, label] of Object.entries(labels).sort(([a], [b]) => a.localeCompare(b))) {
    const x = reads[name];
    if (!x) continue;
    const base = name.replace(/-(cu|mcu)\.jpg$/, ".jpg");
    const source = base.replace(/_\d+\.jpg$/, "");
    if (!shoots.has(source)) shoots.set(source, `s${String(first + shoots.size).padStart(2, "0")}`);
    const crop = name.match(/-(cu|mcu)\.jpg$/);
    set.frames.push({
      id: `${shoots.get(source)}-c${base.match(/_(\d+)\.jpg$/)?.[1] ?? "00"}${crop ? `-crop-${crop[1]}` : ""}`,
      focus: label.focus,
      size: label.size,
      w: x.w,
      h: x.h,
      face: box(x.face),
      poses: x.poses.map((p) => Object.fromEntries(KEEP.map((i) => [i, p[i].map(r3)]))),
      hands: x.hands ? { n: x.hands.n, box: box(x.hands.box) } : null,
      things: (x.things ?? []).map((t) => ({ label: t.label, score: r3(t.score), box: box(t.box) })),
    });
    added++;
  }
  writeFileSync(file, JSON.stringify(set));
  console.log(`${added} frames added, ${set.frames.length} in the training set. Now: node --test src/lib/director/`);
}

if (command === "frames") frames(rest);
else if (command === "sheets") await sheets();
else if (command === "read") await read();
else if (command === "crops") await crops();
else if (command === "save") save();
else console.log(`Unknown command: ${command}`);
