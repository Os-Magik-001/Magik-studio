// The director's voice. A natural voice first (spoken by the AI Gateway through
// /api/director/voice, the same line kept by the browser after the first time); the device's own
// voice when that can't answer. Speaking is extra: the words are always on the screen too, and
// the sound can be turned off. Several voices to choose from; the choice is kept on the device.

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
// The natural voice failed (offline, not set up): the device speaks for the rest of the visit.
let cloudDown = false;
let current = 0;

const urlFor = (text: string, lang: Lang, voice: string) => `/api/director/voice?${new URLSearchParams({ text, lang, voice })}`;

// Lines said often are fetched ahead, so they come out at once.
export function warm(lines: string[], lang: Lang) {
  const voice = chosenVoice();
  if (voice === "device" || cloudDown) return;
  for (const text of lines.slice(0, 12)) void fetch(urlFor(text, lang, voice)).catch(() => {});
}

export function speak(text: string, handlers: { onStart?: () => void; onEnd?: () => void } = {}, lang: Lang = "en") {
  if (typeof window === "undefined") return;
  hush();
  const voice = chosenVoice();
  if (voice === "device" || cloudDown || typeof Audio === "undefined") return speakOnDevice(text, handlers, lang);
  const ticket = ++current;
  player ??= new Audio();
  const audio = player;
  let started = false;
  const fallBack = () => {
    if (ticket !== current) return;
    if (!started) {
      cloudDown = true;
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
  // A phone that hasn't been tapped yet refuses to play: that isn't the voice failing.
  audio.play().catch((e: unknown) => (e instanceof DOMException && e.name === "NotAllowedError" ? handlers.onEnd?.() : fallBack()));
}

export function hush() {
  current++;
  if (player) {
    player.pause();
    player.onended = player.onerror = player.onplaying = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}
