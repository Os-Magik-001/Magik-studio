// The director's voice: the browser's own speech, no service behind it. Speaking is extra: the
// words are always on the screen too, and the sound can be turned off.

let chosen: SpeechSynthesisVoice | null | undefined;

function voice(): SpeechSynthesisVoice | null {
  if (chosen !== undefined && chosen !== null) return chosen;
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  if (!voices.length) return null;
  // A natural voice of the device when it has one.
  const liked = ["Ava", "Samantha", "Allison", "Serena", "Daniel", "Google US English", "Microsoft Aria", "Microsoft Jenny"];
  chosen = liked.map((name) => voices.find((v) => v.name.includes(name))).find(Boolean) ?? voices.find((v) => v.lang === "en-US") ?? voices[0];
  return chosen;
}

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

export function speak(text: string, handlers: { onStart?: () => void; onEnd?: () => void } = {}) {
  if (!canSpeak()) return void handlers.onEnd?.();
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const picked = voice();
  if (picked) utterance.voice = picked;
  utterance.lang = picked?.lang ?? "en-US";
  utterance.rate = 0.96;
  utterance.onstart = () => handlers.onStart?.();
  utterance.onend = () => handlers.onEnd?.();
  utterance.onerror = () => handlers.onEnd?.();
  synth.speak(utterance);
}

export function hush() {
  if (canSpeak()) window.speechSynthesis.cancel();
}
