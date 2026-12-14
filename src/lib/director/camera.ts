// Opening the camera. Safari only asks again for the camera from a tap once it has been refused,
// and an iPhone shows one permission question at a time: so the camera is asked for in the tap
// itself, before anything else, and the camera screen that tap opens picks up the answer.

export type Facing = "user" | "environment";
export type Opened = { stream: MediaStream } | { error: string };

export const videoFor = (facing: Facing): MediaTrackConstraints => ({ facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } });
// The sound as a camera records it: no call-style processing, which thins the voice and, on an
// iPhone, turns the director's own voice down to the earpiece.
export const SOUND: MediaTrackConstraints = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };

// Safari's audio session (iPhone): recording and playing at once, so the director's voice isn't
// pushed down to the earpiece while the microphone is open.
type AudioSession = { type: string };
export const audioSession = () => (typeof navigator !== "undefined" ? (navigator as Navigator & { audioSession?: AudioSession }).audioSession : undefined);

const nameOf = (e: unknown) => (e instanceof Error || e instanceof DOMException ? e.name : "Error");
export const stopAll = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());

// The camera with the microphone; without it when the microphone can't start (an iPhone's sound
// can fail on its own); with no wishes at all when the camera can't meet them.
function request(facing: Facing): Promise<Opened> {
  if (!navigator.mediaDevices?.getUserMedia) return Promise.resolve({ error: "NotSupportedError" });
  try {
    const session = audioSession();
    if (session) session.type = "play-and-record";
  } catch {}
  // Called at once, in the tap: everything after it may run later.
  return navigator.mediaDevices.getUserMedia({ video: videoFor(facing), audio: SOUND }).then(
    (stream) => ({ stream }),
    async () => {
      try {
        return { stream: await navigator.mediaDevices.getUserMedia({ video: videoFor(facing), audio: false }) };
      } catch (e) {
        if (nameOf(e) !== "OverconstrainedError") return { error: nameOf(e) };
        try {
          return { stream: await navigator.mediaDevices.getUserMedia({ video: true, audio: false }) };
        } catch (again) {
          return { error: nameOf(again) };
        }
      }
    },
  );
}

let asked: { facing: Facing; result: Promise<Opened> } | null = null;

// From a tap, first thing: asks for the camera now, for the camera screen about to open.
export function askCamera(facing: Facing) {
  if (asked) void asked.result.then((r) => "stream" in r && stopAll(r.stream));
  const result = request(facing);
  asked = { facing, result };
  // Not picked up (no camera screen came): the camera light goes off.
  setTimeout(() => {
    if (asked?.result !== result) return;
    asked = null;
    void result.then((r) => "stream" in r && stopAll(r.stream));
  }, 20_000);
}

// The camera screen's camera: the one asked for in the tap that opened it, or a new request.
export function cameraFor(facing: Facing): Promise<Opened> {
  const mine = asked;
  asked = null;
  if (mine?.facing === facing) return mine.result;
  if (mine) void mine.result.then((r) => "stream" in r && stopAll(r.stream));
  return request(facing);
}

// Where this device keeps its camera settings, for the steps to allow it.
export type Where = "ios" | "ios-app" | "ios-other" | "mac-safari" | "android" | "computer";
export function whereAmI(): Where {
  if (typeof navigator === "undefined") return "computer";
  const ua = navigator.userAgent;
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (apple) {
    const home = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (home) return "ios-app";
    return /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? "ios-other" : "ios";
  }
  if (/Android/.test(ua)) return "android";
  if (/Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua)) return "mac-safari";
  return "computer";
}
