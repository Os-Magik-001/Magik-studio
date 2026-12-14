// The director's eye: what a take's measurements mean for the shot that was asked for. Pure,
// so the same take always gets the same answer, and the rules can be tested on their own.

import type { Lang } from "../i18n.ts";
import type { Aspect, Finding, Framing, Measures, Shot, Verdict } from "./types.ts";
import { review, type Score } from "./pro.ts";
import { specOf } from "./grammar.ts";
import { checkShot } from "./recognize.ts";
import { skillFor } from "./skills.ts";

// Text cards sit above the head: they need this much of the frame's height.
export const TEXT_ROOM = 0.12;

// Too dark, blown out, shaky: the same lines for a take and for the live camera.
export const DARK = 52;
export const BLOWN = 0.14;
export const SHAKY = 0.011;
export const WOBBLE = 0.0055;

// A face of this height (share of the frame, the whole head) against the framing asked for.
// A close shot is meant to be tight; a medium one is too tight when the face fills it.
export function framingFault(framing: Framing, faceHeight: number): "tight" | "far" | null {
  const read = framingOf(faceHeight);
  if ((framing === "medium" && read === "tight") || (framing === "wide" && read !== "wide" && faceHeight > 0.2)) return "tight";
  if ((framing === "close" && faceHeight < 0.2) || (framing === "medium" && read === "wide" && faceHeight < 0.09)) return "far";
  return null;
}

// The picture's shape for the video: vertical (9:16), square, or wide (16:9).
export function orientationFault(aspect: Aspect, width: number, height: number): "upright" | "sideways" | null {
  if (aspect === "9:16" && width > height) return "upright";
  if (aspect === "16:9" && height > width) return "sideways";
  return null;
}

// How a face's size in the frame reads.
export function framingOf(faceHeight: number): "tight" | "medium" | "wide" {
  if (faceHeight >= 0.34) return "tight";
  return faceHeight >= 0.13 ? "medium" : "wide";
}

const KEEPERS = ["That's the one.", "That's a keeper.", "Good. That one works.", "Yes. Keep that one."];
const KEEPERS_FR = ["C'est la bonne.", "Celle-là, on la garde.", "Bien. Celle-là fonctionne.", "Oui. Gardez celle-là."];

// A take's badge and note are saved with it in English ("too tight", "a little shaky"); the
// screens show them in the person's language with takeWords().
const WORDS_FR: Record<string, string> = {
  "good shot": "bonne prise",
  "kept anyway": "gardée quand même",
  "too tight": "trop serré",
  "no room for text": "pas de place pour le texte",
  "too far": "trop loin",
  "too short": "trop court",
  "too dark": "trop sombre",
  "too bright": "trop clair",
  shaky: "instable",
  sideways: "à l'horizontale",
  upright: "à la verticale",
  "a little shaky": "un peu instable",
  "long: trim it": "longue : à raccourcir",
  long: "longue",
  "too wide": "trop large",
  "not the shot": "pas le bon plan",
  angle: "angle",
  "no move": "sans mouvement",
  "a little tight": "un peu serré",
  "a little wide": "un peu large",
  "camera drifts": "la caméra bouge",
  "off script": "hors texte",
  "too quiet": "trop faible",
  "cut off": "mots coupés",
  "eyes away": "regard ailleurs",
  tilted: "penché",
  "slightly tilted": "un peu penché",
  backlit: "contre-jour",
  "filed here": "classée ici",
};

export function takeWords(text: string, lang: Lang): string {
  if (lang !== "fr") return text;
  return text
    .split(", ")
    .map((part) => WORDS_FR[part] ?? (part.endsWith(" not seen") ? `${part.slice(0, -9)} non vu` : part))
    .join(", ");
}

// The verdict's `say` and its findings are in `lang`; its badge and note stay in English (they
// are saved with the take: see takeWords).
export function judge(m: Measures, shot: Shot, takeNumber = 1, aspect: Aspect = "9:16", lang: Lang = "en"): Verdict {
  const fr = lang === "fr";
  const w = (en: string, french: string) => (fr ? french : en);
  const pct = (v: number) => `${Math.round(v * 100)}${fr ? " %" : "%"}`;
  const skill = skillFor(shot);
  const secs = (v: number) => (fr ? `${v.toFixed(1).replace(".", ",")} s` : `${v.toFixed(1)}s`);
  const findings: Finding[] = [];
  // The first thing wrong is the one to fix: one instruction at a time.
  let fault: { badge: string; say: string } | null = null;
  const fail = (badge: string, say: string) => {
    fault ??= { badge, say };
  };
  let note: string | null = null;

  const turned = orientationFault(aspect, m.width, m.height);
  if (turned === "upright") fail("sideways", w("The phone is on its side. Turn it upright and film it again.", "Le téléphone est à l'horizontale. Tenez-le à la verticale et refaites la prise."));
  else if (turned === "sideways") fail("upright", w("This video is wide. Turn the phone on its side and film it again.", "Cette vidéo est à l'horizontale. Tournez le téléphone sur le côté et refaites la prise."));

  const short = m.seconds < Math.max(2, shot.hold - 1);
  findings.push({ key: "length", label: w("Length", "Durée"), value: secs(m.seconds), ok: !short, note: short ? w(`hold it for ${shot.hold} seconds`, `tenez le plan ${shot.hold} secondes`) : undefined });
  if (short) {
    const n = Math.max(1, Math.round(m.seconds));
    fail("too short", w(`That was ${n} second${n === 1 ? "" : "s"}. Hold it for ${shot.hold}, then stop.`, `C'était ${n} seconde${n <= 1 ? "" : "s"}. Tenez le plan ${shot.hold} secondes, puis arrêtez.`));
  }

  const dark = m.light < DARK;
  const blown = m.blown > BLOWN;
  const hard = m.contrast > 62;
  const side = Math.abs(m.side) > 0.12;
  const lightWord = fr ? `${hard ? "dure" : "douce"}, ${side ? "de côté" : "de face"}` : `${hard ? "hard" : "soft"}, ${side ? "from the side" : "from the front"}`;
  findings.push({ key: "light", label: w("Light", "Lumière"), value: dark ? w("too dark", "trop sombre") : blown ? w("blown out", "surexposée") : lightWord, ok: !dark && !blown });
  if (dark) fail("too dark", w("It's too dark. Face a window or turn on a lamp, and do it again.", "C'est trop sombre. Placez-vous face à une fenêtre ou allumez une lampe, puis recommencez."));
  else if (blown) fail("too bright", w("The light is blown out. Step out of the direct light and do it again.", "La lumière est trop forte. Sortez de la lumière directe et recommencez."));

  if (shot.subject === "face" && !m.noFaceCheck) {
    if (m.faceHeight === null) {
      // Many shots hide the face on purpose (head down, hands over the eyes): no face in any
      // frame isn't a fault, the framing just can't be measured.
      findings.push({ key: "framing", label: w("Framing", "Cadrage"), value: w("not checked", "non vérifié"), ok: true, note: w("no face in view to measure", "aucun visage à mesurer") });
    } else {
      const read = framingOf(m.faceHeight);
      const fault = framingFault(shot.framing, m.faceHeight);
      const tooTight = fault === "tight";
      const tooFar = fault === "far";
      const readWord = fr ? { tight: "serré", medium: "moyen", wide: "large" }[read] : read;
      findings.push({ key: "framing", label: w("Framing", "Cadrage"), value: readWord, ok: !tooTight && !tooFar });
      const room = m.headroom ?? 0;
      const cramped = shot.textRoom && room < TEXT_ROOM;
      findings.push({ key: "headroom", label: w("Headroom", "Espace au-dessus"), value: pct(Math.max(0, room)), ok: !cramped, note: shot.textRoom ? (cramped ? w(`needs ${pct(TEXT_ROOM)} or more for text`, `il faut ${pct(TEXT_ROOM)} ou plus pour le texte`) : w("room for text", "place pour le texte")) : undefined });
      if (tooTight) fail("too tight", cramped ? w("The shot is too tight, and there's no room above your head for text. Step back and do it again.", "Le plan est trop serré et il n'y a pas de place au-dessus de votre tête pour le texte. Reculez et recommencez.") : w("The shot is too tight. Step back and do it again.", "Le plan est trop serré. Reculez et recommencez."));
      else if (cramped) fail("no room for text", w("There's no room above your head for text. Tilt the phone up a little, or step back, and do it again.", "Il n'y a pas de place au-dessus de votre tête pour le texte. Inclinez un peu le téléphone vers le haut, ou reculez, puis recommencez."));
      else if (tooFar) fail("too far", w("You're too far away. Come closer to the camera and do it again.", "Vous êtes trop loin. Rapprochez-vous de la caméra et recommencez."));
    }
  }

  // The script's shot, as recognised in the take: what it is of, how big, the angle, the move.
  const shotCheck = m.seen ? checkShot(m.seen, specOf(shot), lang) : null;
  if (shotCheck) {
    findings.push({ key: "shot", label: w("Shot", "Plan"), value: shotCheck.value, ok: shotCheck.ok });
    if (shotCheck.retake) fail(shotCheck.retake.badge, shotCheck.retake.say);
  }

  // A face that fills the frame moves the whole picture when the person does: it takes more
  // before that counts as the phone shaking. A camera walking with the action sways by design; a
  // small detail or a before/after must be stiller than usual.
  const slack = (m.faceHeight !== null && m.faceHeight > 0.3 ? 2.2 : 1) * (skill.sway ?? 1) * (skill.still ? 0.75 : 1);
  const shaky = m.shake > SHAKY * slack;
  const wobble = !shaky && m.shake > WOBBLE * slack;
  findings.push({ key: "steadiness", label: w("Steadiness", "Stabilité"), value: shaky ? w("shaky", "instable") : wobble ? w("a little shaky", "un peu instable") : w("steady", "stable"), ok: !shaky });
  if (shaky) fail("shaky", w("It's shaky. Rest the phone against something and film it again.", "L'image bouge. Appuyez le téléphone contre quelque chose et refaites la prise."));
  else if (wobble) note = "a little shaky";

  if (!fault && m.seconds > Math.max(20, shot.hold * 4)) note = note ? `${note}, long` : "long: trim it";

  // The craft: script, voice, eyes, body, emotion, horizon, light on the face.
  const pro = m.pro ? review(m.pro, shot, lang, { eyesOff: skill.eyesOff }) : null;
  const scores: Score[] = pro?.scores ?? [];
  // The picture's own checks become scores too, so every take reads the same way.
  const has = (key: Score["key"]) => scores.some((s) => s.key === key);
  const lightFinding = findings.find((f) => f.key === "light");
  if (lightFinding && !has("light")) scores.push({ key: "light", score: lightFinding.ok ? 90 : 35, value: lightFinding.value });
  const steady = findings.find((f) => f.key === "steadiness");
  if (steady) scores.push({ key: "steady", score: shaky ? 35 : wobble ? 70 : 100, value: steady.value });
  const framed = findings.find((f) => f.key === "framing");
  if (framed && !has("frame")) scores.push({ key: "frame", score: framed.ok ? 95 : 40, value: framed.value });
  if (shotCheck) scores.push({ key: "shot", score: shotCheck.score, value: shotCheck.value });
  const ORDER: Score["key"][] = ["shot", "script", "eyes", "emotion", "voice", "pace", "body", "confidence", "frame", "light", "steady", "edit"];
  scores.sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));

  const found = (fault ?? pro?.retake ?? null) as { badge: string; say: string } | null;
  const order = ["shot", "framing", "headroom", "light", "steadiness", "length"];
  findings.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  // A retake starts with what went well, then the one note: how a director keeps people going.
  if (found) {
    const strength = PRAISE_ORDER.map((key) => scores.find((sc) => sc.key === key && sc.score >= 85)).find(Boolean);
    const words = strength ? PRAISE[strength.key] : undefined;
    const praise = words ? (fr ? words.fr : words.en) : null;
    const say = praise ? `${praise} ${w("One thing:", "Une chose :")} ${found.say.charAt(0).toLowerCase()}${found.say.slice(1)}` : found.say;
    return { good: false, badge: found.badge, say, findings, note: null, scores };
  }
  const keepers = fr ? KEEPERS_FR : KEEPERS;
  const keeper = keepers[(takeNumber - 1) % keepers.length];
  const notes = [note, shotCheck?.note, pro?.note].filter(Boolean).join(", ") || null;
  const tip = shotCheck?.tip ?? pro?.tip ?? null;
  // A keeper, with the one thing to do even better next time, as a director would say it.
  return { good: true, badge: "good shot", say: tip ? `${keeper} ${tip}` : keeper, findings, note: notes, scores };
}

// What went well, said first when a take is done again.
const PRAISE_ORDER: Score["key"][] = ["eyes", "emotion", "voice", "light", "steady"];
const PRAISE: Partial<Record<Score["key"], { en: string; fr: string }>> = {
  eyes: { en: "Great eye contact.", fr: "Super regard caméra." },
  emotion: { en: "Nice energy.", fr: "Belle énergie." },
  voice: { en: "Your voice is clear.", fr: "Votre voix est claire." },
  light: { en: "The light is good.", fr: "La lumière est belle." },
  steady: { en: "Nice and steady.", fr: "Bien stable." },
};
