// The director watching the live camera: the last second of what it measured becomes one thing
// to fix, said like a person behind the camera would ("step back", "a little to your right"),
// or "hold it there" when the shot is right. The lines are the take's own (judge.ts), so a
// shot the live director is happy with is a take the judge keeps. Pure, so it can be tested.

import type { Lang } from "../i18n.ts";
import { BLOWN, DARK, SHAKY, TEXT_ROOM, framingFault, orientationFault } from "./judge.ts";
import type { Aspect, Measures, Shot } from "./types.ts";
import { EMPTY_PRO, type ProMeasures, type Voice } from "./pro.ts";
import { specOf, type Spec } from "./grammar.ts";
import { seenOver, shotAdvice, thingOf, type BodyCut, type Flow, type HandsSeen, type Thing } from "./recognize.ts";
import { skillFor } from "./skills.ts";

export type Box = { x: number; y: number; w: number; h: number };

// One look at the live picture (about ten a second): the face when it was looked for (null:
// none found; undefined: not looked for this time), the light, and how far the picture moved
// since the look before, in pixels of a frame `width` wide.
export type Sample = {
  at: number;
  face?: Box | null;
  light: number;
  blown: number;
  contrast: number;
  side: number;
  move: [number, number] | null;
  width: number;
  // The face mesh, when it runs: eye line height, head turn and tilt (degrees), eyes on the lens
  // (0 to 1), smile and eyebrows.
  eyes?: number;
  yaw?: number;
  roll?: number;
  gaze?: number;
  smile?: number;
  lift?: number;
  // The body, when it was looked at: shoulders' slope (degrees), arms crossed.
  shoulders?: number;
  crossed?: boolean;
  // The phone: off level and tipped up or down (degrees), from its motion sensors.
  lean?: number;
  tip?: number;
  // The microphone, dBFS, and whether it peaked.
  db?: number;
  clipped?: boolean;
  // The face's brightness against the whole frame's (below ~0.7: lit from behind).
  backlit?: number;
  // What the shot is (recognize.ts): where the frame cuts the body, the hands, the things in it,
  // the camera's elevation (degrees, -90 straight down), and the picture's motion over half a
  // second. Undefined: not read at this look; null: read, nothing found.
  body?: BodyCut | null;
  hands?: HandsSeen | null;
  things?: Thing[] | null;
  pitch?: number;
  flow?: Flow;
};

const median = (values: number[]) => {
  const sorted = [...values].sort((x, y) => x - y);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
};

// How much the picture shakes: what varies around a steady pan, the single wildest jump left
// out, as a share of the frame's width. The same measure as a take's check.
export function shakeOf(moves: [number, number][], width: number): number {
  if (!moves.length) return 0;
  const mx = moves.reduce((t, m) => t + m[0], 0) / moves.length;
  const my = moves.reduce((t, m) => t + m[1], 0) / moves.length;
  const spread = moves.map((m) => Math.hypot(m[0] - mx, m[1] - my)).sort((x, y) => x - y);
  const kept = spread.length > 3 ? spread.slice(0, -1) : spread;
  return Math.sqrt(kept.reduce((t, v) => t + v * v, 0) / kept.length) / Math.max(1, width);
}

// The detector frames the features, brow to chin: the whole head is about a third taller,
// most of it hair above the box.
const headHeight = (f: Box) => f.h * 1.35;
const roomAbove = (f: Box) => f.y - f.h * 0.33;

// A take's measures from the looks taken while it was recorded.
export function measuresOf(samples: Sample[], take: { seconds: number; width: number; height: number; noFaceCheck: boolean }, spec?: Spec): Measures {
  const looked = samples.filter((s) => s.face !== undefined);
  const faces = looked.map((s) => s.face).filter((f): f is Box => !!f);
  const rooms = faces.map(roomAbove).sort((x, y) => x - y);
  const width = samples.find((s) => s.width)?.width ?? 240;
  return {
    seconds: take.seconds,
    width: take.width,
    height: take.height,
    faceSeen: looked.length ? faces.length / looked.length : 0,
    faceHeight: faces.length ? median(faces.map(headHeight)) : null,
    // The tightest moments count: text sits above the head for the whole clip.
    headroom: rooms.length ? rooms[Math.floor(rooms.length * 0.25)] : null,
    light: median(samples.map((s) => s.light)),
    blown: median(samples.map((s) => s.blown)),
    contrast: median(samples.map((s) => s.contrast)),
    side: median(samples.map((s) => s.side)),
    shake: shakeOf(samples.map((s) => s.move).filter((m): m is [number, number] => !!m), width),
    noFaceCheck: take.noFaceCheck,
    pro: proOf(samples),
    ...(spec ? { seen: seenOver(samples, spec) } : {}),
  };
}

const values = (samples: Sample[], pick: (s: Sample) => number | undefined) => samples.map(pick).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
const mid = (list: number[]) => (list.length ? median(list) : null);
const share = (list: boolean[]) => (list.length ? list.filter(Boolean).length / list.length : null);
const spread = (list: number[]) => {
  if (list.length < 3) return null;
  const mean = list.reduce((a, b) => a + b, 0) / list.length;
  return Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / list.length);
};

// Speaking, by the microphone: above the room's own noise by a clear margin.
export function speakingOf(samples: Sample[]): boolean[] {
  const levels = values(samples, (s) => s.db);
  if (!levels.length) return [];
  const floor = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.15)];
  const gate = Math.max(-52, Math.min(-30, floor + 12));
  return samples.map((s) => typeof s.db === "number" && s.db > gate);
}

// The voice over a take: level while speaking, silence before the first word and after the last,
// still speaking at the very end (cut off), peaks.
export function voiceOf(samples: Sample[]): Voice | null {
  const talk = speakingOf(samples);
  if (!talk.length) return null;
  const t0 = samples[0].at;
  const tEnd = samples[samples.length - 1].at;
  const first = talk.indexOf(true);
  const last = talk.lastIndexOf(true);
  const speakingLevels = samples.filter((_, i) => talk[i]).map((s) => s.db!);
  // The last third of a second still has speech in it: the take stopped mid-word.
  const tailTalk = samples.filter((s, i) => s.at >= tEnd - 300 && talk[i]).length;
  return {
    level: mid(speakingLevels),
    speaking: talk.filter(Boolean).length / talk.length,
    leadIn: first >= 0 ? (samples[first].at - t0) / 1000 : null,
    tail: last >= 0 ? (tEnd - samples[last].at) / 1000 : null,
    cutOff: last >= 0 && tailTalk >= 2,
    clipped: samples.filter((s) => s.clipped).length >= 3,
  };
}

// The professional reads over a take (the speech is added once it has been heard).
export function proOf(samples: Sample[]): ProMeasures {
  const lifts = values(samples, (s) => (s.lift === undefined ? undefined : s.lift + (s.smile ?? 0) * 0.5));
  return {
    ...EMPTY_PRO,
    eyeContact: share(values(samples, (s) => s.gaze).map((g) => g >= 0.55)),
    headTurn: mid(values(samples, (s) => (s.yaw === undefined ? undefined : Math.abs(s.yaw)))),
    headTilt: mid(values(samples, (s) => (s.roll === undefined ? undefined : Math.abs(s.roll)))),
    eyeLine: mid(values(samples, (s) => s.eyes)),
    smile: mid(values(samples, (s) => s.smile)),
    expression: spread(lifts),
    shoulders: mid(values(samples, (s) => s.shoulders)),
    crossed: share(samples.filter((s) => s.crossed !== undefined).map((s) => !!s.crossed)),
    horizon: mid(values(samples, (s) => s.lean)),
    cameraTilt: mid(values(samples, (s) => s.tip)),
    backlit: mid(values(samples, (s) => s.backlit)),
    voice: voiceOf(samples),
  };
}

export type Advice = {
  // What is wrong ("dark", "tight"…), or "ready".
  key: string;
  // What the director says, and the few words on the picture.
  say: string;
  label: string;
  // Right enough to record on its own. A face shot with no face in view can still be recorded
  // by hand: some shots hide the face on purpose.
  ready: boolean;
  // Ready, but with something the detectors may have missed: the take waits a little longer.
  soft?: boolean;
};

export type Watch = {
  // The camera's own picture: on a phone held the wrong way, the director says to turn it.
  cameraWidth: number;
  cameraHeight: number;
  phone: boolean;
  // The preview is a mirror (the selfie camera): "your right" is the person's own right.
  mirrored: boolean;
  aspect: Aspect;
  // A face detector runs on this device.
  faceCheck: boolean;
  // The same shot advice has stood for a long while: it is still shown, but no longer holds the
  // take back (the recognition may be wrong; the person knows the shot).
  relax?: boolean;
};

// What to say about the last second of the live picture, in the person's language.
export function advise(samples: Sample[], shot: Shot, watch: Watch, now: number, lang: Lang = "en", span = 1200): Advice {
  const fr = lang === "fr";
  const w = (en: string, french: string) => (fr ? french : en);
  const recent = samples.filter((s) => now - s.at <= span);
  if (recent.length < 3) return { key: "looking", say: w("Let me look.", "Je regarde."), label: w("looking", "je regarde"), ready: false };

  if (watch.phone) {
    const turned = orientationFault(watch.aspect, watch.cameraWidth, watch.cameraHeight);
    if (turned === "upright") return { key: "upright", say: w("Turn the phone upright.", "Tenez le téléphone à la verticale."), label: w("turn it upright", "à la verticale"), ready: false };
    if (turned === "sideways") return { key: "sideways", say: w("Turn the phone on its side.", "Tournez le téléphone sur le côté."), label: w("turn it sideways", "sur le côté"), ready: false };
  }

  const spec = specOf(shot);
  const skill = skillFor(shot, spec);
  const light = median(recent.map((s) => s.light));
  if (light < DARK) return { key: "dark", say: w("It's too dark. Face a window or turn on a lamp.", "C'est trop sombre. Placez-vous face à une fenêtre ou allumez une lampe."), label: w("too dark", "trop sombre"), ready: false };
  if (median(recent.map((s) => s.blown)) > BLOWN) return { key: "blown", say: w("Too bright. Step out of the direct light.", "Trop de lumière. Sortez de la lumière directe."), label: w("too bright", "trop clair"), ready: false };
  const behind = mid(values(recent, (s) => s.backlit));
  if (shot.subject === "face" && behind !== null && behind < 0.62) return { key: "backlit", say: w("The light is behind you. Turn to face the window.", "La lumière est derrière vous. Tournez-vous face à la fenêtre."), label: w("backlit", "contre-jour"), ready: false };
  const lean = mid(values(recent, (s) => s.lean));
  const pitch = mid(values(recent, (s) => s.pitch));
  // Held flat for a shot from above, the phone has no horizon to level.
  const flat = pitch !== null && Math.abs(pitch) > 55;
  if (lean !== null && lean > 5 && !flat) return { key: "level", say: w("The phone is tilted. Hold it straight, level with the floor.", "Le téléphone penche. Tenez-le bien droit, à niveau."), label: w(`tilted ${Math.round(lean)}°`, `penché ${Math.round(lean)}°`), ready: false };
  // A building or a room: its walls and door frames must stand straight.
  if (skill.level && lean !== null && lean > 2.5 && !flat) return { key: "level", say: w("Straighten the phone a little: the walls must stand straight.", "Redressez un peu le téléphone : les murs doivent être bien droits."), label: w(`tilted ${Math.round(lean)}°`, `penché ${Math.round(lean)}°`), ready: false };

  // Someone walking in starts on an empty frame: no face yet is the shot, not a fault.
  if (shot.subject === "face" && watch.faceCheck && !skill.emptyStart) {
    const looked = recent.filter((s) => s.face !== undefined);
    const faces = looked.map((s) => s.face).filter((f): f is Box => !!f);
    if (looked.length >= 3 && faces.length / looked.length < 0.5) return { key: "noface", say: w("I can't see a face yet. Get in the frame, or press record if the shot hides it.", "Je ne vois pas encore de visage. Entrez dans le cadre, ou lancez l'enregistrement si le plan le cache."), label: w("no face in view", "aucun visage"), ready: false };
    if (faces.length) {
      const height = median(faces.map(headHeight));
      const room = [...faces.map(roomAbove)].sort((x, y) => x - y)[Math.floor(faces.length * 0.25)];
      const fault = framingFault(shot.framing, height);
      if (fault === "tight") return { key: "tight", say: shot.textRoom && room < TEXT_ROOM ? w("Too tight, and there's no room above the head for text. Step back.", "Trop serré, et il n'y a pas de place au-dessus de la tête pour le texte. Reculez.") : w("Too tight. Step back a little.", "Trop serré. Reculez un peu."), label: w("too tight", "trop serré"), ready: false };
      if (shot.textRoom && room < TEXT_ROOM) return { key: "room", say: w("Leave room above the head for the text. Tilt the phone up a little, or step back.", "Laissez de la place au-dessus de la tête pour le texte. Inclinez un peu le téléphone vers le haut, ou reculez."), label: w("room for text", "place pour le texte"), ready: false };
      if (!shot.textRoom && room < 0) return { key: "cut", say: w("The top of the head is cut off. Tilt the phone up a little.", "Le haut de la tête est coupé. Inclinez un peu le téléphone vers le haut."), label: w("head cut off", "tête coupée"), ready: false };
      if (fault === "far") return { key: "far", say: w("Come a little closer.", "Rapprochez-vous un peu."), label: w("too far", "trop loin"), ready: false };
      // Off to one side: the face's middle, as the person sees it on the screen.
      const middle = median(faces.map((f) => f.x + f.w / 2));
      const seen = watch.mirrored ? 1 - middle : middle;
      if (seen < 0.2 || seen > 0.8) {
        const left = seen < 0.2;
        const say = watch.mirrored
          ? w(`Move a little to your ${left ? "right" : "left"}.`, `Déplacez-vous un peu vers votre ${left ? "droite" : "gauche"}.`)
          : w(`Turn the phone a little to the ${left ? "left" : "right"}.`, `Tournez un peu le téléphone vers la ${left ? "gauche" : "droite"}.`);
        return { key: left ? "left" : "right", say, label: w("off to the side", "décentré"), ready: false };
      }
    }
  }

  // The script's shot: what it is of, how big, the angle (recognize.ts).
  const match = shotAdvice(recent, spec, { phone: watch.phone, mirrored: watch.mirrored }, lang);
  if (match) return { ...match, ready: !!watch.relax || !!match.soft };

  // A product goes in the middle of the frame.
  if (skill.centered) {
    const middles = recent.map((s) => (s.things ? thingOf(s.things, spec) : null)).filter((t): t is Thing => !!t).map((t) => t.box.x + t.box.w / 2);
    if (middles.length >= 3) {
      const middle = median(middles);
      if (middle < 0.3 || middle > 0.7) return { key: "center", say: w("Put it in the middle of the frame.", "Mettez-le au centre du cadre."), label: w("in the middle", "au centre"), ready: true, soft: true };
    }
  }

  if (shot.subject === "face" && shot.framing !== "wide") {
    const eyes = mid(values(recent, (s) => s.eyes));
    if (eyes !== null && eyes > 0.58) return { key: "eyeline", say: w("Raise the phone to eye level: your eyes go a third of the way down.", "Montez le téléphone à hauteur des yeux : vos yeux au tiers du haut."), label: w("raise the phone", "montez le téléphone"), ready: false };
    const tip = mid(values(recent, (s) => s.tip));
    // With the phone's elevation known, the angle was judged above against the script's own.
    if (tip !== null && tip > 25 && pitch === null && spec.angle === "eye") return { key: "tip", say: w("Hold the phone straight up, not tipped toward the floor or the ceiling.", "Tenez le téléphone bien vertical, sans l'incliner vers le sol ou le plafond."), label: w("phone tipped", "téléphone incliné"), ready: false };
    const crossed = share(recent.filter((s) => s.crossed !== undefined).map((s) => !!s.crossed));
    if (crossed !== null && crossed > 0.6) return { key: "arms", say: w("Uncross your arms: open hands look confident.", "Décroisez les bras : des mains ouvertes donnent confiance."), label: w("arms crossed", "bras croisés"), ready: false };
  }

  const moves = recent.map((s) => s.move).filter((m): m is [number, number] => !!m);
  const width = recent.find((s) => s.width)?.width ?? 240;
  if (moves.length >= 4 && shakeOf(moves, width) > SHAKY) return { key: "shaky", say: w("Hold the phone steady, or rest it against something.", "Tenez le téléphone bien stable, ou appuyez-le contre quelque chose."), label: w("shaky", "instable"), ready: false };
  // A small detail, or the same frame twice: stiller than usual.
  if (skill.still && moves.length >= 4 && shakeOf(moves, width) > SHAKY * 0.6) return { key: "shaky", say: w("Brace your elbows and hold very still.", "Appuyez vos coudes et restez très immobile."), label: w("hold still", "immobile"), ready: false };

  return { key: "ready", say: w("Good. Hold it there.", "Bien. Restez comme ça."), label: w("looks right", "c'est bon"), ready: true };
}
