// The director's eyes on the live picture, on the device (nothing is sent anywhere): the face's
// mesh (where it is, where the eyes look, how the head turns and tilts, the smile and the
// eyebrows) and the body's pose (shoulders, arms). The models are served by the app itself
// (public/vendor/mediapipe) and loaded once; a device that can't run them gets the face box from
// the lighter detector, and the other checks.

import type { Box } from "./check";
import type { BodyCut, Cut, HandsSeen, Thing } from "./recognize";

export type FaceRead = {
  // Brow to chin, like the face detector's box, in fractions of the picture.
  box: Box;
  // The eye line's height in the picture (0 top, 1 bottom).
  eyes: number;
  // The head turned (yaw) and tilted (roll), in degrees.
  yaw: number;
  roll: number;
  // 1 when the eyes look right into the lens, 0 when they look away.
  gaze: number;
  smile: number;
  // Eyebrows and mouth: how much the face is moving, for the energy of the delivery.
  lift: number;
};

export type BodyRead = BodyCut & {
  // The shoulders' slope in degrees (null when they aren't both in view), and whether the arms
  // are crossed.
  shoulders: number | null;
  crossed: boolean;
};

type Landmark = { x: number; y: number; z?: number; visibility?: number };
type Category = { categoryName: string; score: number };
type FaceModel = { detect: (image: HTMLCanvasElement) => { faceLandmarks: Landmark[][]; faceBlendshapes?: { categories: Category[] }[] } };
type PoseModel = { detect: (image: HTMLCanvasElement) => { landmarks: Landmark[][] } };
type HandModel = { detect: (image: HTMLCanvasElement) => { landmarks: Landmark[][] } };
type ThingModel = { detect: (image: HTMLCanvasElement) => { detections: { boundingBox?: { originX: number; originY: number; width: number; height: number }; categories: Category[] }[] } };

let loading: Promise<{ face: FaceModel | null; pose: PoseModel | null }> | null = null;
let fileset: Promise<unknown> | null = null;
const filesOnce = async () => {
  const vision = await import("@mediapipe/tasks-vision");
  fileset ??= vision.FilesetResolver.forVisionTasks("/vendor/mediapipe");
  return { vision, files: (await fileset) as Awaited<ReturnType<typeof vision.FilesetResolver.forVisionTasks>> };
};

export function eyes(): Promise<{ face: FaceModel | null; pose: PoseModel | null }> {
  loading ??= (async () => {
    try {
      const { vision, files } = await filesOnce();
      const [face, pose] = await Promise.all([
        vision.FaceLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: "/vendor/mediapipe/face_landmarker.task", delegate: "CPU" },
          runningMode: "IMAGE",
          numFaces: 1,
          outputFaceBlendshapes: true,
        }).catch(() => null),
        vision.PoseLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: "/vendor/mediapipe/pose_landmarker_lite.task", delegate: "CPU" },
          runningMode: "IMAGE",
          // People behind the subject (a queue, a crowd) are read too, and left out: the subject
          // is the biggest one (readBody).
          numPoses: 3,
        }).catch(() => null),
      ]);
      return { face: face as unknown as FaceModel | null, pose: pose as unknown as PoseModel | null };
    } catch {
      return { face: null, pose: null };
    }
  })();
  return loading;
}

const BROWS = [70, 63, 105, 66, 107, 336, 296, 334, 293, 300];
const deg = (r: number) => (r * 180) / Math.PI;

export function readFace(model: FaceModel, canvas: HTMLCanvasElement): FaceRead | null {
  const result = model.detect(canvas);
  const mesh = result.faceLandmarks?.[0];
  if (!mesh?.length) return null;
  const w = canvas.width;
  const h = canvas.height;
  const at = (i: number) => mesh[i];
  const left = at(234);
  const right = at(454);
  const top = Math.min(...BROWS.map((i) => at(i).y));
  const chin = at(152).y;
  const x0 = Math.min(left.x, right.x);
  const box = { x: x0, y: top, w: Math.abs(right.x - left.x), h: Math.max(0.01, chin - top) };
  const e1 = at(33);
  const e2 = at(263);
  const roll = deg(Math.atan2((e2.y - e1.y) * h, (e2.x - e1.x) * w));
  const mid = (left.x + right.x) / 2;
  const half = Math.max(0.001, Math.abs(right.x - left.x) / 2);
  const yaw = deg(Math.asin(Math.max(-1, Math.min(1, (at(1).x - mid) / half))));
  const shapes = new Map((result.faceBlendshapes?.[0]?.categories ?? []).map((c) => [c.categoryName, c.score]));
  const s = (name: string) => shapes.get(name) ?? 0;
  const pair = (base: string) => (s(`${base}Left`) + s(`${base}Right`)) / 2;
  // Looking off the lens: the strongest of the four directions the eyes can go.
  const away = Math.max(pair("eyeLookIn"), pair("eyeLookOut"), pair("eyeLookUp"), pair("eyeLookDown"));
  const gaze = Math.max(0, Math.min(1, 1 - Math.max(0, away - 0.25) / 0.35 - Math.max(0, Math.abs(yaw) - 14) / 20));
  return {
    box,
    eyes: (e1.y + e2.y) / 2,
    yaw,
    roll: Math.abs(roll) > 90 ? roll - Math.sign(roll) * 180 : roll,
    gaze,
    smile: pair("mouthSmile"),
    lift: s("browInnerUp") * 0.6 + pair("browOuterUp") * 0.4 + s("jawOpen") * 0.3,
  };
}

// The hands (loaded only for a film whose script has a shot of hands) and the things in the
// picture (for a shot that names one: a cup, a laptop, a car): the same way, on the device.
let handsLoading: Promise<HandModel | null> | null = null;
export function handsModel(): Promise<HandModel | null> {
  handsLoading ??= (async () => {
    try {
      const { vision, files } = await filesOnce();
      return (await vision.HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: "/vendor/mediapipe/hand_landmarker.task", delegate: "CPU" }, runningMode: "IMAGE", numHands: 2 })) as unknown as HandModel;
    } catch {
      return null;
    }
  })();
  return handsLoading;
}
let thingsLoading: Promise<ThingModel | null> | null = null;
export function thingsModel(): Promise<ThingModel | null> {
  thingsLoading ??= (async () => {
    try {
      const { vision, files } = await filesOnce();
      return (await vision.ObjectDetector.createFromOptions(files, { baseOptions: { modelAssetPath: "/vendor/mediapipe/efficientdet_lite0.tflite", delegate: "CPU" }, runningMode: "IMAGE", scoreThreshold: 0.3, maxResults: 6 })) as unknown as ThingModel;
    } catch {
      return null;
    }
  })();
  return thingsLoading;
}

export function readHands(model: HandModel, canvas: HTMLCanvasElement): HandsSeen | null {
  const hands = model.detect(canvas).landmarks ?? [];
  const points = hands.flat().filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!points.length) return null;
  const x0 = Math.max(0, Math.min(...points.map((p) => p.x)));
  const x1 = Math.min(1, Math.max(...points.map((p) => p.x)));
  const y0 = Math.max(0, Math.min(...points.map((p) => p.y)));
  const y1 = Math.min(1, Math.max(...points.map((p) => p.y)));
  return { n: hands.length, box: { x: x0, y: y0, w: Math.max(0.01, x1 - x0), h: Math.max(0.01, y1 - y0) } };
}

export function readThings(model: ThingModel, canvas: HTMLCanvasElement): Thing[] {
  return (model.detect(canvas).detections ?? [])
    .map((d) => {
      const b = d.boundingBox;
      const c = d.categories?.[0];
      return b && c ? { label: c.categoryName, score: c.score, box: { x: b.originX / canvas.width, y: b.originY / canvas.height, w: b.width / canvas.width, h: b.height / canvas.height } } : null;
    })
    .filter((t): t is Thing => !!t);
}

// The subject among the people read: the one whose shoulders are widest (the nearest), or the
// tallest when no shoulders are in view.
function subjectOf(poses: Landmark[][]): Landmark[] | null {
  let best: Landmark[] | null = null;
  let size = 0;
  for (const pose of poses) {
    if (!pose?.length) continue;
    const vis = (i: number) => (pose[i]?.visibility ?? 1) > 0.5;
    const ys = pose.filter((p) => (p.visibility ?? 1) > 0.5).map((p) => p.y);
    const s = vis(11) && vis(12) ? Math.abs(pose[11].x - pose[12].x) * 3 : ys.length ? (Math.max(...ys) - Math.min(...ys)) * 0.5 : 0;
    if (s > size) {
      size = s;
      best = pose;
    }
  }
  return best;
}

// How tall the head is in the picture (a share of its height), and where its top is, from the
// body alone: when the face is too small, turned away or hidden for the face model. Measured on
// real shoots where both read (src/lib/director/training): the shoulders are 1.36 heads wide, the
// nose sits 0.72 head above the shoulders' line, the ears 0.56 head apart, and the nose 0.57 head
// below the top of the head. The middle of the three, so one odd pose doesn't decide.
export function headFromPose(pose: Landmark[], ratio: number): { h: number; top: number } | null {
  const seen = (i: number) => (pose[i]?.visibility ?? 1) > 0.5;
  const across = (a: number, b: number) => Math.hypot((pose[a].x - pose[b].x) * ratio, pose[a].y - pose[b].y);
  const guesses: number[] = [];
  if (seen(11) && seen(12)) guesses.push(across(11, 12) / 1.36);
  if (seen(0) && seen(11) && seen(12)) guesses.push(((pose[11].y + pose[12].y) / 2 - pose[0].y) / 0.72);
  if (seen(7) && seen(8)) guesses.push(across(7, 8) / 0.56);
  const sorted = guesses.filter((g) => g > 0.01).sort((a, b) => a - b);
  if (!sorted.length || !seen(0)) return null;
  const h = sorted.length === 2 ? (sorted[0] + sorted[1]) / 2 : sorted[Math.floor(sorted.length / 2)];
  return { h, top: pose[0].y - 0.57 * h };
}

export function readBody(model: PoseModel, canvas: HTMLCanvasElement): BodyRead | null {
  const pose = subjectOf(model.detect(canvas).landmarks ?? []);
  if (!pose?.length) return null;
  const seen = (i: number) => (pose[i]?.visibility ?? 1) > 0.5;
  const inside = (i: number) => (pose[i]?.visibility ?? 1) > 0.65 && pose[i].y >= 0 && pose[i].y <= 1 && pose[i].x >= -0.02 && pose[i].x <= 1.02;
  // Each part counts only where a body can have it: the model also draws legs it can't see,
  // folded up inside the picture, when the frame cuts at the waist.
  const at = (ids: number[]) => {
    const ys = ids.filter(inside).map((i) => pose[i].y);
    return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : null;
  };
  const head = at([0, 2, 5]);
  const shoulderY = at([11, 12]);
  const hipsAt = at([23, 24]);
  const hips = hipsAt !== null && (shoulderY === null || hipsAt > shoulderY + 0.06) ? hipsAt : null;
  const torso = hips !== null && shoulderY !== null ? hips - shoulderY : null;
  const kneesAt = at([25, 26]);
  const knees = kneesAt !== null && hips !== null && kneesAt >= hips + (torso !== null ? torso * 0.6 : 0.08) ? kneesAt : null;
  const anklesAt = at([27, 28]);
  const ankles = anklesAt !== null && knees !== null && hips !== null && anklesAt >= knees + (knees - hips) * 0.5 ? anklesAt : null;
  const elbowsAt = at([13, 14]);
  const elbows = elbowsAt !== null && shoulderY !== null && elbowsAt > shoulderY + 0.04 ? elbowsAt : null;
  const cut: Cut | null = ankles !== null ? "ankles" : knees !== null ? "knees" : hips !== null ? "hips" : elbows !== null ? "elbows" : shoulderY !== null ? "shoulders" : head !== null ? "head" : null;
  if (!cut) return null;
  // How tall the person stands in the picture: the top of the head (above the eyes by about the
  // eyes-to-shoulders distance) to the lowest part still in it.
  const lowest = ankles ?? knees ?? hips ?? elbows ?? shoulderY ?? head ?? 0;
  const eyeY = Math.min(head ?? lowest, lowest);
  const top = shoulderY !== null ? eyeY - Math.max(0, shoulderY - eyeY) * 0.9 : eyeY;
  // Without the head in view, the person's size in the picture is unknown: counted as large.
  const span = head === null ? 1 : Math.max(0, Math.min(1, lowest) - Math.max(0, top));
  // A head with nothing under it: the pose model drawing a person in a pattern or a crowd.
  if ((cut === "head" || cut === "shoulders") && span < 0.05) return null;
  const sized = headFromPose(pose, canvas.width / canvas.height);
  if (!seen(11) || !seen(12)) return { cut, span, head: sized, shoulders: null, crossed: false };
  const w = canvas.width;
  const h = canvas.height;
  const [ls, rs] = [pose[11], pose[12]];
  let angle = deg(Math.atan2((ls.y - rs.y) * h, (ls.x - rs.x) * w));
  if (Math.abs(angle) > 90) angle -= Math.sign(angle) * 180;
  // Crossed arms: each wrist on the other side of the body, at chest height.
  const center = (ls.x + rs.x) / 2;
  const chestTop = Math.min(ls.y, rs.y);
  const chestBottom = chestTop + Math.abs(ls.x - rs.x) * (w / h) * 1.3;
  const [lw, rw] = [pose[15], pose[16]];
  const chest = (p: Landmark) => p.y > chestTop && p.y < chestBottom;
  const sideOf = (p: Landmark) => Math.sign(p.x - center);
  const crossed = seen(15) && seen(16) && chest(lw) && chest(rw) && sideOf(lw) === Math.sign(rs.x - center) && sideOf(rw) === Math.sign(ls.x - center);
  // Shoulders steeply off level: someone lying back or bent over (in a barber's chair, over a
  // table), where the body's proportions no longer give the head's size.
  return { cut, span, head: Math.abs(angle) > 25 ? null : sized, shoulders: Math.abs(angle), crossed };
}
