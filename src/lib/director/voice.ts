// The director's voice. A natural voice first (spoken by the AI Gateway through
// /api/director/voice, the same line kept by the browser after the first time); the device's own
// voice when that can't answer. Speaking is extra: the words are always on the screen too, and
// the sound can be turned off. Several voices to choose from; the choice is kept on the device.
//
// An iPhone lets a page speak only once a tap has started it, so whether the natural voice answers
// is asked when the film opens (checkVoice), never in the middle of a tap, and every tap that can
// start the director calls unlockSound() first: then the device's voice is always free to speak.

import type { Lang } from "../i18n.ts";

export const VOICES = [
  { id: "ash", en: "Calm director", fr: "Réalisateur calme" },
  { id: "coral", en: "Warm coach", fr: "Coach chaleureuse" },
  { id: "onyx", en: "Deep and steady", fr: "Grave et posé" },
  { id: "nova", en: "Bright and upbeat", fr: "Vive et positive" },
  { id: "sage", en: "Soft and gentle", fr: "Douce et posée" },
  { id: "device", en: "This device's voice", fr: "Voix de l'appareil" },
] as const;
export type VoiceId = (typeof VOICES)[number]["id"];

const KEY = "magik.director.voice";
export function chosenVoice(): VoiceId {
  try {
    const v = localStorage.getItem(KEY);
    if (VOICES.some((x) => x.id === v)) return v as VoiceId;
  } catch {}
  return "ash";
}
export function chooseVoice(id: VoiceId) {
  try {
    localStorage.setItem(KEY, id);
  } catch {}
}

// ---------------------------------------------------------------- the device's voice

const deviceVoice: Partial<Record<Lang, SpeechSynthesisVoice>> = {};
const LIKED: Record<Lang, string[]> = {
  en: ["Ava (Premium)", "Ava (Enhanced)", "Zoe (Premium)", "Evan (Enhanced)", "Ava", "Samantha", "Google US English", "Microsoft Aria", "Microsoft Jenny"],
  fr: ["Amélie (Premium)", "Amélie (Enhanced)", "Amélie", "Amelie", "Chantal", "Microsoft Sylvie", "Google français", "Thomas", "Audrey"],
};
const tag = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");

function pickDevice(lang: Lang): SpeechSynthesisVoice | null {
  if (deviceVoice[lang]) return deviceVoice[lang]!;
  const voices = window.speechSynthesis.getVoices().filter((v) => tag(v).startsWith(lang));
  if (!voices.length) return null;
  const liked = (list: SpeechSynthesisVoice[]) => LIKED[lang].map((name) => list.find((v) => v.name.includes(name))).find(Boolean);
  const local = voices.filter((v) => tag(v) === (lang === "fr" ? "fr-ca" : "en-us"));
  const picked = liked(local) ?? liked(voices) ?? local[0] ?? voices[0];
  deviceVoice[lang] = picked;
  return picked ?? null;
}

export const canSpeak = () => typeof window !== "undefined" && ("speechSynthesis" in window || typeof Audio !== "undefined");

function speakOnDevice(text: string, handlers: { onStart?: () => void; onEnd?: () => void }, lang: Lang) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return void handlers.onEnd?.();
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const picked = pickDevice(lang);
  if (picked) utterance.voice = picked;
  utterance.lang = picked?.lang ?? (lang === "fr" ? "fr-CA" : "en-US");
  utterance.rate = 1;
  utterance.onstart = () => handlers.onStart?.();
  utterance.onend = () => handlers.onEnd?.();
  utterance.onerror = () => handlers.onEnd?.();
  synth.speak(utterance);
}

// ---------------------------------------------------------------- the natural voice

// One player for every line: a phone lets it play once a tap has started it (Start).
let player: HTMLAudioElement | null = null;
// Whether the natural voice answers: not known yet, it does, or it doesn't (offline, not set up,
// the service refusing). Until it is known to answer, the device speaks.
let cloud: "unknown" | "up" | "down" = "unknown";
let asking: Promise<void> | null = null;
const DOWN = "magik.director.voice-down";
let current = 0;

const urlFor = (text: string, lang: Lang, voice: string) => `/api/director/voice?${new URLSearchParams({ text, lang, voice })}`;
const naturalVoice = () => {
  const v = chosenVoice();
  return v === "device" ? "ash" : v;
};

// Asked once a visit, when a film opens: a line the director says on every film, so the answer is
// also the first line kept by the browser. A "no" lasts for the visit (this tab).
export function checkVoice(lang: Lang): Promise<void> {
  if (typeof window === "undefined" || cloud !== "unknown") return Promise.resolve();
  try {
    if (sessionStorage.getItem(DOWN)) {
      cloud = "down";
      return Promise.resolve();
    }
  } catch {}
  asking ??= fetch(urlFor(lang === "fr" ? "Parfait. On tourne." : "Perfect. Rolling.", lang, naturalVoice()))
    .then((r) => (r.ok ? "up" : "down"), () => "down" as const)
    .then((answer) => {
      cloud = answer;
      if (answer === "down") {
        try {
          sessionStorage.setItem(DOWN, "1");
        } catch {}
      }
    });
  return asking;
}
// Whether the natural voices (and the speech-to-text of the same service) can be used: false
// only once they are known not to answer.
export const naturalVoices = () => cloud !== "down";

// A silent instant of sound (a valid empty wav), played from a tap to open the player.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

// First thing in a tap that can start the director (Start, the camera, a voice chosen): the phone
// then lets the device's voice speak, and the natural voice's player play, for the rest of the
// visit, whatever is said later and however long after the tap.
export function unlockSound() {
  if (typeof window === "undefined") return;
  if ("speechSynthesis" in window) {
    const quiet = new SpeechSynthesisUtterance(" ");
    quiet.volume = 0;
    window.speechSynthesis.speak(quiet);
  }
  if (typeof Audio !== "undefined") {
    player ??= new Audio();
    if (player.paused) {
      player.src = SILENCE;
      void player.play().catch(() => {});
    }
  }
}

// Lines said often are fetched ahead, so they come out at once.
export function warm(lines: string[], lang: Lang) {
  const voice = chosenVoice();
  if (voice === "device" || cloud !== "up") return;
  for (const text of lines.slice(0, 12)) void fetch(urlFor(text, lang, voice)).catch(() => {});
}

export function speak(text: string, handlers: { onStart?: () => void; onEnd?: () => void } = {}, lang: Lang = "en") {
  if (typeof window === "undefined") return;
  hush();
  const voice = chosenVoice();
  if (voice === "device" || cloud !== "up" || typeof Audio === "undefined") return speakOnDevice(text, handlers, lang);
  const ticket = ++current;
  player ??= new Audio();
  const audio = player;
  let started = false;
  // The line didn't come: the device says it, and says the rest of the visit too.
  const fallBack = () => {
    if (ticket !== current) return;
    if (!started) {
      cloud = "down";
      speakOnDevice(text, handlers, lang);
    } else handlers.onEnd?.();
  };
  audio.onplaying = () => {
    if (ticket !== current) return;
    started = true;
    handlers.onStart?.();
  };
  audio.onended = () => ticket === current && handlers.onEnd?.();
  audio.onerror = fallBack;
  audio.src = urlFor(text, lang, voice);
  // A phone that hasn't let the player play yet: the device says this line (it was opened by the
  // tap), and the natural voice is tried again on the next one.
  audio.play().catch((e: unknown) => {
    if (ticket !== current) return;
    if (e instanceof DOMException && e.name === "NotAllowedError") speakOnDevice(text, handlers, lang);
    else fallBack();
  });
}

export function hush() {
  current++;
  if (player) {
    player.pause();
    player.onended = player.onerror = player.onplaying = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}
