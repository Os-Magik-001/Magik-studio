"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CircleAlert, Square, SwitchCamera } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { faceDetector, findFace, frameLight, grey, shift, type Crop, type Grey, type Look } from "@/lib/director/check";
import { advise, measuresOf, type Advice, type Box, type Sample } from "@/lib/director/coach";
import { TEXT_ROOM } from "@/lib/director/judge";
import { hush } from "@/lib/director/voice";
import type { Aspect, Shot } from "@/lib/director/types";

// The director watching through the camera: the phone's, or the computer's. It looks at the
// live picture about ten times a second (on the device: nothing is sent anywhere), says one
// thing to fix at a time, and when the shot is right it counts down and films it for as long as
// the shot asks. The take is judged from what was seen while it was filmed.

type Phase = "starting" | "watching" | "countdown" | "recording" | "failed";

const RATIO: Record<Aspect, number> = { "9:16": 9 / 16, "1:1": 1, "16:9": 16 / 9 };
const TYPES = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const TICK = 100;
const COUNT_FROM = 3;

// The middle of the camera's picture in the video's shape (a computer's wide camera, cropped
// to a vertical reel).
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

export function LiveCamera({
  shot,
  aspect,
  holdUntil,
  onSay,
  onRecordStart,
  onTake,
  onClose,
}: {
  shot: Shot;
  aspect: Aspect;
  // No filming on its own before this time (the director is still saying how the last take went).
  holdUntil: number;
  onSay: (text: string) => void;
  onRecordStart: () => void;
  onTake: (file: File, look: Look) => void;
  onClose: () => void;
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

  // Everything the watching loop reads, kept out of React's render cycle.
  const live = useRef({
    samples: [] as Sample[],
    taken: [] as Sample[],
    last: null as Grey | null,
    lastFace: null as Box | null,
    tick: 0,
    detector: null as Awaited<ReturnType<typeof faceDetector>>,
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
    shot,
    // The person's language, for what the loop and the camera say.
    t,
  });
  // The stage's latest callbacks and settings, read by the loop without restarting it.
  const handlers = useRef({ onSay, onRecordStart, onTake });
  useEffect(() => {
    handlers.current = { onSay, onRecordStart, onTake };
    live.current.auto = auto;
    live.current.holdUntil = holdUntil;
    live.current.t = t;
  });

  const setStage = useCallback((next: Phase) => {
    live.current.phase = next;
    setPhase(next);
  }, []);

  // A new shot: start watching afresh, on the camera this shot asks for (a phone has two).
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

  // The camera, and the microphone for the lines said on camera.
  useEffect(() => {
    let cancelled = false;
    const open = async () => {
      setStage("starting");
      setProblem(null);
      stream.current?.getTracks().forEach((t) => t.stop());
      const videoWanted: MediaTrackConstraints = { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
      let got: MediaStream | null = null;
      try {
        got = await navigator.mediaDevices.getUserMedia({ video: videoWanted, audio: { echoCancellation: true, noiseSuppression: true } });
      } catch {
        // No microphone, or it was refused: the picture alone still works.
        try {
          got = await navigator.mediaDevices.getUserMedia({ video: videoWanted, audio: false });
        } catch (e) {
          if (cancelled) return;
          const name = e instanceof DOMException ? e.name : "";
          const t = live.current.t;
          setProblem(
            name === "NotAllowedError"
              ? t("The camera isn't allowed. Allow it in your browser's settings for this site, then try again.", "La caméra n'est pas autorisée. Autorisez-la dans les réglages de votre navigateur pour ce site, puis réessayez.")
              : name === "NotFoundError"
                ? t("No camera found on this device.", "Aucune caméra trouvée sur cet appareil.")
                : t("The camera couldn't start. Close other apps using it, then try again.", "La caméra n'a pas pu démarrer. Fermez les autres apps qui l'utilisent, puis réessayez."),
          );
          setStage("failed");
          return;
        }
      }
      if (cancelled) return got.getTracks().forEach((t) => t.stop());
      stream.current = got;
      const settings = got.getVideoTracks()[0]?.getSettings();
      // The selfie camera shows as a mirror; a computer's camera has no "facing" and faces the person.
      setMirrored(settings?.facingMode ? settings.facingMode === "user" : !isPhone() || facing === "user");
      const el = video.current!;
      el.srcObject = got;
      await el.play().catch(() => {});
      live.current.detector ??= await faceDetector();
      if (!cancelled) setStage("watching");
    };
    void open();
    return () => {
      cancelled = true;
    };
  }, [facing, setStage]);

  // Closing the Director stops the camera and any take being filmed.
  useEffect(
    () => () => {
      const l = live.current;
      if (l.recorder && l.recorder.state !== "inactive") {
        l.recorder.ondataavailable = null;
        l.recorder.onstop = null;
        l.recorder.stop();
      }
      stream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  // The screen stays on while filming.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => void lock?.release().catch(() => {});
  }, []);

  // The take: filmed from the camera itself when its picture already has the video's shape,
  // otherwise from a copy cropped to it.
  const record = useCallback(() => {
    const l = live.current;
    const el = video.current;
    if (!el || !stream.current || l.phase === "recording") return;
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
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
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
    recorder.ondataavailable = (e) => e.data.size && l.chunks.push(e.data);
    recorder.onstop = () => {
      stopCopy();
      const seconds = (performance.now() - l.startedAt) / 1000;
      const mime = recorder.mimeType || type || "video/mp4";
      const file = new File([new Blob(l.chunks, { type: mime })], `take.${mime.includes("webm") ? "webm" : "mp4"}`, { type: mime.split(";")[0] });
      const out = exact ? { width: el.videoWidth, height: el.videoHeight } : { width: crop.w, height: crop.h };
      const measures = measuresOf(l.taken, { seconds, ...out, noFaceCheck: !l.detector });
      l.recorder = null;
      l.readySince = 0;
      setStage("watching");
      handlers.current.onTake(file, { measures, thumb: l.snapshot?.thumb ?? null, frame: l.snapshot?.frame ?? null, face: l.snapshot?.face ?? null });
    };
    recorder.start(250);
    setElapsed(0);
    setStage("recording");
    handlers.current.onRecordStart();
  }, [aspect, setStage]);

  const stop = useCallback(() => {
    const recorder = live.current.recorder;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }, []);

  // The watching loop: look, measure, advise, and film when it's right. It runs while the camera
  // is up, through the countdown and the take.
  const running = phase !== "starting" && phase !== "failed";
  useEffect(() => {
    if (!running) return;
    const small = document.createElement("canvas");
    const large = document.createElement("canvas");
    let countdown: ReturnType<typeof setTimeout> | null = null;
    const timer = setInterval(() => {
      const l = live.current;
      const el = video.current;
      if (!el || el.readyState < 2 || !el.videoWidth) return;
      const now = performance.now();
      l.crop = cropFor(el.videoWidth, el.videoHeight, aspect);
      const g = grey(el, small, 240, l.crop);
      const move = l.last && l.last.w === g.w && l.last.h === g.h ? shift(l.last.data, g.data, g.w, g.h) : null;
      l.last = g;
      // The face, five times a second.
      let found: Box | null | undefined;
      if (l.detector && l.tick++ % 2 === 0) {
        large.width = 360;
        large.height = Math.round((360 * l.crop.h) / l.crop.w);
        large.getContext("2d")!.drawImage(el, l.crop.x, l.crop.y, l.crop.w, l.crop.h, 0, 0, large.width, large.height);
        found = findFace(l.detector, large);
        l.lastFace = found;
        setFace(found);
      }
      const lit = frameLight(g, found === undefined ? l.lastFace : found);
      const sample: Sample = { at: now, ...(found !== undefined ? { face: found } : {}), ...lit, move, width: g.w };
      l.samples.push(sample);
      if (l.samples.length > 40) l.samples.shift();

      if (l.phase === "recording") {
        l.taken.push(sample);
        const seconds = (now - l.startedAt) / 1000;
        setElapsed(seconds);
        // A picture of the take from its middle, for the take's card and the clips board.
        if (!l.snapshot && found !== undefined && seconds >= l.shot.hold / 2) {
          const tiny = document.createElement("canvas");
          tiny.width = 150;
          tiny.height = Math.round((150 * large.height) / large.width);
          tiny.getContext("2d")!.drawImage(large, 0, 0, tiny.width, tiny.height);
          l.snapshot = { frame: large.toDataURL("image/jpeg", 0.72), thumb: tiny.toDataURL("image/jpeg", 0.6), face: found };
        }
        // Started on its own: stops once the shot is held long enough. By hand: up to 90 seconds.
        if ((l.auto && seconds >= l.shot.hold + 0.8) || seconds >= 90) stop();
        return;
      }
      if (l.phase !== "watching" && l.phase !== "countdown") return;

      // How the phone is held: from the screen, which every phone reports the same way (a
      // camera's own picture size isn't always turned with it).
      const phone = isPhone();
      const held = phone ? { cameraWidth: window.innerWidth, cameraHeight: window.innerHeight } : { cameraWidth: el.videoWidth, cameraHeight: el.videoHeight };
      const lang = l.t.lang;
      const next = advise(l.samples, l.shot, { ...held, phone, mirrored, aspect, faceCheck: !!l.detector }, now, lang);
      if (next.key !== l.adviceKey) {
        l.adviceKey = next.key;
        l.keySince = now;
      }
      // What shows on the picture changes once the new advice has held for a moment, so a face
      // lost for one look doesn't flash a different instruction.
      if (next.key !== l.shownKey && (now - l.keySince >= 450 || !l.shownKey)) {
        l.shownKey = next.key;
        setAdvice(next);
      }
      const quiet = now < l.holdUntil;
      // The countdown stops when the shot stops being right.
      if (l.phase === "countdown") {
        l.notReadySince = next.ready ? 0 : l.notReadySince || now;
        if (l.notReadySince && now - l.notReadySince > 450) {
          if (countdown) clearTimeout(countdown);
          countdown = null;
          l.notReadySince = 0;
          setStage("watching");
        }
        return;
      }
      // Say it once it has held for a moment; again only if it isn't fixed after a while.
      const steady = now - l.keySince > 700;
      // When it films by itself, "right" is said by the countdown instead.
      const worthSaying = next.key !== "looking" && !(next.ready && l.auto);
      if (!quiet && steady && worthSaying && (next.key !== l.spokenKey || (!next.ready && now - l.spokenAt > 7000)) && now - l.spokenAt > 2200) {
        l.spokenKey = next.key;
        l.spokenAt = now;
        handlers.current.onSay(next.ready ? (lang === "fr" ? "C'est bon. Filmez quand vous voulez." : "That looks right. Film when you're ready.") : next.say);
      }
      l.readySince = next.ready ? l.readySince || now : 0;
      if (l.auto && !quiet && next.ready && now - l.readySince > 900) {
        setStage("countdown");
        setCount(COUNT_FROM);
        l.spokenKey = "ready";
        handlers.current.onSay(lang === "fr" ? "Restez comme ça." : "Hold it there.");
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
  // Tall enough to judge the shot, short enough to keep the record button above a phone's dock.
  const box = aspect === "9:16" ? "h-[min(52vh,600px)] max-w-full @min-[60rem]:h-[min(60vh,600px)]" : aspect === "1:1" ? "w-full max-w-[520px]" : "w-full";

  return (
    <section className="flex min-w-0 flex-col items-center gap-3">
      <div className={cx("relative mx-auto overflow-hidden rounded-[22px] bg-black shadow-[0_0_0_1px_rgba(255,255,255,0.08)]", box, recording && "ring-2 ring-danger")} style={{ aspectRatio: aspect.replace(":", " / ") }}>
        <video ref={video} muted playsInline autoPlay className={cx("absolute inset-0 h-full w-full object-cover", mirrored && "-scale-x-100")} />
        {/* Thirds, and the band text will sit in. */}
        <span aria-hidden className="absolute inset-y-0 left-1/3 w-px bg-white/20" />
        <span aria-hidden className="absolute inset-y-0 left-2/3 w-px bg-white/20" />
        <span aria-hidden className="absolute inset-x-0 top-1/3 h-px bg-white/20" />
        <span aria-hidden className="absolute inset-x-0 top-2/3 h-px bg-white/20" />
        {shot.textRoom && (
          <span aria-hidden className={cx("absolute inset-x-0 top-0 flex items-start justify-center border-b border-dashed pt-1.5 text-[10px] font-semibold tracking-[0.12em] text-white/90 uppercase", roomTight ? "border-danger bg-danger/20" : "border-white/50 bg-white/[0.06]")} style={{ height: `${TEXT_ROOM * 100}%` }}>
            {t("text goes here", "le texte va ici")}
          </span>
        )}
        {shown && shot.subject === "face" && <span aria-hidden className={cx("absolute rounded-[10px] border-2 transition-all duration-150", ready ? "border-success" : "border-white/80")} style={{ left: `${shown.x * 100}%`, top: `${shown.y * 100}%`, width: `${shown.w * 100}%`, height: `${shown.h * 100}%` }} />}

        <span className={cx("absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-[0.1em] uppercase", recording ? "bg-danger text-white" : "bg-black/55 text-white backdrop-blur")}>
          <span className={cx("h-2 w-2 rounded-full", recording ? "animate-pulse bg-white" : phase === "watching" || phase === "countdown" ? "bg-success" : "bg-white/50")} aria-hidden />
          {recording ? `Rec ${elapsed.toFixed(1)}s${auto ? ` / ${shot.hold}s` : ""}` : phase === "starting" ? t("Starting the camera", "Démarrage de la caméra") : t("Live", "En direct")}
        </span>

        {phase === "countdown" && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/25 font-display text-[110px] font-semibold text-white tabular-nums" aria-live="assertive">
            {count}
          </span>
        )}
        {recording && auto && (
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-1.5 bg-white/15">
            <span className="block h-full bg-danger transition-[width] duration-100" style={{ width: `${Math.min(100, (elapsed / (shot.hold + 0.8)) * 100)}%` }} />
          </span>
        )}
        {advice && !recording && phase !== "countdown" && (
          <span className={cx("absolute inset-x-3 bottom-3 rounded-[12px] px-3 py-2 text-center text-[14px] font-semibold backdrop-blur", ready ? "bg-success/85 text-success-ink" : advice.key === "looking" ? "bg-black/55 text-white" : "bg-black/65 text-white")} aria-live="polite">
            {advice.say}
          </span>
        )}
        {phase === "failed" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 p-6 text-center">
            <CircleAlert size={22} className="text-warning" aria-hidden />
            <p className="text-[14px] text-white">{problem}</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {recording ? (
          <button type="button" onClick={stop} aria-label={t("Stop filming", "Arrêter de filmer")} className="flex h-14 w-14 items-center justify-center rounded-full bg-danger text-white shadow-lg">
            <Square size={20} fill="currentColor" aria-hidden />
          </button>
        ) : (
          <button type="button" onClick={record} disabled={phase !== "watching" && phase !== "countdown"} aria-label={t("Film now", "Filmer maintenant")} className="flex h-14 w-14 items-center justify-center rounded-full border-[3px] border-white/80 disabled:opacity-40">
            <span className="h-10 w-10 rounded-full bg-danger" aria-hidden />
          </button>
        )}
        <button type="button" onClick={() => setAuto(!auto)} aria-pressed={auto} disabled={recording} className={cx("h-9 rounded-full px-3.5 text-[13px] font-medium", auto ? "bg-accent-soft text-accent" : "bg-white/[0.07] text-ink-2")}>
          {auto ? t("Films by itself when it's right", "Filme seul quand tout est bon") : t("I start and stop it", "Je démarre et j'arrête")}
        </button>
        <button type="button" onClick={() => setFacing(facing === "user" ? "environment" : "user")} disabled={recording} aria-label={t("Switch camera", "Changer de caméra")} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.07] text-ink-2 hover:text-ink disabled:opacity-40">
          <SwitchCamera size={16} aria-hidden />
        </button>
        <button type="button" onClick={onClose} disabled={recording} className="h-9 px-2 text-[12.5px] text-muted hover:text-ink disabled:opacity-40">
          {t("Use the camera app instead", "Utiliser plutôt l'app Appareil photo")}
        </button>
      </div>
      {problem && phase !== "failed" && <p className="text-[12.5px] text-warning">{problem}</p>}
    </section>
  );
}
