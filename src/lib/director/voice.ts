// The director's voice: the browser's own speech, no service behind it. Speaking is extra: the
// words are always on the screen too, and the sound can be turned off. It speaks the person's
// language: a Québec French voice when the device has one, any French one otherwise.

import type { Lang } from "../i18n.ts";

const chosen: Partial<Record<Lang, SpeechSynthesisVoice>> = {};

// A natural voice of the device when it has one.
const LIKED: Record<Lang, string[]> = {
  en: ["Ava", "Samantha", "Allison", "Serena", "Daniel", "Google US English", "Microsoft Aria", "Microsoft Jenny"],
  fr: ["Amélie", "Amelie", "Chantal", "Microsoft Sylvie", "Microsoft Antoine", "Microsoft Jean", "Google français", "Thomas", "Audrey", "Aurélie"],
};

const tag = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");

function voice(lang: Lang): SpeechSynthesisVoice | null {
  const known = chosen[lang];
  if (known) return known;
  const voices = window.speechSynthesis.getVoices().filter((v) => tag(v).startsWith(lang));
  if (!voices.length) return null;
  const liked = (list: SpeechSynthesisVoice[]) => LIKED[lang].map((name) => list.find((v) => v.name.includes(name))).find(Boolean);
  let picked: SpeechSynthesisVoice | undefined;
  if (lang === "fr") {
    const quebec = voices.filter((v) => tag(v) === "fr-ca");
    picked = liked(quebec) ?? quebec[0] ?? liked(voices) ?? voices.find((v) => tag(v) === "fr-fr") ?? voices[0];
  } else {
    picked = liked(voices) ?? voices.find((v) => tag(v) === "en-us") ?? voices[0];
  }
  chosen[lang] = picked;
  return picked ?? null;
}

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

export function speak(text: string, handlers: { onStart?: () => void; onEnd?: () => void } = {}, lang: Lang = "en") {
  if (!canSpeak()) return void handlers.onEnd?.();
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const picked = voice(lang);
  if (picked) utterance.voice = picked;
  utterance.lang = picked?.lang ?? (lang === "fr" ? "fr-CA" : "en-US");
  utterance.rate = 0.96;
  utterance.onstart = () => handlers.onStart?.();
  utterance.onend = () => handlers.onEnd?.();
  utterance.onerror = () => handlers.onEnd?.();
  synth.speak(utterance);
}

export function hush() {
  if (canSpeak()) window.speechSynthesis.cancel();
}
