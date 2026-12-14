// The director's ears, on the device: how loud the voice is right now, and a small sound-only
// recording of each take, so what was said can be checked against the script afterwards. And
// its sense of balance: how far the phone leans off level, or tips up or down (its motion
// sensors; a computer has none).

export type Ear = {
  // The level right now, in dBFS (-90 silence, 0 the loudest), and whether it just peaked.
  level: () => { db: number; clipped: boolean };
  resume: () => void;
  close: () => void;
};

export function listen(stream: MediaStream): Ear | null {
  const track = stream.getAudioTracks()[0];
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!track || !Context) return null;
  try {
    const context = new Context();
    const source = context.createMediaStreamSource(new MediaStream([track]));
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(analyser);
    const buffer = new Float32Array(analyser.fftSize);
    void context.resume().catch(() => {});
    return {
      level: () => {
        analyser.getFloatTimeDomainData(buffer);
        let sum = 0;
        let peak = 0;
        for (const v of buffer) {
          sum += v * v;
          peak = Math.max(peak, Math.abs(v));
        }
        const rms = Math.sqrt(sum / buffer.length);
        return { db: rms > 0 ? Math.max(-90, 20 * Math.log10(rms)) : -90, clipped: peak > 0.98 };
      },
      resume: () => void context.resume().catch(() => {}),
      close: () => void context.close().catch(() => {}),
    };
  } catch {
    return null;
  }
}

// A sound-only recording beside the video's: small enough to send for the script check.
const AUDIO_TYPES = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
export function recordSound(stream: MediaStream): { stop: () => Promise<Blob | null> } | null {
  const track = stream.getAudioTracks()[0];
  if (!track || typeof MediaRecorder === "undefined") return null;
  const type = AUDIO_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  try {
    const recorder = new MediaRecorder(new MediaStream([track]), { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 48_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.start(500);
    return {
      stop: () =>
        new Promise((resolve) => {
          if (recorder.state === "inactive") return resolve(chunks.length ? new Blob(chunks, { type: recorder.mimeType || type || "audio/webm" }) : null);
          recorder.onstop = () => resolve(chunks.length ? new Blob(chunks, { type: recorder.mimeType || type || "audio/webm" }) : null);
          recorder.stop();
        }),
    };
  } catch {
    return null;
  }
}

// The phone's balance. iPhones ask first, and only from a tap of its own: an iPhone shows one
// permission question at a time, so askToSense() is called from a tap after the camera's
// question (the set checklist's Ready), never from the tap that opens the camera.
let gravity: { x: number; y: number; z: number } | null = null;
let watching = false;
let asked = false;
const ios = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);
const motion = () => (typeof window === "undefined" ? undefined : (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent);

// Whether this page still has to ask for the phone's level from a tap (an iPhone, not asked yet).
export const senseNeedsTap = () => !asked && !!motion()?.requestPermission;

export async function askToSense(fromTap = true) {
  const Motion = motion();
  if (fromTap && !asked && Motion?.requestPermission) {
    asked = true;
    await Motion.requestPermission().catch(() => "denied");
  }
  if (watching || typeof window === "undefined") return;
  watching = true;
  window.addEventListener("devicemotion", (e) => {
    const g = e.accelerationIncludingGravity;
    if (g?.x == null || g.y == null || g.z == null) return;
    // iPhones report gravity the other way round from Android phones.
    const s = ios() ? -1 : 1;
    gravity = { x: g.x * s, y: g.y * s, z: g.z * s };
  });
}

// How far the phone leans off level (in the picture's own orientation) and tips toward the floor
// or the ceiling, in degrees; and where the back camera points (its elevation: 0 level, -90
// straight down at the floor, 90 at the ceiling; the selfie camera's is the opposite). Null
// without motion sensors.
export function balance(): { lean: number; tip: number; pitch: number } | null {
  if (!gravity) return null;
  const angle = (screen.orientation?.angle ?? 0) * (Math.PI / 180);
  // Gravity in the screen's frame, whichever way the phone is turned.
  const x = gravity.x * Math.cos(angle) + gravity.y * Math.sin(angle);
  const y = -gravity.x * Math.sin(angle) + gravity.y * Math.cos(angle);
  const lean = Math.abs((Math.atan2(x, y) * 180) / Math.PI);
  const tip = Math.abs((Math.atan2(gravity.z, Math.hypot(x, y)) * 180) / Math.PI);
  const size = Math.hypot(gravity.x, gravity.y, gravity.z) || 1;
  const pitch = (Math.asin(Math.max(-1, Math.min(1, -gravity.z / size))) * 180) / Math.PI;
  return { lean: lean > 90 ? 180 - lean : lean, tip, pitch };
}
