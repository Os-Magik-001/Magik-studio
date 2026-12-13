"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, CircleAlert, Eye, Mic, Ruler, Square, Sun, SwitchCamera, Volume2, VolumeX, X } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { faceDetector, findFace, frameLight, grey, shift, type Crop, type Grey, type Look } from "@/lib/director/check";
import { advise, measuresOf, speakingOf, type Advice, type Box, type Sample } from "@/lib/director/coach";
import { TEXT_ROOM } from "@/lib/director/judge";
import { eyes, readBody, readFace } from "@/lib/director/vision";
import { askToSense, balance, listen, recordSound, type Ear } from "@/lib/director/ear";
import { scriptMatch, spoken, wordsOf } from "@/lib/director/pro";
import { VOICES, chooseVoice, chosenVoice, hush, type VoiceId } from "@/lib/director/voice";
import type { Aspect, Shot } from "@/lib/director/types";

// The director on set, through the phone's or the computer's camera, full screen like a camera
// app. About ten times a second it reads the picture on the device (nothing is sent anywhere):
// the light on the face, the framing and the eye line, the phone's level, where the eyes look,
// the smile and the body; and the microphone. It says one thing to fix at a time; when the shot
// is right it counts down and films. A line said on camera is prompted near the lens, and the
// take stops by itself once the line is said. Afterwards the take's sound is turned into text
// and checked against the script, and the review comes up over the camera.

type Phase = "starting" | "watching" | "countdown" | "recording" | "hearing" | "failed";

const RATIO: Record<Aspect, number> = { "9:16": 9 / 16, "1:1": 1, "16:9": 16 / 9 };
const TYPES = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const TICK = 100;
const COUNT_FROM = 3;

function cropFor(width: number, height: number, aspect: Aspect): Crop {
  const ratio = RATIO[aspect];
  if (width / height > ratio) {
    const w = Math.round(height * ratio);
    return { x: Math.round((width - w) / 2), y: 0, w, h: height };
  }
  const h = Math.round(width / ratio);
  return { x: 0, y: Math.round((height - h) / 2), w: width, h };
}

const isPhone = () => typeof window !== "undefined" && (/iPhone|iPad|Android/i.test(navigator.userAgent) || window.matchMedia("(pointer: coarse)").matches);
export const canFilmLive = () => typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof window.MediaRecorder !== "undefined";

// The language the lines are written in, for the speech-to-text.
const linesLang = (text: string, fallback: "en" | "fr") =>
  /[àâçéèêëîïôûùüœ]|(?<!\p{L})(le|la|les|et|est|une|des|on|nous|vous|je|tu|pas|pour|avec|ici)(?!\p{L})/iu.test(text) ? "fr" : /(?<!\p{L})(the|and|is|you|we|our|with|for)(?!\p{L})/iu.test(text) ? "en" : fallback;

type Light = "good" | "warn" | "bad" | "off";

export function LiveCamera({
  shot,
  index,
  total,
  aspect,
  holdUntil,
  sound,
  onSound,
  onSay,
  onRecordStart,
  onTake,
  onClose,
  onShot,
  report,
}: {
  shot: Shot;
  index: number;
  total: number;
  aspect: Aspect;
  holdUntil: number;
  sound: boolean;
  onSound: (on: boolean) => void;
  onSay: (text: string) => void;
  onRecordStart: () => void;
  onTake: (file: File, look: Look) => void;
  onClose: () => void;
  // The shot before or after this one.
  onShot?: (step: -1 | 1) => void;
  // The review of the take just filmed, shown over the camera.
  report?: ReactNode;
}) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<Phase>("starting");
  const [problem, setProblem] = useState<string | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">(shot.camera === "front" ? "user" : "environment");
  const [auto, setAuto] = useState(true);
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [face, setFace] = useState<Box | null>(null);
  const [count, setCount] = useState(COUNT_FROM);
  const [elapsed, setElapsed] = useState(0);
  const [mirrored, setMirrored] = useState(facing === "user");
  const [lights, setLights] = useState<{ light: Light; frame: Light; level: Light; eyes: Light; voice: Light; lean: number | null }>({ light: "off", frame: "off", level: "off", eyes: "off", voice: "off", lean: null });
  // The camera only opens in the browser (after Start), so the saved choice can be read at once.
  const [voiceId, setVoiceId] = useState<VoiceId>(chosenVoice);
  const [voiceMenu, setVoiceMenu] = useState(false);

  const live = useRef({
    samples: [] as Sample[],
    taken: [] as Sample[],
    last: null as Grey | null,
    lastFace: null as Box | null,
    tick: 0,
    detector: null as Awaited<ReturnType<typeof faceDetector>>,
    models: null as Awaited<ReturnType<typeof eyes>> | null,
    ear: null as Ear | null,
    sound: null as ReturnType<typeof recordSound>,
    crop: null as Crop | null,
    phase: "starting" as Phase,
    adviceKey: "",
    keySince: 0,
    shownKey: "",
    notReadySince: 0,
    spokenKey: "",
    spokenAt: 0,
    readySince: 0,
    recorder: null as MediaRecorder | null,
    chunks: [] as Blob[],
    startedAt: 0,
    snapshot: null as { frame: string; thumb: string; face: Box | null } | null,
    auto: true,
    holdUntil: 0,
    // A take's review is on screen: no countdown, no advice, until it is dismissed.
    paused: false,
    shot,
    t,
  });
  const handlers = useRef({ onSay, onRecordStart, onTake });
  useEffect(() => {
    handlers.current = { onSay, onRecordStart, onTake };
    live.current.auto = auto;
    live.current.holdUntil = holdUntil;
    live.current.paused = !!report;
    live.current.t = t;
  });

  const setStage = useCallback((next: Phase) => {
    live.current.phase = next;
    setPhase(next);
  }, []);

  // A new shot: start watching afresh, on the camera this shot asks for.
  const [shotId, setShotId] = useState(shot.id);
  if (shotId !== shot.id) {
    setShotId(shot.id);
    setAdvice(null);
    if (isPhone()) setFacing(shot.camera === "front" ? "user" : "environment");
  }
  useEffect(() => {
    const l = live.current;
    l.shot = shot;
    l.samples = [];
    l.adviceKey = "";
    l.shownKey = "";
    l.spokenKey = "";
    l.readySince = 0;
  }, [shot]);

  // The camera and the microphone; the models that read the face and the body; the phone's level.
  useEffect(() => {
    let cancelled = false;
    const open = async () => {
      setStage("starting");
      setProblem(null);
      stream.current?.getTracks().forEach((track) => track.stop());
      live.current.ear?.close();
      live.current.ear = null;
      const videoWanted: MediaTrackConstraints = { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
      let got: MediaStream | null = null;
      try {
        got = await navigator.mediaDevices.getUserMedia({ video: videoWanted, audio: { echoCancellation: true, noiseSuppression: true } });
      } catch {
        try {
          got = await navigator.mediaDevices.getUserMedia({ video: videoWanted, audio: false });
        } catch (e) {
          if (cancelled) return;
          const name = e instanceof DOMException ? e.name : "";
          const tt = live.current.t;
          setProblem(
            name === "NotAllowedError"
              ? tt("The camera isn't allowed. Allow it in your browser's settings for this site, then try again.", "La caméra n'est pas autorisée. Autorisez-la dans les réglages de votre navigateur pour ce site, puis réessayez.")
              : name === "NotFoundError"
                ? tt("No camera found on this device.", "Aucune caméra trouvée sur cet appareil.")
                : tt("The camera couldn't start. Close other apps using it, then try again.", "La caméra n'a pas pu démarrer. Fermez les autres apps qui l'utilisent, puis réessayez."),
          );
          setStage("failed");
          return;
        }
      }
      if (cancelled) return got.getTracks().forEach((track) => track.stop());
      stream.current = got;
      const settings = got.getVideoTracks()[0]?.getSettings();
      setMirrored(settings?.facingMode ? settings.facingMode === "user" : !isPhone() || facing === "user");
      const el = video.current!;
      el.srcObject = got;
      await el.play().catch(() => {});
      live.current.ear = listen(got);
      live.current.models ??= await eyes();
      if (!live.current.models.face) live.current.detector ??= await faceDetector();
      if (!cancelled) setStage("watching");
    };
    void open();
    return () => {
      cancelled = true;
    };
  }, [facing, setStage]);

  useEffect(() => void askToSense(), []);

  useEffect(
    () => () => {
      const l = live.current;
      if (l.recorder && l.recorder.state !== "inactive") {
        l.recorder.ondataavailable = null;
        l.recorder.onstop = null;
        l.recorder.stop();
      }
      l.ear?.close();
      stream.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  // The screen stays on while filming, and the page under the camera doesn't scroll.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      void lock?.release().catch(() => {});
      document.body.style.overflow = overflow;
    };
  }, []);

  // What was said, from the take's sound, against the script.
  const hear = useCallback(async (blob: Blob | null, taken: Sample[]) => {
    const l = live.current;
    const lines = l.shot.lines?.trim();
    if (!lines || !blob || blob.size < 2000) return null;
    const lang = linesLang(lines, l.t.lang);
    const answer = await fetch(`/api/director/hear?lang=${lang}`, { method: "POST", headers: { "content-type": blob.type || "audio/webm" }, body: blob, signal: AbortSignal.timeout(20_000) })
      .then((r) => (r.ok ? (r.json() as Promise<{ text: string }>) : null))
      .catch(() => null);
    if (!answer) return null;
    const match = scriptMatch(lines, answer.text);
    const talk = speakingOf(taken).filter(Boolean).length * (TICK / 1000);
    const said = wordsOf(answer.text).length;
    return { heard: answer.text, ...match, wordsPerSecond: talk > 0.6 && said ? said / talk : null };
  }, []);

  const record = useCallback(() => {
    const l = live.current;
    const el = video.current;
    if (!el || !stream.current || l.phase === "recording") return;
    l.ear?.resume();
    const crop = l.crop ?? cropFor(el.videoWidth, el.videoHeight, aspect);
    const exact = Math.abs(el.videoWidth / el.videoHeight - RATIO[aspect]) < 0.02;
    let source: MediaStream = stream.current;
    let stopCopy = () => {};
    if (!exact) {
      const copy = document.createElement("canvas");
      const scale = Math.min(1, 1920 / Math.max(crop.w, crop.h));
      copy.width = Math.round((crop.w * scale) / 2) * 2;
      copy.height = Math.round((crop.h * scale) / 2) * 2;
      const context = copy.getContext("2d")!;
      let frame = 0;
      const draw = () => {
        context.drawImage(el, crop.x, crop.y, crop.w, crop.h, 0, 0, copy.width, copy.height);
        frame = requestAnimationFrame(draw);
      };
      draw();
      stopCopy = () => cancelAnimationFrame(frame);
      source = new MediaStream([...copy.captureStream(30).getVideoTracks(), ...stream.current.getAudioTracks()]);
    }
    const type = TYPES.find((tp) => MediaRecorder.isTypeSupported(tp));
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(source, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 8_000_000 });
    } catch {
      stopCopy();
      setProblem(l.t("This browser can't film here. Use the camera app instead.", "Ce navigateur ne peut pas filmer ici. Utilisez plutôt l'app Appareil photo."));
      return;
    }
    hush();
    l.recorder = recorder;
    l.chunks = [];
    l.taken = [];
    l.snapshot = null;
    l.startedAt = performance.now();
    l.sound = l.shot.lines ? recordSound(stream.current) : null;
    recorder.ondataavailable = (e) => e.data.size && l.chunks.push(e.data);
    recorder.onstop = async () => {
      stopCopy();
      const seconds = (performance.now() - l.startedAt) / 1000;
      const mime = recorder.mimeType || type || "video/mp4";
      const file = new File([new Blob(l.chunks, { type: mime })], `take.${mime.includes("webm") ? "webm" : "mp4"}`, { type: mime.split(";")[0] });
      const out = exact ? { width: el.videoWidth, height: el.videoHeight } : { width: crop.w, height: crop.h };
      const taken = l.taken;
      const measures = measuresOf(taken, { seconds, ...out, noFaceCheck: !l.models?.face && !l.detector });
      l.recorder = null;
      l.readySince = 0;
      const sound = l.sound;
      l.sound = null;
      if (sound) {
        setStage("hearing");
        const speech = await hear(await sound.stop(), taken);
        if (measures.pro) measures.pro = { ...measures.pro, speech };
      }
      setStage("watching");
      handlers.current.onTake(file, { measures, thumb: l.snapshot?.thumb ?? null, frame: l.snapshot?.frame ?? null, face: l.snapshot?.face ?? null });
    };
    recorder.start(250);
    setElapsed(0);
    setStage("recording");
    handlers.current.onRecordStart();
  }, [aspect, hear, setStage]);

  const stop = useCallback(() => {
    const recorder = live.current.recorder;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }, []);

  // The watching loop.
  const running = phase !== "starting" && phase !== "failed";
  useEffect(() => {
    if (!running) return;
    const small = document.createElement("canvas");
    const large = document.createElement("canvas");
    let countdown: ReturnType<typeof setTimeout> | null = null;
    let lastLights = "";
    const timer = setInterval(() => {
      const l = live.current;
      const el = video.current;
      if (!el || el.readyState < 2 || !el.videoWidth) return;
      if (l.phase === "hearing") return;
      const now = performance.now();
      l.crop = cropFor(el.videoWidth, el.videoHeight, aspect);
      const g = grey(el, small, 240, l.crop);
      const move = l.last && l.last.w === g.w && l.last.h === g.h ? shift(l.last.data, g.data, g.w, g.h) : null;
      l.last = g;
      const tick = l.tick++;
      // The face, five times a second; the body, twice and a half.
      let found: Box | null | undefined;
      let mesh: ReturnType<typeof readFace> | undefined;
      let body: ReturnType<typeof readBody> | undefined;
      if ((l.models?.face || l.detector) && tick % 2 === 0) {
        large.width = 360;
        large.height = Math.round((360 * l.crop.h) / l.crop.w);
        large.getContext("2d")!.drawImage(el, l.crop.x, l.crop.y, l.crop.w, l.crop.h, 0, 0, large.width, large.height);
        if (l.models?.face) {
          mesh = readFace(l.models.face, large);
          found = mesh?.box ?? null;
        } else if (l.detector) found = findFace(l.detector, large);
        if (l.models?.pose && l.shot.subject === "face" && tick % 4 === 0) body = readBody(l.models.pose, large) ?? undefined;
        l.lastFace = found ?? null;
        setFace(found ?? null);
      }
      const onFace = found === undefined ? l.lastFace : found;
      const lit = frameLight(g, onFace);
      const whole = onFace ? frameLight(g, null).light : lit.light;
      const sense = balance();
      const heard = l.ear?.level();
      const sample: Sample = {
        at: now,
        ...(found !== undefined ? { face: found } : {}),
        ...lit,
        move,
        width: g.w,
        ...(mesh ? { eyes: mesh.eyes, yaw: mesh.yaw, roll: mesh.roll, gaze: mesh.gaze, smile: mesh.smile, lift: mesh.lift } : {}),
        ...(body ? { shoulders: body.shoulders, crossed: body.crossed } : {}),
        ...(sense ? { lean: sense.lean, tip: sense.tip } : {}),
        ...(heard ? { db: heard.db, clipped: heard.clipped } : {}),
        ...(onFace ? { backlit: lit.light / Math.max(1, whole) } : {}),
      };
      l.samples.push(sample);
      if (l.samples.length > 40) l.samples.shift();

      // The status lights, when they change.
      const recent = l.samples.slice(-10);
      const avg = (pick: (s: Sample) => number | undefined) => {
        const v = recent.map(pick).filter((x): x is number => typeof x === "number");
        return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
      };
      const light = avg((s) => s.light);
      const backlit = avg((s) => s.backlit);
      const lean = avg((s) => s.lean);
      const gaze = avg((s) => s.gaze);
      const db = avg((s) => s.db);
      const next = {
        light: (light === null ? "off" : light < 52 || (backlit !== null && backlit < 0.62) ? "bad" : light < 70 || (backlit !== null && backlit < 0.75) ? "warn" : "good") as Light,
        frame: (l.shot.subject !== "face" ? "off" : !onFace ? "warn" : "good") as Light,
        level: (lean === null ? "off" : lean > 5 ? "bad" : lean > 2.5 ? "warn" : "good") as Light,
        eyes: (gaze === null || l.shot.subject !== "face" ? "off" : gaze >= 0.55 ? "good" : gaze >= 0.35 ? "warn" : "bad") as Light,
        voice: (db === null || !l.shot.lines ? "off" : db > -2 ? "bad" : db > -45 ? "good" : "warn") as Light,
        lean: lean === null ? null : Math.round(lean),
      };
      const key = JSON.stringify(next);
      if (key !== lastLights) {
        lastLights = key;
        setLights(next);
      }

      if (l.phase === "recording") {
        l.taken.push(sample);
        const seconds = (now - l.startedAt) / 1000;
        setElapsed(seconds);
        if (!l.snapshot && found !== undefined && seconds >= Math.min(l.shot.hold / 2, 2)) {
          const tiny = document.createElement("canvas");
          tiny.width = 150;
          tiny.height = Math.round((150 * large.height) / large.width);
          tiny.getContext("2d")!.drawImage(large, 0, 0, tiny.width, tiny.height);
          l.snapshot = { frame: large.toDataURL("image/jpeg", 0.72), thumb: tiny.toDataURL("image/jpeg", 0.6), face: found };
        }
        if (l.auto) {
          // A line said on camera: the take ends a second after the last word, never mid-sentence.
          if (l.shot.lines && l.ear) {
            const talk = speakingOf(l.taken);
            const spoken = talk.filter(Boolean).length * (TICK / 1000);
            const lastTalk = talk.lastIndexOf(true);
            const quietFor = lastTalk >= 0 ? (now - l.taken[lastTalk].at) / 1000 : seconds;
            const words = wordsOf(l.shot.lines).length;
            if ((spoken >= Math.min(1.5, words * 0.25) && quietFor >= 1.1 && seconds >= 2) || (spoken === 0 && seconds >= l.shot.hold + 4) || seconds >= Math.max(20, l.shot.hold * 3)) stop();
          } else if (seconds >= l.shot.hold + 0.8) stop();
        }
        if (seconds >= 90) stop();
        return;
      }
      if (l.phase !== "watching" && l.phase !== "countdown") return;
      if (l.paused) return;

      const phone = isPhone();
      const held = phone ? { cameraWidth: window.innerWidth, cameraHeight: window.innerHeight } : { cameraWidth: el.videoWidth, cameraHeight: el.videoHeight };
      const lang = l.t.lang;
      const said = advise(l.samples, l.shot, { ...held, phone, mirrored, aspect, faceCheck: !!(l.models?.face || l.detector) }, now, lang);
      if (said.key !== l.adviceKey) {
        l.adviceKey = said.key;
        l.keySince = now;
      }
      if (said.key !== l.shownKey && (now - l.keySince >= 450 || !l.shownKey)) {
        l.shownKey = said.key;
        setAdvice(said);
      }
      const quiet = now < l.holdUntil;
      if (l.phase === "countdown") {
        l.notReadySince = said.ready ? 0 : l.notReadySince || now;
        if (l.notReadySince && now - l.notReadySince > 450) {
          if (countdown) clearTimeout(countdown);
          countdown = null;
          l.notReadySince = 0;
          setStage("watching");
        }
        return;
      }
      const steady = now - l.keySince > 700;
      const worthSaying = said.key !== "looking" && !(said.ready && l.auto);
      if (!quiet && steady && worthSaying && (said.key !== l.spokenKey || (!said.ready && now - l.spokenAt > 7000)) && now - l.spokenAt > 2200) {
        l.spokenKey = said.key;
        l.spokenAt = now;
        handlers.current.onSay(said.ready ? (lang === "fr" ? "C'est bon. Filmez quand vous voulez." : "That looks right. Film when you're ready.") : said.say);
      }
      l.readySince = said.ready ? l.readySince || now : 0;
      if (l.auto && !quiet && said.ready && now - l.readySince > 900) {
        setStage("countdown");
        setCount(COUNT_FROM);
        l.spokenKey = "ready";
        handlers.current.onSay(l.shot.lines ? (lang === "fr" ? "Parfait. On tourne. Regardez l'objectif." : "Perfect. Rolling. Eyes on the lens.") : lang === "fr" ? "Parfait. On tourne." : "Perfect. Rolling.");
        let n = COUNT_FROM;
        const step = () => {
          n -= 1;
          if (live.current.phase !== "countdown") return;
          if (n <= 0) return record();
          setCount(n);
          countdown = setTimeout(step, 750);
        };
        countdown = setTimeout(step, 750);
      }
    }, TICK);
    return () => {
      clearInterval(timer);
      if (countdown) clearTimeout(countdown);
    };
  }, [running, aspect, mirrored, record, setStage, stop]);

  const recording = phase === "recording";
  const ready = advice?.ready ?? false;
  const shown = face && (mirrored ? { ...face, x: 1 - face.x - face.w } : face);
  const roomTight = advice?.key === "room" || (advice?.key === "tight" && shot.textRoom);
  // The prompter sits near the lens: at the top for the selfie camera or a computer's (both face
  // the person), at the bottom for a phone's back camera.
  const prompterTop = mirrored;

  const dot: Record<Light, string> = { good: "bg-success", warn: "bg-warning", bad: "bg-danger", off: "bg-white/25" };
  const status = [
    { key: "light", icon: <Sun size={14} aria-hidden />, label: t("Light", "Lumière"), state: lights.light },
    { key: "frame", icon: <Square size={13} aria-hidden />, label: t("Frame", "Cadre"), state: lights.frame },
    { key: "level", icon: <Ruler size={14} aria-hidden />, label: lights.lean === null ? t("Level", "Niveau") : `${lights.lean}°`, state: lights.level },
    { key: "eyes", icon: <Eye size={14} aria-hidden />, label: t("Eyes", "Regard"), state: lights.eyes },
    { key: "voice", icon: <Mic size={14} aria-hidden />, label: t("Voice", "Voix"), state: lights.voice },
  ].filter((s) => s.state !== "off");

  // Above the whole desktop: a window's own transform would otherwise hold the camera inside it.
  return createPortal(
    <div className="director-camera fixed inset-0 z-[9600] flex flex-col bg-black text-white" role="dialog" aria-label={t("Camera", "Caméra")}>
      {/* The top bar: close, the shot, the voice, the camera. */}
      <div className="flex shrink-0 items-center gap-2 px-3 pt-[max(10px,env(safe-area-inset-top))] pb-2">
        <button type="button" onClick={onClose} disabled={recording} aria-label={t("Close the camera", "Fermer la caméra")} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 disabled:opacity-40">
          <X size={19} aria-hidden />
        </button>
        <button type="button" onClick={() => onShot?.(-1)} disabled={recording || index === 0} aria-label={t("Previous shot", "Plan précédent")} className="flex h-9 w-9 items-center justify-center rounded-full text-white/80 disabled:opacity-25">
          <ChevronLeft size={20} aria-hidden />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-white/60 uppercase tabular-nums">
            {t(`Shot ${index + 1} of ${total}`, `Plan ${index + 1} sur ${total}`)}
          </p>
          <p className="truncate text-[15px] font-semibold">{shot.title}</p>
        </div>
        <button type="button" onClick={() => onShot?.(1)} disabled={recording || index === total - 1} aria-label={t("Next shot", "Plan suivant")} className="flex h-9 w-9 items-center justify-center rounded-full text-white/80 disabled:opacity-25">
          <ChevronRight size={20} aria-hidden />
        </button>
        <div className="relative">
          <button type="button" onClick={() => setVoiceMenu((o) => !o)} aria-label={t("The director's voice", "La voix du réalisateur")} aria-expanded={voiceMenu} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12">
            {sound ? <Volume2 size={18} aria-hidden /> : <VolumeX size={18} aria-hidden />}
          </button>
          {voiceMenu && (
            <div className="glass-pop animate-pop-in absolute top-12 right-0 z-10 w-[230px] rounded-[16px] p-1.5 text-[13.5px] text-ink">
              <button type="button" onClick={() => onSound(!sound)} className="flex h-9 w-full items-center gap-2 rounded-[10px] px-2.5 text-left hover:bg-white/10">
                {sound ? <VolumeX size={15} aria-hidden /> : <Volume2 size={15} aria-hidden />} {sound ? t("Mute the director", "Couper la voix") : t("Turn the voice on", "Activer la voix")}
              </button>
              <div className="mx-2 my-1 h-px bg-white/10" />
              {VOICES.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    chooseVoice(v.id);
                    setVoiceId(v.id);
                    setVoiceMenu(false);
                    if (!sound) onSound(true);
                    onSay(t("This is my voice on set.", "Voici ma voix sur le plateau."));
                  }}
                  className={cx("flex h-9 w-full items-center justify-between rounded-[10px] px-2.5 text-left hover:bg-white/10", voiceId === v.id && "text-accent")}
                >
                  {t(v)}
                  {voiceId === v.id && <span className="h-2 w-2 rounded-full bg-accent" aria-hidden />}
                </button>
              ))}
            </div>
          )}
        </div>
        <button type="button" onClick={() => setFacing(facing === "user" ? "environment" : "user")} disabled={recording} aria-label={t("Switch camera", "Changer de caméra")} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 disabled:opacity-40">
          <SwitchCamera size={18} aria-hidden />
        </button>
      </div>

      {/* The picture. */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
        <div className={cx("relative max-h-full max-w-full overflow-hidden rounded-[18px] bg-black", recording && "ring-[3px] ring-danger")} style={{ aspectRatio: aspect.replace(":", " / "), height: aspect === "16:9" ? "auto" : "100%", width: aspect === "16:9" ? "100%" : "auto" }}>
          <video ref={video} muted playsInline autoPlay className={cx("absolute inset-0 h-full w-full object-cover", mirrored && "-scale-x-100")} />
          <span aria-hidden className="absolute inset-y-0 left-1/3 w-px bg-white/15" />
          <span aria-hidden className="absolute inset-y-0 left-2/3 w-px bg-white/15" />
          <span aria-hidden className="absolute inset-x-0 top-1/3 h-px bg-white/20" />
          <span aria-hidden className="absolute inset-x-0 top-2/3 h-px bg-white/15" />
          {shot.textRoom && (
            <span aria-hidden className={cx("absolute inset-x-0 top-0 flex items-start justify-center border-b border-dashed pt-1.5 text-[10px] font-semibold tracking-[0.12em] uppercase", roomTight ? "border-danger bg-danger/20" : "border-white/50 bg-white/[0.06]")} style={{ height: `${TEXT_ROOM * 100}%` }}>
              {t("text goes here", "le texte va ici")}
            </span>
          )}
          {shown && shot.subject === "face" && <span aria-hidden className={cx("absolute rounded-[12px] border-2 transition-all duration-150", ready ? "border-success" : "border-white/70")} style={{ left: `${shown.x * 100}%`, top: `${shown.y * 100}%`, width: `${shown.w * 100}%`, height: `${shown.h * 100}%` }} />}

          {/* The status lights. */}
          {status.length > 0 && !recording && (
            <ul className="absolute top-2.5 right-2.5 flex flex-col gap-1.5" aria-label={t("What the director checks", "Ce que le réalisateur vérifie")}>
              {status.map((s) => (
                <li key={s.key} className="flex items-center gap-1.5 rounded-full bg-black/55 py-1 pr-2.5 pl-2 text-[11.5px] font-medium backdrop-blur">
                  <span className={cx("h-2 w-2 rounded-full", dot[s.state])} aria-hidden />
                  {s.icon}
                  {s.label}
                </li>
              ))}
            </ul>
          )}

          {/* Recording: the time; the countdown. */}
          {recording && (
            <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-danger px-3 py-1 text-[12.5px] font-semibold tabular-nums">
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" aria-hidden />
              {elapsed.toFixed(1)} s
            </span>
          )}
          {phase === "countdown" && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/25 font-display text-[120px] font-semibold tabular-nums" aria-live="assertive">
              {count}
            </span>
          )}

          {/* The prompter: the line to say, near the lens. */}
          {(shot.lines || shot.delivery) && !report && (
            <div className={cx("absolute inset-x-2.5 rounded-[16px] bg-black/60 px-4 py-3 backdrop-blur-md", prompterTop ? "top-14" : "bottom-3")}>
              {shot.delivery && <p className="mb-1 text-[11px] font-semibold tracking-[0.12em] text-accent uppercase">{shot.delivery}</p>}
              {shot.lines && <p className="text-[19px] leading-snug font-semibold @min-[40rem]:text-[22px]">{spoken(shot.lines)}</p>}
            </div>
          )}

          {phase === "hearing" && (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 text-[15px] font-semibold backdrop-blur-sm">
              <span className="h-7 w-7 animate-spin rounded-full border-[3px] border-white/25 border-t-white" aria-hidden />
              {t("Checking your line against the script…", "Je compare votre réplique au script…")}
            </span>
          )}
          {phase === "failed" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 p-6 text-center">
              <CircleAlert size={22} className="text-warning" aria-hidden />
              <p className="text-[14px]">{problem}</p>
            </div>
          )}

          {/* The take's review, over the picture. */}
          {report && <div className="absolute inset-x-2 bottom-2 max-h-[78%] overflow-y-auto">{report}</div>}
        </div>
      </div>

      {/* One thing to fix, and the controls. */}
      <div className="flex shrink-0 flex-col items-center gap-3 px-4 pt-3 pb-[max(14px,env(safe-area-inset-bottom))]">
        <p className={cx("min-h-[22px] max-w-[560px] text-center text-[15px] font-semibold", ready ? "text-success" : "text-white")} aria-live="polite">
          {recording ? (shot.lines ? t("Say your line. I stop a second after you finish.", "Dites votre réplique. J'arrête une seconde après la fin.") : t("Hold it…", "Tenez le plan…")) : phase === "starting" ? t("Starting the camera…", "Démarrage de la caméra…") : !report ? advice?.say : ""}
        </p>
        {!report && (
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => setAuto(!auto)} aria-pressed={auto} disabled={recording} className={cx("h-10 min-w-[64px] rounded-full px-3 text-[12px] font-semibold disabled:opacity-40", auto ? "bg-white text-black" : "bg-white/12 text-white")}>
              {auto ? t("Auto", "Auto") : t("Manual", "Manuel")}
            </button>
            {recording ? (
              <button type="button" onClick={stop} aria-label={t("Stop filming", "Arrêter de filmer")} className="flex h-[74px] w-[74px] items-center justify-center rounded-full border-4 border-white">
                <span className="h-7 w-7 rounded-[6px] bg-danger" aria-hidden />
              </button>
            ) : (
              <button type="button" onClick={record} disabled={phase !== "watching" && phase !== "countdown"} aria-label={t("Film now", "Filmer maintenant")} className="flex h-[74px] w-[74px] items-center justify-center rounded-full border-4 border-white disabled:opacity-40">
                <span className="h-[58px] w-[58px] rounded-full bg-danger" aria-hidden />
              </button>
            )}
            <span className="w-[64px]" aria-hidden />
          </div>
        )}
        {problem && phase !== "failed" && <p className="text-[12.5px] text-warning">{problem}</p>}
      </div>
    </div>,
    document.body,
  );
}
