// The director's eyes on the live picture, on the device (nothing is sent anywhere): the face's
// mesh (where it is, where the eyes look, how the head turns and tilts, the smile and the
// eyebrows) and the body's pose (shoulders, arms). The models are served by the app itself
// (public/vendor/mediapipe) and loaded once; a device that can't run them gets the face box from
// the lighter detector, and the other checks.

import type { Box } from "./check";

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

export type BodyRead = {
  // The shoulders' slope in degrees, and whether the arms are crossed.
  shoulders: number;
  crossed: boolean;
};

type Landmark = { x: number; y: number; z?: number; visibility?: number };
type Category = { categoryName: string; score: number };
type FaceModel = { detect: (image: HTMLCanvasElement) => { faceLandmarks: Landmark[][]; faceBlendshapes?: { categories: Category[] }[] } };
type PoseModel = { detect: (image: HTMLCanvasElement) => { landmarks: Landmark[][] } };

let loading: Promise<{ face: FaceModel | null; pose: PoseModel | null }> | null = null;

export function eyes(): Promise<{ face: FaceModel | null; pose: PoseModel | null }> {
  loading ??= (async () => {
    try {
      const vision = await import("@mediapipe/tasks-vision");
      const files = await vision.FilesetResolver.forVisionTasks("/vendor/mediapipe");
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
          numPoses: 1,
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

export function readBody(model: PoseModel, canvas: HTMLCanvasElement): BodyRead | null {
  const pose = model.detect(canvas).landmarks?.[0];
  if (!pose?.length) return null;
  const seen = (i: number) => (pose[i]?.visibility ?? 1) > 0.5;
  if (!seen(11) || !seen(12)) return null;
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
  return { shoulders: Math.abs(angle), crossed };
}
