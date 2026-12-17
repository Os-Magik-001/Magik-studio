"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { BellOff, ChevronLeft, ChevronRight, Clapperboard, Eye, GraduationCap, Mic, Ruler, Sparkles, Square, Sun, SwitchCamera, Volume2, VolumeX, X } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { faceDetector, findFace, flowOf, frameLight, grey, shift, type Crop, type Grey, type Look } from "@/lib/director/check";
import { advise, measuresOf, speakingOf, type Advice, type Box, type Sample } from "@/lib/director/coach";
import { TEXT_ROOM } from "@/lib/director/judge";
import { eyes, handsModel, readBody, readFace, readHands, readThings, thingsModel } from "@/lib/director/vision";
import { askToSense, balance, listen, recordSound, senseNeedsTap, type Ear } from "@/lib/director/ear";
import { SOUND, askCamera, audioSession, cameraFor, stopAll, videoFor, type Facing } from "@/lib/director/camera";
import { TAKE_BYTES } from "@/lib/director/limits";
import { CameraHelp } from "../camera-help";
import { scriptMatch, spoken, wordsOf } from "@/lib/director/pro";
import { specOf, type Focus, type Size } from "@/lib/director/grammar";
import { seenOver } from "@/lib/director/recognize";
import { rollFor, skillFor, told } from "@/lib/director/skills";
import { START, follow, phraseAt, phrasesOf, type Follow } from "@/lib/director/prompter";
import { VOICES, chooseVoice, chosenVoice, hush, naturalVoices, unlockSound, type VoiceId } from "@/lib/director/voice";
import type { Aspect, Shot } from "@/lib/director/types";
import { FrameGuide, ShotChips, SizeLadder } from "../shot-ui";

// The director on set, through the phone's or the computer's camera, full screen like a camera
// app. About ten times a second it reads the picture on the device (nothing is sent anywhere):
// the light on the face, the framing and the eye line, the phone's level and angle, where the
// eyes look, the smile and the body, the hands and the things in the shot; and the microphone.
// It recognises the shot (how big, what it is of, from which angle) against the script's, says
// one thing to fix at a time, and when the shot is right it counts down, rolls, and calls
// "Action". A line said on camera is prompted near the lens and follows the voice; the take
// stops by itself once the line is said. Afterwards the take's sound is turned into text and
// checked against the script, and the review comes up over the camera.

type Phase = "starting" | "watching" | "countdown" | "recording" | "hearing" | "failed";

const RATIO: Record<Aspect, number> = { "9:16": 9 / 16, "1:1": 1, "16:9": 16 / 9 };
const TYPES = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const TICK = 100;
const COUNT_FROM = 3;
// Advice about the shot itself (its size, what it is of, the angle) stops holding the take back
// after this long: the recognition may be wrong, and the person can see the picture.
const PATIENCE = 12_000;
const MATCH = /^(size-|focus-|no-hands|prop-|angle-)/;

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

// A lens for the shot's zoom on a phone's back camera, by the name the phone gives it.
async function lensFor(zoom: Shot["zoom"]): Promise<string | null> {
  if (zoom === "1x") return null;
  try {
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
    const want = zoom === "0.5x" ? /ultra ?wide|ultra[- ]grand|ultragrand/i : /telephoto|téléobjectif|tele/i;
    return cams.find((c) => want.test(c.label) && !/front|avant/i.test(c.label))?.deviceId ?? null;
  } catch {
    return null;
  }
}

type Light = "good" | "warn" | "bad" | "off";

// Whether the camera opens on the set checklist: always on an iPhone (its level sensors are asked
// from the checklist's Ready), once a film elsewhere. The checklist speaks first, so the page
// opening the camera stays quiet then: its line would be cut off a second in.
export function setupShows(filmId: string) {
  if (senseNeedsTap()) return true;
  try {
    return !sessionStorage.getItem(`magik.director.setup.${filmId}`);
  } catch {
    return true;
  }
}

export function LiveCamera({
  filmId,
  shot,
  index,
  total,
  aspect,
  needs,
  holdUntil,
  sound,
  onSound,
  onSay,
  onRecordStart,
  onTake,
  onClose,
  onCameraApp,
  onShot,
  report,
  ghost,
}: {
  filmId: string;
  shot: Shot;
  index: number;
  total: number;
  aspect: Aspect;
  // The models this film's script calls for: hands (a shot of hands), things (a shot naming one).
  needs: { hands: boolean; things: boolean };
  holdUntil: number;
  sound: boolean;
  onSound: (on: boolean) => void;
  onSay: (text: string) => void;
  onRecordStart: () => void;
  onTake: (file: File, look: Look) => void;
  onClose: () => void;
  // The camera is blocked: film with the phone's own camera app instead.
  onCameraApp?: () => void;
  // The shot before or after this one.
  onShot?: (step: -1 | 1) => void;
  // The review of the take just filmed, shown over the camera.
  report?: ReactNode;
  // A before/after: the kept "before" frame, faint over the picture, to line the "after" up on.
  ghost?: string | null;
}) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<Phase>("starting");
  const [problem, setProblem] = useState<string | null>(null);
  // Why the camera didn't open (the browser's error name), and how many times it was asked.
  const [failure, setFailure] = useState<{ error: string; tries: number } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [facing, setFacing] = useState<Facing>(shot.camera === "front" ? "user" : "environment");
  const [auto, setAuto] = useState(true);
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [face, setFace] = useState<Box | null>(null);
  const [count, setCount] = useState(COUNT_FROM);
  const [elapsed, setElapsed] = useState(0);
  const [mirrored, setMirrored] = useState(facing === "user");
  const [lights, setLights] = useState<{ light: Light; frame: Light; level: Light; eyes: Light; voice: Light; lean: number | null }>({ light: "off", frame: "off", level: "off", eyes: "off", voice: "off", lean: null });
  // The shot as recognised in the last second: how big, and what it is of.
  const [seenNow, setSeenNow] = useState<{ size: Size | null; focus: Focus | null }>({ size: null, focus: null });
  // The camera only opens in the browser (after Start), so the saved choice can be read at once.
  const [voiceId, setVoiceId] = useState<VoiceId>(chosenVoice);
  const [voiceMenu, setVoiceMenu] = useState(false);
  // "Action!" on the picture, a moment after it starts rolling: the editor gets a clean lead-in.
  const [action, setAction] = useState(false);
  // The prompter's place in the line while it is said.
  const [wordAt, setWordAt] = useState(0);
  // Before the first take of a film: the set checklist (the lens, the phone's calls, the light).
  // On an iPhone its Ready is also the tap that asks for the phone's level, once per page.
  const [setup, setSetup] = useState(() => setupShows(filmId));

  // The first time on a phone, the director's eyes (the on-device models) take a while to arrive.
  const [slowStart, setSlowStart] = useState(false);
  useEffect(() => {
    if (phase !== "starting") return;
    const id = setTimeout(() => setSlowStart(true), 3500);
    return () => clearTimeout(id);
  }, [phase]);
  const spec = useMemo(() => specOf(shot), [shot]);
  // How a professional films this kind of shot (skills.ts): its steps show when the shot comes up.
  const skill = useMemo(() => skillFor(shot, spec), [shot, spec]);
  const [howTo, setHowTo] = useState(true);
  const phrases = useMemo(() => phrasesOf(spoken(shot.lines ?? "")), [shot.lines]);
  const lens = isPhone() && facing === "environment" ? shot.zoom : "1x";

  const live = useRef({
    samples: [] as Sample[],
    taken: [] as Sample[],
    last: null as Grey | null,
    // The last half second of frames, for the picture's motion (pan, push in).
    greys: [] as Grey[],
    travel: [0, 0] as [number, number],
    lastFace: null as Box | null,
    tick: 0,
    // The models' time per look (ms, smoothed): a slow phone looks less often.
    cost: 0,
    detector: null as Awaited<ReturnType<typeof faceDetector>>,
    models: null as Awaited<ReturnType<typeof eyes>> | null,
    hands: null as Awaited<ReturnType<typeof handsModel>>,
    things: null as Awaited<ReturnType<typeof thingsModel>>,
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
    matchKey: "",
    matchSince: 0,
    recorder: null as MediaRecorder | null,
    chunks: [] as Blob[],
    // How much the take weighs so far, and whether it was stopped for being as long as one can be.
    bytes: 0,
    full: false,
    startedAt: 0,
    snapshot: null as { frame: string; thumb: string; face: Box | null } | null,
    auto: true,
    holdUntil: 0,
    // A take's review (or the set checklist) is on screen: no countdown, no advice.
    paused: false,
    front: facing === "user",
    prompt: START as Follow,
    timers: [] as ReturnType<typeof setTimeout>[],
    shot,
    spec,
    skill,
    phrases,
    t,
  });
  const handlers = useRef({ onSay, onRecordStart, onTake });
  useEffect(() => {
    handlers.current = { onSay, onRecordStart, onTake };
    live.current.auto = auto;
    live.current.holdUntil = holdUntil;
    live.current.paused = !!report || setup;
    live.current.t = t;
    live.current.front = facing === "user";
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
    setSeenNow({ size: null, focus: null });
    setHowTo(true);
    if (isPhone()) setFacing(shot.camera === "front" ? "user" : "environment");
  }
  useEffect(() => {
    const l = live.current;
    l.shot = shot;
    l.spec = spec;
    l.skill = skill;
    l.phrases = phrases;
    l.samples = [];
    l.adviceKey = "";
    l.shownKey = "";
    l.spokenKey = "";
    l.readySince = 0;
    l.matchKey = "";
    l.matchSince = 0;
  }, [shot, spec, skill, phrases]);

  // The models a shot of hands or of a thing needs: fetched once, while the camera starts. On a
  // phone, only when the shot in front of the camera needs them: each one takes memory, and an
  // iPhone that runs short reloads the page.
  const handsNow = needs.hands && (!isPhone() || spec.focus === "hands");
  const thingsNow = needs.things && (!isPhone() || spec.focus === "object" || spec.props.length > 0);
  useEffect(() => {
    if (handsNow) void handsModel().then((m) => (live.current.hands = m));
    if (thingsNow) void thingsModel().then((m) => (live.current.things = m));
  }, [handsNow, thingsNow]);

  // The camera and the microphone; the models that read the face and the body; the phone's level.
  useEffect(() => {
    let cancelled = false;
    const open = async () => {
      setStage("starting");
      setProblem(null);
      if (stream.current) stopAll(stream.current);
      stream.current = null;
      live.current.ear?.close();
      live.current.ear = null;
      // The camera asked for in the tap that opened this screen (or switched the camera, or tried
      // again): Safari only asks from a tap.
      const opened = await cameraFor(facing);
      if ("error" in opened) {
        if (cancelled) return;
        setFailure((f) => ({ error: opened.error, tries: (f?.tries ?? 0) + 1 }));
        setStage("failed");
        return;
      }
      let got = opened.stream;
      if (cancelled) return stopAll(got);
      setFailure(null);
      const videoWanted = videoFor(facing);
      // The shot's lens on a phone (0.5x ultra wide, 2x tele) once the camera is allowed and its
      // lenses have names; the main lens when it has none.
      if (lens !== "1x") {
        const id = await lensFor(lens);
        const current = got.getVideoTracks()[0]?.getSettings().deviceId;
        if (id && id !== current) {
          try {
            const hasSound = got.getAudioTracks().length > 0;
            const other = await navigator.mediaDevices.getUserMedia({ video: { ...videoWanted, facingMode: undefined, deviceId: { exact: id } }, audio: hasSound ? SOUND : false });
            stopAll(got);
            got = other;
          } catch {}
        } else if (!id && lens === "2x") {
          const track = got.getVideoTracks()[0];
          const range = (track?.getCapabilities?.() as { zoom?: { min: number; max: number } } | undefined)?.zoom;
          if (range && range.max >= 2) await track.applyConstraints({ advanced: [{ zoom: 2 } as MediaTrackConstraintSet] }).catch(() => {});
        }
        if (cancelled) return stopAll(got);
      }
      stream.current = got;
      // The phone took the camera back (a call, another app): open it again.
      got.getVideoTracks()[0]?.addEventListener("ended", () => !cancelled && document.visibilityState === "visible" && setAttempt((a) => a + 1));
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
  }, [facing, lens, attempt, setStage]);

  // The phone's level where it needs no permission; an iPhone asks from the set checklist's Ready.
  useEffect(() => void askToSense(false), []);

  // Asking again, or the other camera: from the tap, first thing.
  const retry = () => {
    if (stream.current) stopAll(stream.current);
    askCamera(facing);
    unlockSound();
    setAttempt((a) => a + 1);
  };
  const switchCamera = () => {
    const next: Facing = facing === "user" ? "environment" : "user";
    if (stream.current) stopAll(stream.current);
    askCamera(next);
    unlockSound();
    setFacing(next);
  };

  useEffect(
    () => () => {
      const l = live.current;
      if (l.recorder && l.recorder.state !== "inactive") {
        l.recorder.ondataavailable = null;
        l.recorder.onstop = null;
        l.recorder.stop();
      }
      l.timers.forEach(clearTimeout);
      l.ear?.close();
      stream.current?.getTracks().forEach((track) => track.stop());
      try {
        const session = audioSession();
        if (session) session.type = "auto";
      } catch {}
    },
    [],
  );

  // The screen stays on while filming, and the page under the camera doesn't scroll. The phone
  // drops the screen lock whenever the page goes to the background (a call, a notification, the
  // camera app): it is asked for again on coming back. So is the camera, if the phone stopped it.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let gone = false;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
    const keepAwake = () => {
      if (gone || document.visibilityState !== "visible") return;
      nav.wakeLock
        ?.request("screen")
        .then((l) => (gone ? void l.release().catch(() => {}) : (lock = l)))
        .catch(() => {});
    };
    const back = () => {
      if (document.visibilityState !== "visible") return;
      keepAwake();
      const tracks = stream.current?.getVideoTracks() ?? [];
      if (live.current.phase !== "failed" && live.current.phase !== "starting" && (!tracks.length || tracks.some((track) => track.readyState === "ended"))) setAttempt((a) => a + 1);
      else void video.current?.play().catch(() => {});
    };
    keepAwake();
    document.addEventListener("visibilitychange", back);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", back);
      void lock?.release().catch(() => {});
      document.body.style.overflow = overflow;
    };
  }, []);

  // The shot's how-to shows when the shot comes up, then steps aside (the chip brings it back).
  const showHowTo = howTo && !setup && !report && phase !== "recording" && phase !== "failed";
  useEffect(() => {
    if (!showHowTo || phase !== "watching") return;
    const id = setTimeout(() => setHowTo(false), 7000);
    return () => clearTimeout(id);
  }, [showHowTo, phase, shot.id]);

  // The set checklist, said once when it comes up.
  const toldSetup = useRef(false);
  useEffect(() => {
    if (!setup || toldSetup.current) return;
    toldSetup.current = true;
    const id = setTimeout(() => handlers.current.onSay(live.current.t("Before we roll: wipe the lens, turn on Do Not Disturb, and face the light.", "Avant de tourner : essuyez l'objectif, activez Ne pas déranger, et mettez-vous face à la lumière.")), 400);
    return () => clearTimeout(id);
  }, [setup]);
  const ready = () => {
    // An iPhone asks for its level sensors from a tap, and this one comes after the camera's question.
    void askToSense();
    try {
      sessionStorage.setItem(`magik.director.setup.${filmId}`, "1");
    } catch {}
    setSetup(false);
    onSay(`${t("Let's go.", "C'est parti.")} ${shot.direction} ${told(skill.say, t.lang)}`);
  };

  // What was said, from the take's sound, against the script.
  const hear = useCallback(async (blob: Blob | null, taken: Sample[]) => {
    const l = live.current;
    const lines = l.shot.lines?.trim();
    if (!lines || !blob || blob.size < 2000) return null;
    // The speech-to-text service is the natural voice's: known not to answer, the take isn't held up.
    if (!naturalVoices()) return null;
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
    // Usually a tap: the director's voice stays free to speak after it.
    unlockSound();
    setProblem(null);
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
    l.bytes = 0;
    l.full = false;
    l.taken = [];
    l.greys = [];
    l.travel = [0, 0];
    l.snapshot = null;
    l.prompt = START;
    setWordAt(0);
    l.startedAt = performance.now();
    l.sound = l.shot.lines ? recordSound(stream.current) : null;
    recorder.ondataavailable = (e) => {
      if (!e.data.size) return;
      l.chunks.push(e.data);
      l.bytes += e.data.size;
      // A clip over 50 MB can't be saved: the take is cut just before (about 40 seconds).
      if (l.bytes > TAKE_BYTES && recorder.state === "recording") {
        l.full = true;
        recorder.stop();
      }
    };
    recorder.onstop = async () => {
      stopCopy();
      l.timers.forEach(clearTimeout);
      setAction(false);
      const seconds = (performance.now() - l.startedAt) / 1000;
      const mime = recorder.mimeType || type || "video/mp4";
      const file = new File([new Blob(l.chunks, { type: mime })], `take.${mime.includes("webm") ? "webm" : "mp4"}`, { type: mime.split(";")[0] });
      const out = exact ? { width: el.videoWidth, height: el.videoHeight } : { width: crop.w, height: crop.h };
      const taken = l.taken;
      const measures = measuresOf(taken, { seconds, ...out, noFaceCheck: !l.models?.face && !l.detector }, l.spec);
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
      if (l.full) setProblem(l.t("Cut at the longest a take can be. Shorter takes are easier to edit.", "Coupé à la durée maximale d'une prise. Des prises plus courtes se montent mieux."));
      handlers.current.onTake(file, { measures, thumb: l.snapshot?.thumb ?? null, frame: l.snapshot?.frame ?? null, face: l.snapshot?.face ?? null });
    };
    recorder.start(250);
    setElapsed(0);
    setStage("recording");
    // "Action": a beat after it rolls, so every take starts with a clean second for the editor.
    l.timers = [setTimeout(() => setAction(true), 450), setTimeout(() => setAction(false), 1350)];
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
    let lastSeen = "";
    const timer = setInterval(() => {
      const l = live.current;
      const el = video.current;
      if (!el || el.readyState < 2 || !el.videoWidth) return;
      if (l.phase === "hearing") return;
      const now = performance.now();
      const recording = l.phase === "recording";
      l.crop = cropFor(el.videoWidth, el.videoHeight, aspect);
      const g = grey(el, small, 240, l.crop);
      const move = l.last && l.last.w === g.w && l.last.h === g.h ? shift(l.last.data, g.data, g.w, g.h) : null;
      l.last = g;
      const tick = l.tick++;
      const spec = l.spec;

      // The models, spread over the looks: the face five times a second (fewer on a slow phone),
      // the body, the hands and the things less often, and only those this shot needs (all of
      // them while filming, to recognise which shot the take really is).
      const slow = l.cost > 55;
      const wantFace = !!(l.models?.face || l.detector) && tick % (slow ? 4 : 2) === 0;
      const wantBody = !!l.models?.pose && tick % (slow ? 8 : 4) === 1;
      const wantHands = !!l.hands && (spec.focus === "hands" || recording) && tick % (slow ? 8 : 4) === 3;
      const wantThings = !!l.things && (spec.focus === "object" || spec.props.length > 0 || recording) && tick % (slow ? 12 : 6) === 5;
      let found: Box | null | undefined;
      let mesh: ReturnType<typeof readFace> | undefined;
      let body: ReturnType<typeof readBody> | undefined;
      let hands: ReturnType<typeof readHands> | undefined;
      let things: ReturnType<typeof readThings> | undefined;
      if (wantFace || wantBody || wantHands || wantThings) {
        const t0 = performance.now();
        // Resized only when the shape changes (see grey() in check.ts: an iPhone runs out of memory).
        const tall = Math.round((360 * l.crop.h) / l.crop.w);
        if (large.width !== 360) large.width = 360;
        if (large.height !== tall) large.height = tall;
        large.getContext("2d")!.drawImage(el, l.crop.x, l.crop.y, l.crop.w, l.crop.h, 0, 0, large.width, large.height);
        try {
          if (wantFace) {
            if (l.models?.face) {
              mesh = readFace(l.models.face, large);
              found = mesh?.box ?? null;
            } else if (l.detector) found = findFace(l.detector, large);
            l.lastFace = found ?? null;
            setFace(found ?? null);
          }
          if (wantBody) body = readBody(l.models!.pose!, large);
          if (wantHands) hands = readHands(l.hands!, large);
          if (wantThings) things = readThings(l.things!, large);
        } catch {}
        l.cost = l.cost * 0.85 + (performance.now() - t0) * 0.15;
      }
      const onFace = found === undefined ? l.lastFace : found;
      const lit = frameLight(g, onFace);
      const whole = onFace ? frameLight(g, null).light : lit.light;
      const sense = balance();
      const heard = l.ear?.level();

      // The picture's motion over the last half second, while filming: pans and pushes.
      let flow: ReturnType<typeof flowOf> | undefined;
      if (recording) {
        if (move) l.travel = [l.travel[0] + move[0], l.travel[1] + move[1]];
        l.greys.push(g);
        if (l.greys.length > 6) l.greys.shift();
        if (tick % 5 === 0 && l.greys.length === 6) {
          flow = flowOf(l.greys[0], g, l.travel);
          l.travel = [0, 0];
        }
      }

      const sample: Sample = {
        at: now,
        ...(found !== undefined ? { face: found } : {}),
        ...lit,
        move,
        width: g.w,
        ...(mesh ? { eyes: mesh.eyes, yaw: mesh.yaw, roll: mesh.roll, gaze: mesh.gaze, smile: mesh.smile, lift: mesh.lift } : {}),
        ...(body !== undefined ? { body: body ? { cut: body.cut, span: body.span } : null } : {}),
        ...(body && l.shot.subject === "face" ? { ...(body.shoulders !== null ? { shoulders: body.shoulders } : {}), crossed: body.crossed } : {}),
        ...(hands !== undefined ? { hands } : {}),
        ...(things !== undefined ? { things } : {}),
        // The selfie camera looks the other way from the back one.
        ...(sense ? { lean: sense.lean, tip: sense.tip, pitch: l.front ? -sense.pitch : sense.pitch } : {}),
        ...(heard ? { db: heard.db, clipped: heard.clipped } : {}),
        ...(onFace ? { backlit: lit.light / Math.max(1, whole) } : {}),
        ...(flow ? { flow } : {}),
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
      const flat = avg((s) => s.pitch);
      const next = {
        light: (light === null ? "off" : light < 52 || (backlit !== null && backlit < 0.62) ? "bad" : light < 70 || (backlit !== null && backlit < 0.75) ? "warn" : "good") as Light,
        frame: (l.shot.subject !== "face" ? "off" : !onFace ? "warn" : "good") as Light,
        level: (lean === null || (flat !== null && Math.abs(flat) > 55) ? "off" : lean > 5 ? "bad" : lean > 2.5 ? "warn" : "good") as Light,
        eyes: (gaze === null || l.shot.subject !== "face" || l.skill.eyesOff ? "off" : gaze >= 0.55 ? "good" : gaze >= 0.35 ? "warn" : "bad") as Light,
        voice: (db === null || !l.shot.lines ? "off" : db > -2 ? "bad" : db > -45 ? "good" : "warn") as Light,
        lean: lean === null ? null : Math.round(lean),
      };
      const key = JSON.stringify(next);
      if (key !== lastLights) {
        lastLights = key;
        setLights(next);
      }
      // The shot as it is now, on the size ladder.
      if (tick % 5 === 0) {
        const seen = seenOver(l.samples.slice(-14), spec, false);
        const seenKey = `${seen.size}-${seen.focus}`;
        if (seenKey !== lastSeen) {
          lastSeen = seenKey;
          setSeenNow({ size: seen.size, focus: seen.focus });
        }
      }

      if (recording) {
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
        // The prompter follows the voice.
        if (l.shot.lines && l.ear) {
          const talk = speakingOf(l.taken);
          const nextPrompt = follow(l.prompt, !!talk[talk.length - 1], TICK / 1000, l.phrases);
          if (Math.floor(nextPrompt.at) !== Math.floor(l.prompt.at)) setWordAt(Math.floor(nextPrompt.at));
          l.prompt = nextPrompt;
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
          } else if (seconds >= rollFor(l.shot, l.skill) + 1.2) stop();
        }
        if (seconds >= 90) stop();
        return;
      }
      if (l.phase !== "watching" && l.phase !== "countdown") return;
      if (l.paused) return;

      const phone = isPhone();
      const held = phone ? { cameraWidth: window.innerWidth, cameraHeight: window.innerHeight } : { cameraWidth: el.videoWidth, cameraHeight: el.videoHeight };
      const lang = l.t.lang;
      // The same advice about the shot itself for a long while: still said, no longer holding back.
      const relax = !!l.matchKey && now - l.matchSince > PATIENCE;
      const said = advise(l.samples, l.shot, { ...held, phone, mirrored, aspect, faceCheck: !!(l.models?.face || l.detector), relax }, now, lang);
      if (MATCH.test(said.key)) {
        if (said.key !== l.matchKey) {
          l.matchKey = said.key;
          l.matchSince = now;
        }
      } else {
        l.matchKey = "";
        l.matchSince = 0;
      }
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
      const worthSaying = said.key !== "looking" && (!(said.ready && l.auto) || !!said.soft);
      if (!quiet && steady && worthSaying && (said.key !== l.spokenKey || (!said.ready && now - l.spokenAt > 7000)) && now - l.spokenAt > 2200) {
        l.spokenKey = said.key;
        l.spokenAt = now;
        handlers.current.onSay(said.ready && !said.soft ? (lang === "fr" ? "C'est bon. Filmez quand vous voulez." : "That looks right. Film when you're ready.") : said.say);
      }
      l.readySince = said.ready ? l.readySince || now : 0;
      // Something the detectors may have missed: a few seconds to fix it before rolling.
      if (l.auto && !quiet && said.ready && now - l.readySince > (said.soft ? 4500 : 900)) {
        setStage("countdown");
        setCount(COUNT_FROM);
        l.spokenKey = "ready";
        handlers.current.onSay(l.shot.lines && !l.skill.eyesOff ? (lang === "fr" ? "Parfait. On tourne. Regardez l'objectif." : "Perfect. Rolling. Eyes on the lens.") : lang === "fr" ? "Parfait. On tourne." : "Perfect. Rolling.");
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
  const isReady = (advice?.ready ?? false) && !advice?.soft;
  const shown = face && (mirrored ? { ...face, x: 1 - face.x - face.w } : face);
  const roomTight = advice?.key === "room" || (advice?.key === "tight" && shot.textRoom);
  // The prompter sits near the lens: at the top for the selfie camera or a computer's (both face
  // the person), at the bottom for a phone's back camera.
  const prompterTop = mirrored;
  const matchOff = !!advice && MATCH.test(advice.key);
  const current = phraseAt(phrases, wordAt);

  const dot: Record<Light, string> = { good: "bg-success", warn: "bg-warning", bad: "bg-danger", off: "bg-white/25" };
  const status = [
    { key: "shot", icon: <Clapperboard size={13} aria-hidden />, label: t("Shot", "Plan"), state: (matchOff ? (advice?.soft ? "warn" : "bad") : seenNow.size || seenNow.focus ? "good" : "off") as Light },
    { key: "light", icon: <Sun size={14} aria-hidden />, label: t("Light", "Lumière"), state: lights.light },
    { key: "frame", icon: <Square size={13} aria-hidden />, label: t("Frame", "Cadre"), state: lights.frame },
    { key: "level", icon: <Ruler size={14} aria-hidden />, label: lights.lean === null ? t("Level", "Niveau") : `${lights.lean}°`, state: lights.level },
    { key: "eyes", icon: <Eye size={14} aria-hidden />, label: t("Eyes", "Regard"), state: lights.eyes },
    { key: "voice", icon: <Mic size={14} aria-hidden />, label: t("Voice", "Voix"), state: lights.voice },
  ].filter((s) => s.state !== "off");

  // Above the whole desktop: a window's own transform would otherwise hold the camera inside it.
  return createPortal(
    <div className="director-camera fixed inset-x-0 top-0 z-[9600] flex h-dvh flex-col bg-black text-white" role="dialog" aria-label={t("Camera", "Caméra")}>
      {/* The top bar: close, the shot, the voice, the camera. */}
      <div className="director-camera-bar relative z-30 flex shrink-0 items-center gap-1.5 px-2.5 pt-[max(8px,env(safe-area-inset-top))] pb-1.5">
        <button type="button" onClick={onClose} disabled={recording} aria-label={t("Close the camera", "Fermer la caméra")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/12 disabled:opacity-40">
          <X size={19} aria-hidden />
        </button>
        <button type="button" onClick={() => onShot?.(-1)} disabled={recording || index === 0} aria-label={t("Previous shot", "Plan précédent")} className="flex h-10 w-8 shrink-0 items-center justify-center rounded-full text-white/80 disabled:opacity-25">
          <ChevronLeft size={20} aria-hidden />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-white/60 uppercase tabular-nums">{t(`Shot ${index + 1} of ${total}`, `Plan ${index + 1} sur ${total}`)}</p>
          <p className="truncate text-[15px] font-semibold">{shot.title}</p>
        </div>
        <button type="button" onClick={() => onShot?.(1)} disabled={recording || index === total - 1} aria-label={t("Next shot", "Plan suivant")} className="flex h-10 w-8 shrink-0 items-center justify-center rounded-full text-white/80 disabled:opacity-25">
          <ChevronRight size={20} aria-hidden />
        </button>
        <div className="relative shrink-0">
          <button type="button" onClick={() => setVoiceMenu((o) => !o)} aria-label={t("The director's voice", "La voix du réalisateur")} aria-expanded={voiceMenu} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12">
            {sound ? <Volume2 size={18} aria-hidden /> : <VolumeX size={18} aria-hidden />}
          </button>
          {voiceMenu && (
            <div className="glass-pop animate-pop-in absolute top-12 right-0 z-10 w-[230px] rounded-[16px] p-1.5 text-[13.5px] text-ink">
              <button type="button" onClick={() => onSound(!sound)} className="flex h-10 w-full items-center gap-2 rounded-[10px] px-2.5 text-left hover:bg-white/10">
                {sound ? <VolumeX size={15} aria-hidden /> : <Volume2 size={15} aria-hidden />} {sound ? t("Mute the director", "Couper la voix") : t("Turn the voice on", "Activer la voix")}
              </button>
              <div className="mx-2 my-1 h-px bg-white/10" />
              {!naturalVoices() && (
                <p className="px-2.5 py-1.5 text-[12px] leading-snug text-muted">{t("The natural voices are off for now: this device's voice speaks.", "Les voix naturelles sont coupées pour l'instant : la voix de l'appareil parle.")}</p>
              )}
              {VOICES.filter((v) => v.id === "device" || naturalVoices()).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    unlockSound();
                    chooseVoice(v.id);
                    setVoiceId(v.id);
                    setVoiceMenu(false);
                    if (!sound) onSound(true);
                    onSay(t("This is my voice on set.", "Voici ma voix sur le plateau."));
                  }}
                  className={cx("flex h-10 w-full items-center justify-between rounded-[10px] px-2.5 text-left hover:bg-white/10", (voiceId === v.id || (v.id === "device" && !naturalVoices())) && "text-accent")}
                >
                  {t(v)}
                  {(voiceId === v.id || (v.id === "device" && !naturalVoices())) && <span className="h-2 w-2 rounded-full bg-accent" aria-hidden />}
                </button>
              ))}
            </div>
          )}
        </div>
        <button type="button" onClick={switchCamera} disabled={recording} aria-label={t("Switch camera", "Changer de caméra")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/12 disabled:opacity-40">
          <SwitchCamera size={18} aria-hidden />
        </button>
      </div>

      {/* The script's shot: its size on the ladder (with where the picture is now), its angle and move. */}
      <div className="director-camera-shot flex shrink-0 items-center justify-center-safe gap-2 overflow-x-auto px-3 pb-2 [scrollbar-width:none]">
        <button type="button" onClick={() => setHowTo((o) => !o)} aria-expanded={showHowTo} className={cx("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold", showHowTo ? "bg-accent text-accent-ink" : "bg-accent/20 text-accent")}>
          <GraduationCap size={14} aria-hidden /> {t(skill.name)}
        </button>
        <SizeLadder asked={spec.size} seen={seenNow.size} />
        <ShotChips spec={spec} compact />
      </div>

      {/* The picture. */}
      <div className="director-camera-pic relative flex min-h-0 flex-1 items-center justify-center px-2">
        <div className={cx("relative max-h-full max-w-full overflow-hidden rounded-[18px] bg-black", recording && "ring-[3px] ring-danger")} style={{ aspectRatio: aspect.replace(":", " / "), height: aspect === "16:9" ? "auto" : "100%", width: aspect === "16:9" ? "100%" : "auto" }}>
          <video ref={video} muted playsInline autoPlay className={cx("absolute inset-0 h-full w-full object-cover", mirrored && "-scale-x-100")} />
          <span aria-hidden className="absolute inset-y-0 left-1/3 w-px bg-white/15" />
          <span aria-hidden className="absolute inset-y-0 left-2/3 w-px bg-white/15" />
          <span aria-hidden className="absolute inset-x-0 top-1/3 h-px bg-white/20" />
          <span aria-hidden className="absolute inset-x-0 top-2/3 h-px bg-white/15" />
          {/* A before/after: the before, faint, to line the after up on it. */}
          {ghost && !recording && !report && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ghost} alt="" aria-hidden className={cx("pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40", mirrored && "-scale-x-100")} />
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[11.5px] font-semibold whitespace-nowrap backdrop-blur">{t("Line it up with the before", "Alignez sur l'avant")}</span>
            </>
          )}
          {/* The ghost of the script's framing, until the shot is right. */}
          {!recording && !report && !isReady && phase === "watching" && <FrameGuide spec={spec} aspect={aspect} textRoom={shot.textRoom} className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-300" />}
          {shot.textRoom && (
            <span aria-hidden className={cx("absolute inset-x-0 top-0 flex items-start justify-center border-b border-dashed pt-1.5 text-[10px] font-semibold tracking-[0.12em] uppercase", roomTight ? "border-danger bg-danger/20" : "border-white/50 bg-white/[0.06]")} style={{ height: `${TEXT_ROOM * 100}%` }}>
              {t("text goes here", "le texte va ici")}
            </span>
          )}
          {shown && shot.subject === "face" && <span aria-hidden className={cx("absolute rounded-[12px] border-2 transition-all duration-150", isReady ? "border-success" : "border-white/70")} style={{ left: `${shown.x * 100}%`, top: `${shown.y * 100}%`, width: `${shown.w * 100}%`, height: `${shown.h * 100}%` }} />}

          {/* The status lights. */}
          {status.length > 0 && !recording && !setup && !showHowTo && (
            <ul className="absolute top-2.5 right-2.5 flex flex-col items-end gap-1.5" aria-label={t("What the director checks", "Ce que le réalisateur vérifie")}>
              {status.map((s) => (
                <li key={s.key} className="flex items-center gap-1.5 rounded-full bg-black/55 py-1 pr-2.5 pl-2 text-[11.5px] font-medium backdrop-blur max-sm:pr-2" title={s.label}>
                  <span className={cx("h-2 w-2 rounded-full", dot[s.state])} aria-hidden />
                  {s.icon}
                  {/* On a phone the light and its icon say enough: the picture stays clear. */}
                  <span className="max-sm:sr-only">{s.label}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Recording: the time; the countdown; "Action". */}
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
          {action && (
            <span className="director-action pointer-events-none absolute inset-0 flex flex-col items-center justify-center font-display text-[44px] font-bold tracking-[0.18em] uppercase" aria-live="assertive">
              {t("Action", "Action")}
              {!shot.lines && <span className="mt-2 px-6 text-center font-sans text-[17px] font-semibold tracking-normal normal-case">{t(skill.cue)}</span>}
            </span>
          )}

          {/* The prompter: the line to say, near the lens; while filming it follows the voice. */}
          {(shot.lines || shot.delivery) && !report && !setup && !showHowTo && (
            <div className={cx("absolute inset-x-2.5 rounded-[16px] bg-black/60 px-4 py-3 backdrop-blur-md", prompterTop ? "top-14" : "bottom-3")}>
              {shot.delivery && <p className="mb-1 text-[11px] font-semibold tracking-[0.12em] text-accent uppercase">{shot.delivery}</p>}
              {shot.lines &&
                (recording && phrases.ends.length > 1 ? (
                  <p className="text-[21px] leading-snug font-semibold @min-[40rem]:text-[24px]">
                    {/* The phrase being said (its words dim as they go by), and the next one, smaller. */}
                    {phrases.words.map((word, i) => {
                      const phrase = phraseAt(phrases, i);
                      if (phrase !== current && phrase !== current + 1) return null;
                      const firstOfNext = phrase === current + 1 && i === phrases.ends[current];
                      return (
                        <span key={i} className={cx(phrase === current ? (i < wordAt ? "text-white/45" : "text-white") : "text-[0.78em] text-white/55")}>
                          {firstOfNext && <br />}
                          {word}{" "}
                        </span>
                      );
                    })}
                  </p>
                ) : (
                  // Before rolling, the start of the line: the picture stays in view on a phone.
                  <p className="line-clamp-3 text-[17px] leading-snug font-semibold sm:text-[20px]">{spoken(shot.lines).replace(/\s+\/\s+/g, " ")}</p>
                ))}
            </div>
          )}

          {/* How a professional films this shot: the skill's steps. */}
          {showHowTo && (
            <button type="button" onClick={() => setHowTo(false)} className="animate-pop-in absolute inset-x-2.5 top-2.5 rounded-[18px] bg-[rgba(20,20,22,0.82)] p-3.5 text-left shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.2)] backdrop-blur-md" aria-label={t("Hide the how-to", "Masquer les conseils")}>
              <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-accent uppercase">
                <GraduationCap size={14} aria-hidden /> {t("The pro way", "Comme un pro")} · {t(skill.name)}
              </span>
              <ol className="mt-2 flex flex-col gap-1.5">
                {skill.steps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2 text-[14px] leading-snug">
                    <span className="mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-white text-[10.5px] font-bold text-black tabular-nums">{i + 1}</span>
                    {t(step)}
                  </li>
                ))}
              </ol>
            </button>
          )}

          {phase === "hearing" && (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 text-[15px] font-semibold backdrop-blur-sm">
              <span className="h-7 w-7 animate-spin rounded-full border-[3px] border-white/25 border-t-white" aria-hidden />
              {t("Checking your line against the script…", "Je compare votre réplique au script…")}
            </span>
          )}

          {/* Before the first take: the set, in three pictures. */}
          {setup && phase !== "failed" && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
              <section className="animate-pop-in w-full max-w-[340px] rounded-[22px] bg-[rgba(20,20,22,0.9)] p-4 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.2)]" aria-label={t("Before we roll", "Avant de tourner")}>
                <p className="text-center text-[12px] font-semibold tracking-[0.14em] text-white/60 uppercase">{t("Before we roll", "Avant de tourner")}</p>
                <ul className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    { icon: <Sparkles size={22} aria-hidden />, label: t("Wipe the lens", "Essuyez l'objectif") },
                    { icon: <BellOff size={22} aria-hidden />, label: t("Do Not Disturb", "Ne pas déranger") },
                    { icon: <Sun size={22} aria-hidden />, label: t("Face the light", "Face à la lumière") },
                  ].map((item) => (
                    <li key={item.label} className="flex flex-col items-center gap-2 rounded-[14px] bg-white/[0.07] px-1.5 py-3 text-center text-[12px] leading-tight font-medium">
                      <span className="text-accent">{item.icon}</span>
                      {item.label}
                    </li>
                  ))}
                </ul>
                <button type="button" onClick={ready} className="mt-3 h-12 w-full rounded-full bg-white text-[15px] font-semibold text-black">
                  {t("Ready", "Prêt")}
                </button>
              </section>
            </div>
          )}

          {/* The take's review, over the picture. */}
          {report && <div className="absolute inset-x-2 bottom-2 max-h-[78%] overflow-y-auto">{report}</div>}
        </div>
      </div>

      {/* One thing to fix, and the controls. */}
      <div className="director-camera-controls flex shrink-0 flex-col items-center gap-2.5 px-4 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))]">
        <p className={cx("min-h-[22px] max-w-[560px] text-center text-[15px] leading-snug font-semibold", isReady ? "text-success" : "text-white")} aria-live="polite">
          {recording ? (shot.lines ? t("Say your line. I stop a second after you finish.", "Dites votre réplique. J'arrête une seconde après la fin.") : t(skill.cue)) : phase === "starting" ? (slowStart ? t("Getting the director ready (the first time takes a moment)…", "Je me prépare (la première fois prend un moment)…") : t("Starting the camera…", "Démarrage de la caméra…")) : !report && !setup ? advice?.say : ""}
        </p>
        {!report && (
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => setAuto(!auto)} aria-pressed={auto} disabled={recording} className={cx("h-11 min-w-[66px] rounded-full px-3 text-[12px] font-semibold disabled:opacity-40", auto ? "bg-white text-black" : "bg-white/12 text-white")}>
              {auto ? t("Auto", "Auto") : t("Manual", "Manuel")}
            </button>
            {recording ? (
              <button type="button" onClick={stop} aria-label={t("Stop filming", "Arrêter de filmer")} className="flex h-[74px] w-[74px] items-center justify-center rounded-full border-4 border-white">
                <span className="h-7 w-7 rounded-[6px] bg-danger" aria-hidden />
              </button>
            ) : (
              <button type="button" onClick={record} disabled={(phase !== "watching" && phase !== "countdown") || setup} aria-label={t("Film now", "Filmer maintenant")} className="flex h-[74px] w-[74px] items-center justify-center rounded-full border-4 border-white disabled:opacity-40">
                <span className="h-[58px] w-[58px] rounded-full bg-danger" aria-hidden />
              </button>
            )}
            <span className="w-[66px]" aria-hidden />
          </div>
        )}
        {problem && phase !== "failed" && <p className="text-[12.5px] text-warning">{problem}</p>}
      </div>

      {/* The camera didn't open: why, the steps to allow it here, and the ways on. */}
      {phase === "failed" && <CameraHelp error={failure?.error ?? "Error"} tries={failure?.tries ?? 1} onRetry={retry} onCameraApp={onCameraApp} />}
    </div>,
    document.body,
  );
}
