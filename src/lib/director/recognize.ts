// The director recognising the shot in front of it, the way a script supervisor reads a frame:
// how big it is (where the frame cuts the body: chest, waist, knees, head to toe), what it is of
// (a person, hands, a thing, a place), the phone's angle (eye level, from above, from below), and
// how the camera moved over a take (still, pan, push in…). Then, against the script's shot: one
// thing to change before filming, or what a take got wrong, and which shot of the script a take
// really is. Pure: the same reads always give the same answer, tested on their own.

import type { Lang } from "../i18n.ts";
import { ANGLE_HOW, MOVE_HOW, MOVE_NAME, PROP_NAME, SIZES, SIZE_CUT, SIZE_NAME, cutOf, sizeSteps, specOf, type Angle, type Focus, type Move, type Size, type Spec } from "./grammar.ts";
import type { Shot } from "./types.ts";

export type Box = { x: number; y: number; w: number; h: number };
// The lowest part of a body still in the frame: where the frame cuts the person.
export type Cut = "head" | "shoulders" | "elbows" | "hips" | "knees" | "ankles";
// A person's body: where the frame cuts it, how tall the person stands in it (0 to 1), and the
// head's height and top read from the body (shoulders, neck, ears) when the pose model saw them.
export type BodyCut = { cut: Cut; span: number; head?: { h: number; top: number } | null };
export type HandsSeen = { n: number; box: Box };
export type Thing = { label: string; score: number; box: Box };
// The picture's motion over a short while: across (dx, dy, in frame widths and heights) and in
// scale (above 1: the picture grows, the camera moves in).
export type Flow = { dx: number; dy: number; scale: number };

// What one look at the picture read. Undefined: not read this time; null: read, none found.
export type Reads = {
  face?: Box | null;
  body?: BodyCut | null;
  hands?: HandsSeen | null;
  things?: Thing[] | null;
  // The camera's elevation in degrees: 0 level, -90 straight down, 90 straight up.
  pitch?: number;
};

// What a take, or the last second, shows.
export type Seen = {
  focus: Focus | null;
  size: Size | null;
  angle: Angle | null;
  move: Move | null;
  // The script's things that were seen (by their prop ids), and the ones looked for but not seen.
  props: string[];
  missing: string[];
};

const headOf = (f: Box) => f.h * 1.35;
const big = (b: Box) => Math.max(b.w, b.h);
const area = (b: Box) => b.w * b.h;

function mode<T>(list: T[]): T | null {
  const counts = new Map<T, number>();
  for (const v of list) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: T | null = null;
  let n = 0;
  for (const [v, c] of counts)
    if (c > n) {
      best = v;
      n = c;
    }
  return best;
}
const median = (values: number[]) => {
  const sorted = [...values].sort((x, y) => x - y);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
};

// ---------------------------------------------------------------- one look

// A person's size, the way a camera operator reads it: where the bottom of the frame falls on the
// body, counted in head heights below the top of the head. Under 1.3 heads it cuts the chin (just
// the eyes), 2.2 the neck and shoulders (the face), 3 the chest, 5.1 the waist and lap, 6.7 the
// knees, 9.5 the feet; past that the person is small in a view of the place. A table or a desk
// hiding the legs doesn't change it, nor a phone held a little high. The head comes from the face
// model, else from the body. What the pose model sees low in the frame sets a floor: feet in it is
// head to toe at least, knees in it is from the knees up at least.
// Trained on labelled frames of real shoots (src/lib/director/training): see trained.test.ts.
export const HEADS: [Size, number][] = [
  ["ecu", 1.3],
  ["cu", 2.2],
  ["mcu", 2.99],
  ["ms", 5.12],
  ["mws", 6.71],
  ["ws", 9.5],
];
export function personSize(face: Box | null | undefined, body: BodyCut | null | undefined): Size | null {
  const head = face ? { h: headOf(face), top: face.y - face.h * 0.33 } : (body?.head ?? null);
  const counted = head && head.h > 0 ? (HEADS.find(([, most]) => (1 - head.top) / head.h < most)?.[0] ?? "ews") : null;
  if (body?.cut === "ankles") return body.span >= 0.38 ? "ws" : "ews";
  if (body?.cut === "knees" && (!counted || SIZES.indexOf(counted) < SIZES.indexOf("mws"))) return "mws";
  if (counted) return counted;
  if (!body) return null;
  return body.cut === "hips" || body.cut === "elbows" ? "ms" : body.cut === "shoulders" ? "mcu" : "cu";
}

// Hands and things: how much of the frame they fill (the detector's box runs a little larger
// than the thing itself).
export const handsSize = (h: HandsSeen): Size => (big(h.box) >= 0.85 ? "ecu" : big(h.box) >= 0.38 ? "cu" : big(h.box) >= 0.24 ? "mcu" : "ms");
export const thingSize = (b: Box): Size => (big(b) >= 0.9 ? "ecu" : big(b) >= 0.55 ? "cu" : big(b) >= 0.32 ? "mcu" : big(b) >= 0.16 ? "ms" : "ws");

// What the object detector boxes the whole frame with: the table under the plate, the counter
// behind the cup, a crowd's tent read as a boat. Never the thing a shot is of, unless asked for.
const SURFACES = new Set(["dining table", "bed", "couch", "bench", "oven", "sink", "refrigerator", "boat", "surfboard", "airplane", "umbrella", "train", "bus", "kite"]);
const subjectThing = (things: Thing[]) => things.filter((t) => t.label !== "person" && !SURFACES.has(t.label) && t.score >= 0.4).sort((a, b) => area(b.box) - area(a.box))[0] ?? null;

const propSeen = (things: Thing[], labels: string[]) => things.filter((t) => labels.includes(t.label) && t.score >= 0.32).sort((a, b) => area(b.box) - area(a.box))[0] ?? null;

// The thing the shot is of in a look: the script's prop when it names one, else the biggest thing.
export const thingOf = (things: Thing[], spec: Pick<Spec, "props">) => (spec.props.length ? (spec.props.map((p) => propSeen(things, p.labels)).find(Boolean) ?? null) : subjectThing(things));

// What a look shows, whatever was asked.
export function focusOf(r: Reads): Focus | null {
  if (r.face === undefined && r.body === undefined && r.hands === undefined && r.things === undefined) return null;
  // The head's size from the face, or from the body when the face is hidden (a mask, a hood).
  const head = r.face ? headOf(r.face) : (r.body?.head?.h ?? 0);
  if (head >= 0.3) return "person";
  const size = personSize(r.face, r.body);
  // Hands near the lens, unless they are someone's hands in a shot that shows their knees or feet.
  const framed = r.body?.cut === "knees" || r.body?.cut === "ankles";
  if (r.hands && big(r.hands.box) >= 0.3 && head < 0.15 && !framed) return "hands";
  if (size === "ws" || size === "ews") return "place";
  if (size) return "person";
  const thing = r.things ? subjectThing(r.things) : null;
  if (thing && big(thing.box) >= 0.3) return "object";
  if (r.hands) return "hands";
  return "place";
}

// The size of what the shot is of, at one look. Undefined: nothing read for it this time.
export function sizeFor(r: Reads, spec: Spec): Size | null | undefined {
  if (spec.focus === "hands") return r.hands === undefined ? undefined : r.hands ? handsSize(r.hands) : null;
  if (spec.focus === "object") {
    if (r.things === undefined) return undefined;
    if (!r.things) return null;
    const own = thingOf(r.things, spec);
    return own ? thingSize(own.box) : null;
  }
  if (r.face === undefined && r.body === undefined) return undefined;
  return personSize(r.face, r.body);
}

// The camera's elevation as an angle.
export const angleOf = (pitch: number): Angle => (pitch < -58 ? "top" : pitch < -10 ? "high" : pitch > 12 ? "low" : "eye");

// ---------------------------------------------------------------- a take, or the last second

export function seenOver(looks: (Reads & { flow?: Flow; move?: [number, number] | null; width?: number })[], spec: Spec, track = true): Seen {
  const focus = mode(looks.map(focusOf).filter((f): f is Focus => !!f));
  const sizes = looks.map((r) => sizeFor(r, spec)).filter((s): s is Size => !!s);
  const pitches = looks.map((r) => r.pitch).filter((p): p is number => typeof p === "number");
  const pitch = median(pitches);
  const thingLooks = looks.filter((r) => r.things !== undefined);
  const props: string[] = [];
  const missing: string[] = [];
  for (const p of spec.props) {
    if (thingLooks.length < 2) continue;
    const share = thingLooks.filter((r) => r.things && propSeen(r.things, p.labels)).length / thingLooks.length;
    (share >= 0.2 ? props : missing).push(p.id);
  }
  return { focus, size: sizes.length >= 2 ? mode(sizes) : null, angle: pitch === null ? null : angleOf(pitch), move: track ? moveOf(looks) : null, props, missing };
}

// How the camera moved over a take: the picture's travel, summed, and its growth.
export function moveOf(looks: { flow?: Flow; move?: [number, number] | null; width?: number }[]): Move | null {
  const moves = looks.filter((l) => l.move && l.width);
  const flows = looks.map((l) => l.flow).filter((f): f is Flow => !!f);
  if (moves.length < 8) return null;
  const across = Math.abs(moves.reduce((t, l) => t + l.move![0] / l.width!, 0));
  const down = Math.abs(moves.reduce((t, l) => t + l.move![1] / l.width!, 0));
  const growth = flows.reduce((t, f) => t + Math.log(Math.max(0.5, Math.min(2, f.scale))), 0);
  if (growth >= Math.log(1.12) && growth > across * 0.4) return "push";
  if (growth <= -Math.log(1.12) && -growth > across * 0.4) return "pull";
  if (across >= 0.3 && across >= down) return "pan";
  if (down >= 0.25) return "tilt";
  if (across < 0.12 && down < 0.12 && Math.abs(growth) < Math.log(1.06)) return "static";
  return "handheld";
}

// ---------------------------------------------------------------- what to say before filming

// `soft`: what the detectors may simply miss (gloved or half-seen hands, a thing seen from an odd
// side): said, and the take waits a little longer, but it isn't held back.
export type ShotAdvice = { key: string; say: string; label: string; soft?: boolean };

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
// "la tasse" -> "la", "les fleurs" -> "les", "le four" or "l'assiette" -> "le".
const pronoun = (frenchName: string) => (frenchName.startsWith("les ") ? "les" : frenchName.startsWith("la ") || /^l'(assiette|horloge)/.test(frenchName) ? "la" : "le");

// One thing to change so the picture becomes the script's shot, from the last second of looks;
// null when it already is (one size either way is close enough to film).
export function shotAdvice(looks: Reads[], spec: Spec, ctx: { phone: boolean; mirrored: boolean }, lang: Lang = "en"): ShotAdvice | null {
  const fr = lang === "fr";
  const w = (en: string, french: string) => (fr ? french : en);
  const cut = (s: Size) => (fr ? SIZE_CUT[s].fr : SIZE_CUT[s].en);
  const prop = (id: string) => (PROP_NAME[id] ? (fr ? PROP_NAME[id].fr : PROP_NAME[id].en) : id);

  // The angle, from the phone's own sensors.
  const pitch = median(looks.map((r) => r.pitch).filter((p): p is number => typeof p === "number"));
  if (ctx.phone && pitch !== null) {
    if (spec.angle === "top" && pitch > -55) return { key: "angle-top", say: w("This one is from above: hold the phone flat over it, pointing straight down.", "Celui-ci se filme du dessus : tenez le téléphone à plat au-dessus, pointé droit vers le bas."), label: w("from above", "du dessus") };
    if (spec.angle === "high" && pitch > -8) return { key: "angle-high", say: w("A high angle: raise the phone and point it down a little.", "Une plongée : montez le téléphone et pointez-le un peu vers le bas."), label: w("point it down", "pointez vers le bas") };
    if (spec.angle === "low" && pitch < 6) return { key: "angle-low", say: w("A low angle: lower the phone and point it up a little.", "Une contre-plongée : baissez le téléphone et pointez-le un peu vers le haut."), label: w("point it up", "pointez vers le haut") };
    if (spec.angle === "eye" && (spec.focus === "person" || spec.focus === "place")) {
      if (pitch < -28) return { key: "angle-down", say: w("The phone points down. Bring it up to eye level, straight.", "Le téléphone pointe vers le bas. Montez-le à hauteur des yeux, bien droit."), label: w("eye level", "hauteur des yeux") };
      if (pitch > 24) return { key: "angle-up", say: w("The phone points up. Bring it to eye level, straight.", "Le téléphone pointe vers le haut. Mettez-le à hauteur des yeux, bien droit."), label: w("eye level", "hauteur des yeux") };
    }
  }

  // What the shot is of.
  if (spec.focus === "hands") {
    const read = looks.filter((r) => r.hands !== undefined);
    if (read.length >= 3 && read.filter((r) => r.hands).length / read.length < 0.35) {
      const faceBig = looks.filter((r) => r.face && headOf(r.face) >= 0.25).length / Math.max(1, looks.length) >= 0.5;
      return faceBig
        ? { key: "focus-hands", say: w("This shot is on the hands, not the face. Point the camera at the hands.", "Ce plan est sur les mains, pas sur le visage. Pointez la caméra sur les mains."), label: w("show the hands", "les mains") }
        : { key: "no-hands", say: w("I don't see the hands yet. Bring them into the frame.", "Je ne vois pas encore les mains. Amenez-les dans le cadre."), label: w("no hands yet", "pas de mains"), soft: true };
    }
  }
  if (spec.focus === "object" && spec.props.length) {
    const read = looks.filter((r) => r.things !== undefined);
    if (read.length >= 2) {
      const seen = spec.props.some((p) => read.filter((r) => r.things && propSeen(r.things, p.labels)).length / read.length >= 0.3);
      if (!seen) {
        const name = prop(spec.props[0].id);
        return { key: `prop-${spec.props[0].id}`, say: w(`I don't see ${name} yet. Bring it into the frame.`, `Je ne vois pas encore ${name}. Amenez-${pronoun(name)} dans le cadre.`), label: w(`where's ${name}?`, `${name} ?`), soft: true };
      }
    }
  }
  if (spec.focus === "place") {
    const close = looks.filter((r) => {
      const s = personSize(r.face, r.body);
      return s && SIZES.indexOf(s) <= SIZES.indexOf("mcu");
    }).length;
    const read = looks.filter((r) => r.face !== undefined || r.body !== undefined).length;
    if (read >= 3 && close / read >= 0.6) return { key: "focus-place", say: w("This is the shot of the place. Step back and show all of it.", "C'est le plan du lieu. Reculez et montrez-le en entier."), label: w("show the place", "montrez le lieu") };
  }

  // How big: two sizes off or more.
  const sizes = looks.map((r) => sizeFor(r, spec)).filter((s): s is Size => !!s);
  if (sizes.length >= 3) {
    const seen = mode(sizes)!;
    const steps = sizeSteps(spec.size, seen);
    if (Math.abs(steps) >= 2) {
      const tighter = steps < 0;
      const label = tighter ? w("too tight", "trop serré") : w("too wide", "trop large");
      if (spec.focus === "person")
        return tighter
          ? { key: "size-tight", say: w(`Step back: frame ${cut(spec.size)}.`, `Reculez : cadrez ${cut(spec.size)}.`), label }
          : { key: "size-wide", say: w(`Come closer: frame ${cut(spec.size)}.`, `Rapprochez-vous : cadrez ${cut(spec.size)}.`), label };
      if (spec.focus === "place") return tighter ? { key: "size-tight", say: w("Step back to show the whole place.", "Reculez pour montrer tout le lieu."), label } : null;
      if (tighter) return { key: "size-tight", say: w("A little further back: show a bit more around it.", "Un peu plus loin : montrez un peu plus autour."), label };
      const what = spec.focus === "hands" ? w("the hands", "les mains") : spec.props.length ? prop(spec.props[0].id) : w("the detail", "le détail");
      const fills = fr ? (what.startsWith("les ") ? "remplissent" : "remplit") : what.endsWith("s") && what !== "the glass" ? "fill" : "fills";
      return { key: "size-wide", say: w(`Get closer: ${what} ${fills} the frame.`, `Rapprochez-vous : ${what} ${fills} le cadre.`), label };
    }
  }
  return null;
}

// ---------------------------------------------------------------- a take against the script

export type ShotCheck = {
  ok: boolean;
  value: string;
  score: number;
  // A retake the shot itself needs (in the person's language), or a tip, and a note for the editor.
  retake: { badge: string; say: string } | null;
  tip: string | null;
  note: string | null;
};

export function checkShot(seen: Seen, spec: Spec, lang: Lang = "en"): ShotCheck | null {
  const fr = lang === "fr";
  const w = (en: string, french: string) => (fr ? french : en);
  const name = (s: Size) => (fr ? SIZE_NAME[s].fr : SIZE_NAME[s].en);
  const prop = (id: string) => (PROP_NAME[id] ? (fr ? PROP_NAME[id].fr : PROP_NAME[id].en) : id);
  if (!seen.size && !seen.focus && !seen.angle && !seen.move) return null;
  let retake: ShotCheck["retake"] = null;
  const fail = (badge: string, say: string) => {
    retake ??= { badge, say };
  };
  let tip: string | null = null;
  const notes: string[] = [];
  let score = 100;

  // What the shot is of.
  if (spec.focus === "hands" && seen.focus === "person" && seen.size && SIZES.indexOf(seen.size) <= SIZES.indexOf("mcu")) {
    fail("not the shot", w("This take is on the face. The script asks for the hands: point the camera at the hands and we go again.", "Cette prise est sur le visage. Le script demande les mains : pointez la caméra sur les mains et on la refait."));
    score = 30;
  }
  if (spec.focus === "place" && seen.focus === "person" && seen.size && SIZES.indexOf(seen.size) <= SIZES.indexOf("mcu")) {
    fail("not the shot", w("The script asks for the place, not a close shot of someone. Step back, show all of it, and we go again.", "Le script demande le lieu, pas un plan serré sur quelqu'un. Reculez, montrez-le en entier, et on la refait."));
    score = 30;
  }
  if (seen.missing.length && !seen.props.length) {
    tip ??= w(`I didn't see ${prop(seen.missing[0])} in this take: keep it in the frame next time.`, `Je n'ai pas vu ${prop(seen.missing[0])} dans cette prise : gardez-${pronoun(prop(seen.missing[0]))} dans le cadre la prochaine fois.`);
    notes.push(`${seen.missing[0]} not seen`);
    score = Math.min(score, 60);
  }

  // How big.
  if (seen.size) {
    const steps = sizeSteps(spec.size, seen.size);
    if (Math.abs(steps) >= 2) {
      const fix = steps < 0 ? w("Step back", "Reculez") : w("Come closer", "Rapprochez-vous");
      fail(steps < 0 ? "too tight" : "too wide", w(`The script asks for a ${name(spec.size).toLowerCase()}, ${cutOf(spec, lang)}. This one is a ${name(seen.size).toLowerCase()}. ${fix} and we go again.`, `Le script demande un ${name(spec.size).toLowerCase()}, ${cutOf(spec, lang)}. Celui-ci est un ${name(seen.size).toLowerCase()}. ${fix} et on la refait.`));
      score = Math.min(score, 40);
    } else if (steps !== 0) {
      notes.push(steps < 0 ? "a little tight" : "a little wide");
      score = Math.min(score, 82);
    }
  }

  // The angle.
  if (seen.angle && spec.angle !== seen.angle) {
    if (spec.angle === "top") {
      fail("angle", w("The script asks for a shot from above: hold the phone flat over it, pointing straight down, and we go again.", "Le script demande un plan du dessus : tenez le téléphone à plat au-dessus, pointé droit vers le bas, et on la refait."));
      score = Math.min(score, 45);
    } else if (spec.angle !== "eye") {
      tip ??= w(`For this one: ${ANGLE_HOW[spec.angle].en}.`, `Pour celui-ci : ${ANGLE_HOW[spec.angle].fr}.`);
      score = Math.min(score, 75);
    } else if (seen.angle === "top" || seen.angle === "low") {
      tip ??= w("Keep the phone at eye level for this one.", "Gardez le téléphone à hauteur des yeux pour celui-ci.");
      score = Math.min(score, 80);
    }
  }

  // The camera's move.
  if (seen.move) {
    const wanted = spec.move;
    const moving = wanted === "push" || wanted === "pull" || wanted === "pan" || wanted === "tilt" || wanted === "orbit" || wanted === "follow";
    if (moving && seen.move === "static") {
      fail("no move", w(`The script asks for a ${MOVE_NAME[wanted].en.toLowerCase()}: ${MOVE_HOW[wanted].en}, and we go again.`, `Le script demande un ${MOVE_NAME[wanted].fr.toLowerCase()} : ${MOVE_HOW[wanted].fr}, et on la refait.`));
      score = Math.min(score, 45);
    } else if (wanted === "static" && (seen.move === "pan" || seen.move === "push" || seen.move === "pull" || seen.move === "tilt")) {
      tip ??= w("Keep the phone still for this one: rest it on something.", "Gardez le téléphone immobile pour celui-ci : posez-le sur quelque chose.");
      notes.push("camera drifts");
      score = Math.min(score, 75);
    }
  }

  const value = seen.size ? `${name(seen.size)}${seen.size !== spec.size ? ` · ${w("asked", "demandé")} : ${lower(name(spec.size))}` : ""}` : seen.focus ? w("checked", "vérifié") : w("not checked", "non vérifié");
  return { ok: !retake, value: fr ? value : value.replace(" : ", ": "), score, retake, tip, note: notes.length ? notes.join(", ") : null };
}

// ---------------------------------------------------------------- which shot of the script is it

// How well what a take shows fits a shot of the script, 0 to 1.
export function fit(seen: Seen, spec: Spec, speaks: boolean, spoke: boolean | null): number {
  let total = 0;
  let weight = 0;
  if (seen.focus) {
    const same = seen.focus === spec.focus || (spec.focus === "place" && seen.focus === "place") || (spec.focus === "person" && seen.focus === "place" && (spec.size === "ws" || spec.size === "ews"));
    const near = (seen.focus === "hands" && spec.focus === "object") || (seen.focus === "object" && spec.focus === "hands") || (seen.focus === "place" && spec.focus === "person");
    total += (same ? 1 : near ? 0.5 : 0) * 0.45;
    weight += 0.45;
  }
  if (seen.size) {
    total += Math.max(0, 1 - Math.abs(sizeSteps(spec.size, seen.size)) / 3) * 0.3;
    weight += 0.3;
  }
  if (spec.props.length && (seen.props.length || seen.missing.length)) {
    total += (seen.props.length ? 1 : 0) * 0.2;
    weight += 0.2;
  }
  if (spoke !== null) {
    total += (speaks === spoke ? 1 : 0) * 0.15;
    weight += 0.15;
  }
  if (seen.angle && spec.angle === "top") {
    total += (seen.angle === "top" ? 1 : 0) * 0.15;
    weight += 0.15;
  }
  return weight >= 0.5 ? total / weight : 0;
}

// The shot of the script a take fits much better than the one it was filmed for, if any: a take
// filmed out of order, or the wrong shot, gets filed where it belongs.
export function betterShot(seen: Seen, current: Shot, shots: Shot[], kept: Set<string>, spoke: boolean | null): { shot: Shot; fit: number } | null {
  const here = fit(seen, specOf(current), !!current.lines?.trim(), spoke);
  let best: { shot: Shot; fit: number } | null = null;
  for (const s of shots) {
    if (s.id === current.id || kept.has(s.id)) continue;
    const f = fit(seen, specOf(s), !!s.lines?.trim(), spoke);
    if (!best || f > best.fit) best = { shot: s, fit: f };
  }
  return best && best.fit >= 0.8 && best.fit - here >= 0.3 ? best : null;
}
