// The director's professional eye on a take, beyond the picture: did the person say the script,
// at what pace, how loud, with fillers or cut words; did they look into the lens, stand open and
// square, show the emotion the line asks for; is the horizon level, the face lit from the front.
// Each becomes a score, and the one thing that most needs fixing becomes the note. Pure: the same
// measurements always give the same review, and the rules are tested on their own.

import type { Lang } from "../i18n.ts";
import type { Shot } from "./types.ts";

// What the take measured beyond the picture (filled while filming, the speech after it).
export type ProMeasures = {
  // Share of looks where the eyes were on the lens, and how far the head turned or tilted.
  eyeContact: number | null;
  headTurn: number | null;
  headTilt: number | null;
  // Where the eye line sat in the frame (0 top, 1 bottom).
  eyeLine: number | null;
  // Smile (0 to 1) on average, and how much the face moved (energy).
  smile: number | null;
  expression: number | null;
  // Shoulders' slope in degrees, and the share of looks with crossed arms.
  shoulders: number | null;
  crossed: number | null;
  // The phone: off level (horizon) and tipped up or down, in degrees.
  horizon: number | null;
  cameraTilt: number | null;
  // The face's brightness against the whole frame's (below ~0.7: lit from behind).
  backlit: number | null;
  voice: Voice | null;
  speech: Speech | null;
};

export type Voice = {
  // Median level while speaking, dBFS (-60 silent, 0 the loudest).
  level: number | null;
  // Share of the take with speech, silence before the first word and after the last.
  speaking: number;
  leadIn: number | null;
  tail: number | null;
  // Still speaking when the take stopped: the last words are cut.
  cutOff: boolean;
  // Peaks hitting the top: the sound is distorted.
  clipped: boolean;
};

export type Speech = {
  heard: string;
  // Share of the script's words said, in order; the words that were missed.
  coverage: number | null;
  missing: string[];
  fillers: number;
  wordsPerSecond: number | null;
};

export const EMPTY_PRO: ProMeasures = {
  eyeContact: null,
  headTurn: null,
  headTilt: null,
  eyeLine: null,
  smile: null,
  expression: null,
  shoulders: null,
  crossed: null,
  horizon: null,
  cameraTilt: null,
  backlit: null,
  voice: null,
  speech: null,
};

// ---------------------------------------------------------------- the script, word for word

// "Léa: Bonjour !" and "VO: ..." lose their speaker; accents, case and punctuation go; "c'est"
// becomes "c est", the same on both sides.
const SPEAKER = /^\s*[\p{Lu}][\p{L}'’.\- ]{0,22}(?:\s*\((?:[Vv][Oo]|[Oo][Ff][Ff]|[Vv]oix [Oo]ff)\))?\s*:\s*/u;

// The line as it is said: each speaker's name taken off ("Léa (VO): ..." -> "...").
export const spoken = (text: string) =>
  text
    .split("\n")
    .map((line) => line.replace(SPEAKER, "").trim())
    .filter(Boolean)
    .join(" ");
export function wordsOf(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.replace(SPEAKER, ""))
    .join(" ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’']/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

const FILLERS = new Set(["euh", "heu", "hum", "hmm", "um", "uh", "uhm", "erm", "er", "ah", "bah", "ben", "genre", "tse", "like"]);

// How much of the script was said, in its order (the longest common run of words), which words
// were left out (grouped as they come), and how many fillers were said.
export function scriptMatch(expected: string, heard: string): { coverage: number | null; missing: string[]; fillers: number } {
  const want = wordsOf(expected);
  const got = wordsOf(heard);
  const fillers = got.filter((w) => FILLERS.has(w)).length;
  if (!want.length) return { coverage: null, missing: [], fillers };
  const said = got.filter((w) => !FILLERS.has(w));
  // Longest common subsequence, with the words of the script it used.
  const dp: number[][] = Array.from({ length: want.length + 1 }, () => new Array(said.length + 1).fill(0));
  for (let i = want.length - 1; i >= 0; i--) {
    for (let j = said.length - 1; j >= 0; j--) {
      dp[i][j] = near(want[i], said[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const used = new Array(want.length).fill(false);
  for (let i = 0, j = 0; i < want.length && j < said.length; ) {
    if (near(want[i], said[j])) {
      used[i] = true;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  const missing: string[] = [];
  let run: string[] = [];
  want.forEach((w, i) => {
    if (!used[i]) run.push(w);
    else if (run.length) {
      missing.push(run.join(" "));
      run = [];
    }
  });
  if (run.length) missing.push(run.join(" "));
  return { coverage: dp[0][0] / want.length, missing, fillers };
}

// The same word, or near enough for speech-to-text ("croissants" / "croissant").
function near(a: string, b: string) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4) return false;
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  return l.startsWith(s) && l.length - s.length <= 2;
}

// ---------------------------------------------------------------- the review

export type ScoreKey = "shot" | "frame" | "light" | "steady" | "eyes" | "body" | "emotion" | "voice" | "pace" | "script" | "edit" | "confidence";
export type Score = { key: ScoreKey; score: number; value: string };

// What the line asks of the face, from the words the scriptwriter used for its delivery.
function wantedMood(shot: Shot): "smile" | "serious" | "energy" | null {
  const text = `${shot.delivery ?? ""} ${shot.feeling ?? ""}`;
  if (/(?<!\p{L})(serious|calm|sincere|emotional|sad|grave|s[ée]rieu|calme|sinc[èe]re|[ée]mo|triste|pos[ée])/iu.test(text)) return "serious";
  if (/(?<!\p{L})(energ|excit|dynam|punch|hype|[ée]nerg|enthousias|intense)/iu.test(text)) return "energy";
  if (/(?<!\p{L})(warm|smil|happy|joy|fun|friendly|chaleur|souri|joyeu|heureu|amus|dr[ôo]le|complice|accueill)/iu.test(text)) return "smile";
  return null;
}

const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(n)));

export type ProReview = {
  scores: Score[];
  // The thing that needs a retake, or a tip for a take that is kept, in the person's language.
  retake: { badge: string; say: string } | null;
  tip: string | null;
  // Kept, with something the editor should know (English, saved with the take).
  note: string | null;
};

// `eyesOff`: the shot's skill puts the eyes off the lens (an interview answer, a reaction, a moment
// caught): looking away is right there, and looking into the lens is the note.
export function review(p: ProMeasures, shot: Shot, lang: Lang = "en", how: { eyesOff?: boolean } = {}): ProReview {
  const fr = lang === "fr";
  const w = (en: string, french: string) => (fr ? french : en);
  const pct = (v: number) => `${Math.round(v * 100)}${fr ? " %" : "%"}`;
  const scores: Score[] = [];
  let retake: ProReview["retake"] = null;
  const fail = (badge: string, say: string) => {
    retake ??= { badge, say };
  };
  const tips: string[] = [];
  const notes: string[] = [];
  const face = shot.subject === "face";
  const lines = (shot.lines ?? "").trim();

  // The script: said, in order, without fillers.
  const sp = p.speech;
  if (lines && sp && sp.coverage !== null) {
    scores.push({ key: "script", score: clamp(sp.coverage * 100 - sp.fillers * 4), value: pct(sp.coverage) });
    if (sp.coverage < 0.75) {
      const gap = sp.missing.slice(0, 2).map((m) => `« ${m} »`).join(fr ? " et " : " and ");
      fail(
        "off script",
        gap
          ? w(`Some of the script is missing: ${gap}. Say the line as written and we go again.`, `Il manque une partie du texte : ${gap}. Dites la réplique telle qu'écrite et on la refait.`)
          : w("That's not quite the script. Say the line as written and we go again.", "Ce n'est pas tout à fait le texte. Dites la réplique telle qu'écrite et on la refait."),
      );
    } else if (sp.coverage < 0.92 && sp.missing.length) tips.push(w(`Almost word for word: you skipped « ${sp.missing[0]} ».`, `Presque mot pour mot : vous avez sauté « ${sp.missing[0]} ».`));
    if (sp.fillers >= 2) tips.push(w(`${sp.fillers} fillers ("um", "uh"): a short pause works better.`, `${sp.fillers} hésitations (« euh ») : une courte pause passe mieux.`));
  }

  // The voice: heard clearly, not distorted, not cut at the end.
  const v = p.voice;
  if (lines && v) {
    const level = v.level ?? -60;
    const quiet = v.speaking < 0.08 || level < -40;
    scores.push({ key: "voice", score: clamp(quiet ? 30 : v.clipped ? 55 : 100 - Math.max(0, -30 - level) * 4), value: quiet ? w("too quiet", "trop faible") : v.clipped ? w("distorted", "saturée") : w("clear", "claire") });
    if (quiet) fail("too quiet", w("I can barely hear you. Come closer to the phone and speak up.", "Je vous entends à peine. Rapprochez-vous du téléphone et parlez plus fort."));
    else if (v.clipped) tips.push(w("The sound saturates: step back a little from the phone.", "Le son sature : reculez un peu du téléphone."));
    // For the edit: a breath of silence before the first word and after the last.
    const clean = !v.cutOff && (v.leadIn ?? 1) >= 0.3 && (v.tail ?? 1) >= 0.3;
    scores.push({ key: "edit", score: v.cutOff ? 30 : clean ? 100 : 70, value: v.cutOff ? w("words cut", "mots coupés") : clean ? w("clean cuts", "coupes propres") : w("tight cuts", "coupes serrées") });
    if (v.cutOff) fail("cut off", w("The last words are cut. Wait one second after your line before we stop.", "Les derniers mots sont coupés. Attendez une seconde après votre réplique avant d'arrêter."));
    else if ((v.leadIn ?? 1) < 0.3) tips.push(w("Wait a beat after the start before speaking: it gives the editor room.", "Attendez un temps après le départ avant de parler : ça donne de la marge au montage."));
  }

  // The pace: a natural speed (about 2 to 3.2 words a second), and the line fits in the shot.
  if (lines && sp?.wordsPerSecond) {
    const wps = sp.wordsPerSecond;
    const takes = wordsOf(lines).length / wps;
    const slow = wps < 1.7 || takes > shot.hold + 1.5;
    const fast = wps > 3.6;
    const off = wps < 2 ? 2 - wps : wps > 3.2 ? wps - 3.2 : 0;
    scores.push({ key: "pace", score: clamp(100 - off * 45 - (takes > shot.hold + 1.5 ? 20 : 0)), value: slow ? w("slow", "lent") : fast ? w("fast", "rapide") : w("natural", "naturel") });
    if (slow) tips.push(w("Pick up the pace a little: say it like you'd say it to a friend.", "Prenez un peu plus de rythme : dites-le comme à un ami."));
    else if (fast) tips.push(w("Slow down a touch and let the key word land.", "Ralentissez un peu et laissez tomber le mot clé."));
  }

  // The eyes: on the lens for a line said to camera; beside it, on the person asking, in an interview.
  if (face && p.eyeContact !== null && how.eyesOff) {
    if (lines && p.eyeContact > 0.7) tips.push(w("Look at the person asking, just beside the lens, not into it.", "Regardez la personne qui pose les questions, juste à côté de l'objectif, pas dedans."));
  } else if (face && p.eyeContact !== null) {
    scores.push({ key: "eyes", score: clamp(p.eyeContact * 100), value: pct(p.eyeContact) });
    if (lines && p.eyeContact < 0.45) fail("eyes away", w("Your eyes drifted off the lens. Look right into the camera, like into someone's eyes, and we go again.", "Votre regard a quitté l'objectif. Regardez droit dans la caméra, comme dans les yeux de quelqu'un, et on la refait."));
    else if (lines && p.eyeContact < 0.7) tips.push(w("Keep your eyes on the lens through the whole line.", "Gardez les yeux sur l'objectif pendant toute la réplique."));
  }

  // The body: open and square to the camera.
  if (face && (p.shoulders !== null || p.crossed !== null)) {
    const crossed = (p.crossed ?? 0) > 0.4;
    const leaning = (p.shoulders ?? 0) > 9;
    const turned = (p.headTurn ?? 0) > 22;
    scores.push({ key: "body", score: clamp(100 - (crossed ? 40 : 0) - (leaning ? 25 : 0) - (turned ? 25 : 0)), value: crossed ? w("arms crossed", "bras croisés") : leaning ? w("leaning", "penché") : turned ? w("turned away", "de biais") : w("open", "ouvert") });
    if (crossed) tips.push(w("Uncross your arms: open hands read as confident.", "Décroisez les bras : des mains ouvertes donnent confiance."));
    else if (leaning) tips.push(w("Stand straight, shoulders level.", "Tenez-vous droit, les épaules à niveau."));
    else if (turned) tips.push(w("Face the camera square on.", "Mettez-vous bien face à la caméra."));
  }

  // The emotion the line asks for.
  const mood = wantedMood(shot);
  if (face && p.smile !== null) {
    const energy = p.expression ?? 0;
    const smiling = p.smile >= 0.22;
    const ok = mood === "smile" ? smiling : mood === "serious" ? p.smile < 0.6 : mood === "energy" ? energy >= 0.08 : energy >= 0.04 || smiling;
    scores.push({ key: "emotion", score: clamp(ok ? 85 + Math.min(15, energy * 100) : 45), value: smiling ? w("smiling", "souriant") : energy >= 0.08 ? w("lively", "expressif") : w("flat", "neutre") });
    if (!ok && lines) {
      // Something to do, not a feeling to show: people can play an action, not an emotion.
      if (mood === "smile") tips.push(w("Say it like you're letting a friend in on a secret.", "Dites-le comme si vous confiiez un secret à une amie."));
      else if (mood === "serious") tips.push(w("Say it to reassure one worried client, right there in the lens.", "Dites-le pour rassurer un client inquiet, là, dans l'objectif."));
      else tips.push(w("Say it to convince me to come today, and lean on the key word.", "Dites-le pour me convaincre de venir aujourd'hui, en appuyant sur le mot clé."));
    }
  }

  // The picture, as a director of photography would: horizon, angle, light from the front.
  if (p.horizon !== null) {
    scores.push({ key: "frame", score: clamp(100 - Math.max(0, p.horizon - 2) * 10), value: p.horizon > 4 ? w(`tilted ${Math.round(p.horizon)}°`, `penché de ${Math.round(p.horizon)}°`) : w("level", "droit") });
    if (p.horizon > 7) fail("tilted", w(`The phone is tilted ${Math.round(p.horizon)}°. Hold it straight and we go again.`, `Le téléphone penche de ${Math.round(p.horizon)}°. Tenez-le bien droit et on la refait.`));
    else if (p.horizon > 4) notes.push("slightly tilted");
  }
  if (face && p.eyeLine !== null && shot.framing !== "wide" && (p.eyeLine > 0.56 || p.eyeLine < 0.2)) {
    tips.push(p.eyeLine > 0.56 ? w("Raise the phone to eye level: your eyes should sit a third of the way down.", "Montez le téléphone à hauteur des yeux : vos yeux doivent être au tiers supérieur.") : w("Lower the phone a little: your eyes are too close to the top.", "Baissez un peu le téléphone : vos yeux sont trop près du haut."));
  }
  if (p.cameraTilt !== null && p.cameraTilt > 22 && face) tips.push(w("Hold the phone straight up, at eye level, not tipped up or down.", "Tenez le téléphone bien vertical, à hauteur des yeux, sans l'incliner."));
  if (face && p.backlit !== null) {
    const behind = p.backlit < 0.72;
    scores.push({ key: "light", score: clamp(behind ? 40 + p.backlit * 40 : 95), value: behind ? w("backlit", "contre-jour") : w("on the face", "sur le visage") });
    if (p.backlit < 0.6) fail("backlit", w("The light is behind you: your face is in shadow. Turn to face the window and we go again.", "La lumière est derrière vous : votre visage est dans l'ombre. Tournez-vous face à la fenêtre et on la refait."));
    else if (behind) tips.push(w("Turn a little toward the light: your face is a bit dark.", "Tournez-vous un peu vers la lumière : votre visage est un peu sombre."));
  }

  // Confidence: eyes, voice, few fillers, an open body, a steady pace.
  if (face && lines) {
    const parts: number[] = [];
    if (p.eyeContact !== null && !how.eyesOff) parts.push(p.eyeContact * 100);
    if (v) parts.push(v.speaking < 0.08 ? 20 : clamp(100 - Math.max(0, -28 - (v.level ?? -60)) * 4));
    if (sp) parts.push(clamp(100 - sp.fillers * 18));
    const body = scores.find((s) => s.key === "body");
    if (body) parts.push(body.score);
    const pace = scores.find((s) => s.key === "pace");
    if (pace) parts.push(pace.score);
    if (parts.length >= 2) {
      const c = clamp(parts.reduce((a, b) => a + b, 0) / parts.length);
      scores.push({ key: "confidence", score: c, value: c >= 80 ? w("confident", "assuré") : c >= 60 ? w("almost there", "presque") : w("hesitant", "hésitant") });
      if (c < 60 && !tips.length) tips.push(w("Talk to one person you like behind the lens, not to a crowd.", "Parlez à une seule personne que vous aimez, derrière l'objectif, pas à une foule."));
    }
  }
  return { scores, retake, tip: tips[0] ?? null, note: notes.length ? notes.join(", ") : null };
}
