// Looks at a take, in the browser, on the person's own device: the clip is never sent anywhere
// to be checked. A handful of frames are read from it and measured: is a face there and how
// big, how much room is above the head, how bright and how hard the light is, where it comes
// from, and how much the picture jumps from one frame to the next.

import type { Measures } from "./types";
import type { Spec } from "./grammar";
import { seenOver, type Flow, type Reads } from "./recognize";
import { eyes, handsModel, readBody, readHands, readThings, thingsModel } from "./vision";

export type Look = {
  measures: Measures;
  // A small picture of the take, and a larger one with where the face was found (fractions).
  thumb: string | null;
  frame: string | null;
  face: { x: number; y: number; w: number; h: number } | null;
};

export type Box = { x: number; y: number; w: number; h: number };
type Detector = { detect: (image: HTMLCanvasElement) => { detections: { boundingBox?: { originX: number; originY: number; width: number; height: number } }[] } };

// The face detector's files are served by the app itself (public/vendor/mediapipe). Loaded
// once, the first time a take is checked; a device that can't run it gets the other checks.
let loading: Promise<Detector | null> | null = null;
export function faceDetector(): Promise<Detector | null> {
  loading ??= (async () => {
    try {
      const vision = await import("@mediapipe/tasks-vision");
      const files = await vision.FilesetResolver.forVisionTasks("/vendor/mediapipe");
      return (await vision.FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: "/vendor/mediapipe/face.tflite", delegate: "CPU" }, runningMode: "IMAGE", minDetectionConfidence: 0.5 })) as unknown as Detector;
    } catch {
      return null;
    }
  })();
  return loading;
}

const once = (target: EventTarget, name: string, ms: number) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`No "${name}" in time.`)), ms);
    target.addEventListener(name, () => (clearTimeout(timer), resolve()), { once: true });
    target.addEventListener("error", () => (clearTimeout(timer), reject(new Error("The clip can't be read."))), { once: true });
  });

async function seek(video: HTMLVideoElement, time: number) {
  const done = once(video, "seeked", 6000);
  video.currentTime = Math.max(0, Math.min(time, Math.max(0, video.duration - 0.05)));
  await done;
  // One paint later the frame is really there to draw.
  await new Promise((r) => requestAnimationFrame(() => r(null)));
}

// The part of a video frame that is the picture: all of it, or the crop the live camera keeps.
export type Crop = { x: number; y: number; w: number; h: number };
const whole = (video: HTMLVideoElement): Crop => ({ x: 0, y: 0, w: video.videoWidth, h: video.videoHeight });

export type Grey = { data: Uint8Array; w: number; h: number };

// The frame (or its crop) as shades of grey, at a small size.
export function grey(video: HTMLVideoElement, canvas: HTMLCanvasElement, width: number, crop: Crop = whole(video)): Grey {
  const w = width;
  const h = Math.max(2, Math.round((width * crop.h) / Math.max(1, crop.w)));
  // Resized only when the size changes: each resize drops the canvas's memory and makes a new
  // one, and ten times a second that runs an iPhone out of memory (Safari then reloads the page).
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(video, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
  const rgba = context.getImageData(0, 0, w, h).data;
  const data = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < data.length; i++, p += 4) data[i] = (rgba[p] * 54 + rgba[p + 1] * 183 + rgba[p + 2] * 19) >> 8;
  return { data, w, h };
}

// The biggest face in a picture, in fractions of it; null when there is none.
export function findFace(detector: Detector, canvas: HTMLCanvasElement): Box | null {
  const found = detector.detect(canvas).detections.map((d) => d.boundingBox).filter((b): b is NonNullable<typeof b> => !!b);
  const biggest = found.sort((p, q) => q.width * q.height - p.width * p.height)[0];
  return biggest ? { x: biggest.originX / canvas.width, y: biggest.originY / canvas.height, w: biggest.width / canvas.width, h: biggest.height / canvas.height } : null;
}

// The light of one frame: over the face when there is one, over the whole frame otherwise.
// How bright (0-255), how hard (the spread), which side it comes from, how much is blown out.
export function frameLight(first: Grey, face: Box | null): { light: number; contrast: number; side: number; blown: number } {
  const region = face ? { x0: Math.floor(face.x * first.w), x1: Math.ceil((face.x + face.w) * first.w), y0: Math.floor(face.y * first.h), y1: Math.ceil((face.y + face.h) * first.h) } : { x0: 0, x1: first.w, y0: 0, y1: first.h };
  const mid = (region.x0 + region.x1) / 2;
  let sum = 0;
  let squares = 0;
  let n = 0;
  let left = 0;
  let leftN = 0;
  let right = 0;
  let rightN = 0;
  for (let y = Math.max(0, region.y0); y < Math.min(first.h, region.y1); y++) {
    for (let x = Math.max(0, region.x0); x < Math.min(first.w, region.x1); x++) {
      const v = first.data[y * first.w + x];
      sum += v;
      squares += v * v;
      n++;
      if (x < mid) {
        left += v;
        leftN++;
      } else {
        right += v;
        rightN++;
      }
    }
  }
  const mean = sum / Math.max(1, n);
  const l = left / Math.max(1, leftN);
  const r = right / Math.max(1, rightN);
  let blown = 0;
  for (let p = 0; p < first.data.length; p++) if (first.data[p] >= 250) blown++;
  return { light: mean, contrast: Math.sqrt(Math.max(0, squares / Math.max(1, n) - mean * mean)), side: (r - l) / Math.max(1, (r + l) / 2), blown: blown / first.data.length };
}

// How far the whole picture moved between two frames, in pixels. Only the edges of the frame
// are compared: the person is in the middle, and moves on purpose.
export function shift(a: Uint8Array, b: Uint8Array, w: number, h: number, reach = 7): [number, number] {
  const edge = Math.round(w * 0.24);
  const top = Math.round(h * 0.16);
  let best = Infinity;
  let at: [number, number] = [0, 0];
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      let sum = 0;
      let n = 0;
      for (let y = reach; y < h - reach; y += 4) {
        for (let x = reach; x < w - reach; x += 4) {
          if (x > edge && x < w - edge && y > top) continue;
          sum += Math.abs(a[y * w + x] - b[(y + dy) * w + x + dx]);
          n++;
        }
      }
      // A tie goes to the smaller move.
      const score = sum / Math.max(1, n) + (Math.abs(dx) + Math.abs(dy)) * 0.02;
      if (score < best) {
        best = score;
        at = [dx, dy];
      }
    }
  }
  return at;
}

// How far one part of the picture moved between two frames, looked for around a guess.
function partShift(a: Uint8Array, b: Uint8Array, w: number, h: number, part: { x0: number; x1: number; y0: number; y1: number }, guess: [number, number], reach: number): [number, number] {
  let best = Infinity;
  let at: [number, number] = guess;
  const x0 = Math.max(Math.round(part.x0 * w), reach + Math.abs(guess[0]));
  const x1 = Math.min(Math.round(part.x1 * w), w - reach - Math.abs(guess[0]) - 1);
  const y0 = Math.max(Math.round(part.y0 * h), reach + Math.abs(guess[1]));
  const y1 = Math.min(Math.round(part.y1 * h), h - reach - Math.abs(guess[1]) - 1);
  if (x1 <= x0 || y1 <= y0) return guess;
  for (let dy = guess[1] - reach; dy <= guess[1] + reach; dy++) {
    for (let dx = guess[0] - reach; dx <= guess[0] + reach; dx++) {
      let sum = 0;
      let n = 0;
      for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3, n++) sum += Math.abs(a[y * w + x] - b[(y + dy) * w + x + dx]);
      const score = sum / Math.max(1, n) + (Math.abs(dx - guess[0]) + Math.abs(dy - guess[1])) * 0.02;
      if (score < best) {
        best = score;
        at = [dx, dy];
      }
    }
  }
  return at;
}

// The picture's motion between two frames some time apart: how far it travelled across, and how
// much it grew (the four edges moving apart: the camera moved in) or shrank (it moved back).
// `guess`: the travel already known from the frame-to-frame shifts in between.
export function flowOf(a: Grey, b: Grey, guess: [number, number] = [0, 0]): Flow {
  const { w, h } = a;
  if (b.w !== w || b.h !== h) return { dx: 0, dy: 0, scale: 1 };
  const g: [number, number] = [Math.max(-20, Math.min(20, Math.round(guess[0]))), Math.max(-20, Math.min(20, Math.round(guess[1])))];
  const left = partShift(a.data, b.data, w, h, { x0: 0.03, x1: 0.3, y0: 0.12, y1: 0.88 }, g, 9);
  const right = partShift(a.data, b.data, w, h, { x0: 0.7, x1: 0.97, y0: 0.12, y1: 0.88 }, g, 9);
  const top = partShift(a.data, b.data, w, h, { x0: 0.12, x1: 0.88, y0: 0.03, y1: 0.24 }, g, 9);
  const bottom = partShift(a.data, b.data, w, h, { x0: 0.12, x1: 0.88, y0: 0.76, y1: 0.97 }, g, 9);
  const sx = 1 + (right[0] - left[0]) / (0.67 * w);
  const sy = 1 + (bottom[1] - top[1]) / (0.73 * h);
  return { dx: (left[0] + right[0] + top[0] + bottom[0]) / 4 / w, dy: (left[1] + right[1] + top[1] + bottom[1]) / 4 / h, scale: (sx + sy) / 2 };
}

const median = (values: number[]) => {
  const sorted = [...values].sort((x, y) => x - y);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
};

// A clip filmed with the camera app: `spec` is the script's shot it was filmed for, `needs` the
// models the film's script calls for (hands, things), read on the same frames.
export async function lookAt(file: File, spec?: Spec, needs: { hands?: boolean; things?: boolean } = {}): Promise<Look> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  try {
    await once(video, "loadedmetadata", 20_000);
    if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration <= 0) throw new Error("The clip can't be read.");
    // Some phones draw nothing from a video until it has been asked to play once.
    await video.play().then(
      () => video.pause(),
      () => {},
    );
    const detector = await faceDetector();
    const [models, hands, things] = spec ? await Promise.all([eyes(), needs.hands ? handsModel() : null, needs.things ? thingsModel() : null]) : [null, null, null];
    const reads: Reads[] = [];
    const seconds = video.duration;
    const small = document.createElement("canvas");
    const large = document.createElement("canvas");
    const moments = Array.from({ length: 8 }, (_, i) => seconds * (0.08 + (0.84 * i) / 7));
    const faces: Box[] = [];
    const lights: number[] = [];
    const contrasts: number[] = [];
    const sides: number[] = [];
    const blowns: number[] = [];
    const moves: [number, number][] = [];
    let thumb: string | null = null;
    let frame: string | null = null;
    let shownFace: Box | null = null;

    for (let i = 0; i < moments.length; i++) {
      await seek(video, moments[i]);
      const first = grey(video, small, 240);
      // The face, on a larger copy of the same frame.
      large.width = 360;
      large.height = Math.round((360 * video.videoHeight) / video.videoWidth);
      large.getContext("2d")!.drawImage(video, 0, 0, large.width, large.height);
      const face = detector ? findFace(detector, large) : null;
      if (face) faces.push(face);
      // What the shot is: the body, the hands, the things in it.
      if (spec) {
        const r: Reads = { ...(detector ? { face } : {}) };
        try {
          if (models?.pose) r.body = readBody(models.pose, large);
          if (hands) r.hands = readHands(hands, large);
          if (things) r.things = readThings(things, large);
        } catch {}
        reads.push(r);
      }

      const lit = frameLight(first, face);
      lights.push(lit.light);
      contrasts.push(lit.contrast);
      sides.push(lit.side);
      blowns.push(lit.blown);

      if (i === Math.floor(moments.length / 2) || (!frame && face)) {
        frame = large.toDataURL("image/jpeg", 0.72);
        shownFace = face;
        const tiny = document.createElement("canvas");
        tiny.width = 150;
        tiny.height = Math.round((150 * large.height) / large.width);
        tiny.getContext("2d")!.drawImage(large, 0, 0, tiny.width, tiny.height);
        thumb = tiny.toDataURL("image/jpeg", 0.6);
      }

      // The same frame a tenth of a second later: how far did the picture jump?
      if (moments[i] + 0.1 < seconds - 0.05) {
        await seek(video, moments[i] + 0.1);
        const second = grey(video, small, 240);
        moves.push(shift(first.data, second.data, first.w, first.h));
      }
    }

    // A steady pan moves the same way every time: only what varies around it is shake. The
    // single wildest jump is left out (a cut, a bump on the table).
    const mx = moves.reduce((t, m) => t + m[0], 0) / Math.max(1, moves.length);
    const my = moves.reduce((t, m) => t + m[1], 0) / Math.max(1, moves.length);
    const spread = moves.map((m) => Math.hypot(m[0] - mx, m[1] - my)).sort((x, y) => x - y);
    const kept = spread.length > 3 ? spread.slice(0, -1) : spread;
    const shake = kept.length ? Math.sqrt(kept.reduce((t, v) => t + v * v, 0) / kept.length) / 240 : 0;

    // The detector frames the features, brow to chin: the whole head is about a third taller,
    // most of it hair above the box.
    const heights = faces.map((f) => f.h * 1.35);
    const rooms = faces.map((f) => f.y - f.h * 0.33).sort((x, y) => x - y);
    return {
      measures: {
        seconds,
        width: video.videoWidth,
        height: video.videoHeight,
        faceSeen: faces.length / moments.length,
        faceHeight: faces.length ? median(heights) : null,
        // The tightest moments count: text sits above the head for the whole clip.
        headroom: rooms.length ? rooms[Math.floor(rooms.length * 0.25)] : null,
        light: median(lights),
        blown: median(blowns),
        contrast: median(contrasts),
        side: median(sides),
        shake,
        noFaceCheck: !detector,
        ...(spec && reads.length ? { seen: seenOver(reads, spec, false) } : {}),
      },
      thumb,
      frame,
      face: shownFace,
    };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
