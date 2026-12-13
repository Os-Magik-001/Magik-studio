// The director watching the live camera: the last second of what it measured becomes one thing
// to fix, said like a person behind the camera would ("step back", "a little to your right"),
// or "hold it there" when the shot is right. The lines are the take's own (judge.ts), so a
// shot the live director is happy with is a take the judge keeps. Pure, so it can be tested.

import type { Lang } from "../i18n.ts";
import { BLOWN, DARK, SHAKY, TEXT_ROOM, framingFault, orientationFault } from "./judge.ts";
import type { Aspect, Measures, Shot } from "./types.ts";

export type Box = { x: number; y: number; w: number; h: number };

// One look at the live picture (about ten a second): the face when it was looked for (null:
// none found; undefined: not looked for this time), the light, and how far the picture moved
// since the look before, in pixels of a frame `width` wide.
export type Sample = { at: number; face?: Box | null; light: number; blown: number; contrast: number; side: number; move: [number, number] | null; width: number };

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
export function measuresOf(samples: Sample[], take: { seconds: number; width: number; height: number; noFaceCheck: boolean }): Measures {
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

  const light = median(recent.map((s) => s.light));
  if (light < DARK) return { key: "dark", say: w("It's too dark. Face a window or turn on a lamp.", "C'est trop sombre. Placez-vous face à une fenêtre ou allumez une lampe."), label: w("too dark", "trop sombre"), ready: false };
  if (median(recent.map((s) => s.blown)) > BLOWN) return { key: "blown", say: w("Too bright. Step out of the direct light.", "Trop de lumière. Sortez de la lumière directe."), label: w("too bright", "trop clair"), ready: false };

  if (shot.subject === "face" && watch.faceCheck) {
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

  const moves = recent.map((s) => s.move).filter((m): m is [number, number] => !!m);
  const width = recent.find((s) => s.width)?.width ?? 240;
  if (moves.length >= 4 && shakeOf(moves, width) > SHAKY) return { key: "shaky", say: w("Hold the phone steady, or rest it against something.", "Tenez le téléphone bien stable, ou appuyez-le contre quelque chose."), label: w("shaky", "instable"), ready: false };

  return { key: "ready", say: w("Good. Hold it there.", "Bien. Restez comme ça."), label: w("looks right", "c'est bon"), ready: true };
}
