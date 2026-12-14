// A video's script becomes the Director's shot list: one shot per scene of the scriptwriter's
// shoot plan, then one per b-roll shot. Without a shoot plan, the script's shot list, or its
// beats, give the shots. Pure, so it can be tested on its own.

import type { Aspect, Framing, Plan, Shot, Story, Subject } from "./types.ts";
import { specFromFields, type Spec, type SpecFields } from "./grammar.ts";

export type ScriptForFilm = {
  title: string;
  // The video's shape: the live camera crops to it and a take is checked against it.
  aspect?: string | null;
  concept?: string | null;
  // Scripts written since Dec 14 2026 also give each scene's shot in film grammar (SpecFields).
  scenes?: ({ name?: string; location?: string; setup?: string; action?: string; lines?: string; on_screen_text?: string; seconds?: number; notes?: string; delivery?: string } & SpecFields)[];
  broll?: string[];
  // The script's shot list, one line per shot.
  shots?: string[];
  // The script's beats: what we see, what is said, the text on screen.
  beats?: { title?: string; visual?: string; voice?: string; on_screen?: string; delivery?: string; time?: string }[];
};

const clean = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// Whole words only, accents included ("serré", "détail"): \b stops at accented letters.
const words = (alternatives: string) => new RegExp(`(?<!\\p{L})(?:${alternatives})(?!\\p{L})`, "iu");
const CLOSE = words("close|close-up|closeup|tight|macro|detail|details|gros plan|serré|serrée|serre|détail|détails|insert");
const WIDE = words("wide|establishing|full body|full shot|plan large|plan d'ensemble|en pied");
const SELFIE = words("selfie|front camera|caméra avant|camera avant|caméra frontale");
const HANDS = words("hand|hands|main|mains");
const OBJECT = words("product|products|produit|produits|object|objet|plate|assiette|bottle|bouteille|logo|sign|enseigne");

// How the shot is framed, from the words the scriptwriter used (English or French).
export function framingFrom(text: string): Framing {
  if (CLOSE.test(text)) return "close";
  if (WIDE.test(text)) return "wide";
  return "medium";
}

const cameraFrom = (text: string): "front" | "back" => (SELFIE.test(text) ? "front" : "back");

function zoomFrom(text: string): "0.5x" | "1x" | "2x" {
  if (/0[.,]5x|ultra[- ]?wide|grand[- ]angle/i.test(text)) return "0.5x";
  if (/(?<![\w.])2x(?!\w)|zoom|téléobjectif/i.test(text)) return "2x";
  return "1x";
}

// What the shot is of: someone speaking is a face shot (framing and room for text are checked);
// hands and products are filmed close; the rest is a body or place shot.
function subjectFrom(lines: string, text: string): Subject {
  if (lines) return "face";
  if (HANDS.test(text)) return "hands";
  if (OBJECT.test(text)) return "object";
  return "body";
}

const SUBJECT_OF: Record<Spec["focus"], Subject> = { person: "body", hands: "hands", object: "object", place: "object" };
const FRAMING_OF = (size: Spec["size"]): Framing => (size === "ecu" || size === "cu" ? "close" : size === "ws" || size === "ews" ? "wide" : "medium");

// A line said by a voice over the picture ("Léa (VO): …", "VO: …", "Voix off : …") isn't said on
// camera: the shot shows something else, and the voice is recorded on its own.
const SPEAKER_TAG = /([\p{Lu}][\p{L}'’.\-]{0,20}(?: [\p{L}][\p{L}'’.\-]{0,20})?)\s*(\([^)]{1,14}\))?\s*:/gu;
const VO_TAG = /^(?:vo|v\.o\.|voix off|narrat\w*|off)$/iu;
const VO_PAREN = /\((?:vo|v\.o\.|off|voix off|hors champ)\)/iu;
export function voiceOverOnly(lines: string): boolean {
  const tags = [...lines.matchAll(SPEAKER_TAG)];
  return tags.length > 0 && tags.every((m) => VO_TAG.test(m[1].trim()) || VO_PAREN.test(m[2] ?? ""));
}

// A saved shot whose lines are all voice-over: the lines move aside (`voiceOver`), and the shot is
// read from what it shows.
export function onCamera(shot: Shot): Shot {
  if (!shot.lines || !voiceOverOnly(shot.lines)) return shot;
  const { lines, ...rest } = shot;
  const subject = shot.subject === "face" ? subjectFrom("", `${shot.setup} ${shot.direction} ${shot.title}`) : shot.subject;
  return { ...rest, subject, textRoom: false, voiceOver: lines };
}

function shotFrom(id: string, beat: string, n: number, s: { name: string; location: string; setup: string; action: string; lines: string; onScreen: string; seconds: number; notes: string; delivery?: string; spec?: Partial<Spec> }): Shot {
  const all = `${s.setup} ${s.action} ${s.name}`;
  const spec = s.spec ?? {};
  // The scriptwriter's own shot first; else the words it used.
  const subject = s.lines ? "face" : spec.focus ? SUBJECT_OF[spec.focus] : subjectFrom(s.lines, all);
  // Only a face shot's framing is checked on a take; for the others it is the drawing shown.
  const framing = spec.size ? FRAMING_OF(spec.size) : framingFrom(all);
  return {
    id,
    beat,
    place: s.location || "On set",
    title: s.name || `Scene ${n}`,
    direction: s.action || s.setup || s.name || `Film scene ${n}.`,
    feeling: s.name || `scene ${n}`,
    moods: ["work"],
    subject,
    framing,
    camera: cameraFrom(all),
    zoom: zoomFrom(all),
    setup: s.setup || "As the script describes.",
    tip: s.notes || (s.onScreen ? "Leave room for the text on screen." : "Keep the phone steady and upright."),
    hold: clamp(Math.round(s.seconds || 4), 2, 30),
    textRoom: subject === "face" && !!s.onScreen,
    ...(s.lines ? { lines: s.lines } : {}),
    ...(s.onScreen ? { onScreen: s.onScreen } : {}),
    ...(s.delivery ? { delivery: s.delivery } : {}),
    ...(Object.keys(spec).length ? { spec } : {}),
  };
}

// "0:02–0:06" -> 4 seconds.
const secondsOf = (time?: string) => {
  const m = (time ?? "").match(/(\d{1,2}):(\d{2})\s*[–—-]\s*(\d{1,2}):(\d{2})/);
  return m ? Number(m[3]) * 60 + Number(m[4]) - (Number(m[1]) * 60 + Number(m[2])) : 0;
};

// Null when the script has nothing to film from yet.
export function planFromScript(script: ScriptForFilm): Plan | null {
  const shots: Shot[] = [];
  const scenes = (script.scenes ?? []).filter((s) => clean(s?.action) || clean(s?.setup) || clean(s?.name));
  if (scenes.length) {
    scenes.slice(0, 30).forEach((s, i) =>
      shots.push(
        shotFrom(`sc${i + 1}`, "scene", i + 1, {
          name: clean(s.name),
          location: clean(s.location),
          setup: clean(s.setup),
          action: clean(s.action),
          lines: clean(s.lines),
          onScreen: clean(s.on_screen_text),
          seconds: Number(s.seconds) || 4,
          notes: clean(s.notes),
          // How the lines are said: the scene's own, else the beat that says the same words.
          delivery: clean(s.delivery) || clean((script.beats ?? []).find((b) => clean(s.lines) && clean(b?.voice) && clean(b.voice).includes(clean(s.lines).slice(0, 24)))?.delivery),
          spec: specFromFields({ shot_size: s.shot_size, angle: s.angle, movement: s.movement, subject: s.subject, props: Array.isArray(s.props) ? s.props.filter((p): p is string => typeof p === "string") : [] }),
        }),
      ),
    );
    (script.broll ?? []).map(clean).filter(Boolean).slice(0, 20).forEach((b, i) =>
      shots.push(shotFrom(`br${i + 1}`, "broll", i + 1, { name: b.length > 60 ? `${b.slice(0, 57).trimEnd()}…` : b, location: "", setup: "B-roll: no one speaks.", action: b, lines: "", onScreen: "", seconds: 4, notes: "" })),
    );
  } else if ((script.shots ?? []).some((s) => clean(s))) {
    (script.shots ?? []).map(clean).filter(Boolean).slice(0, 30).forEach((text, i) =>
      shots.push(shotFrom(`sl${i + 1}`, "scene", i + 1, { name: text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text, location: "", setup: text, action: text, lines: "", onScreen: "", seconds: 4, notes: "" })),
    );
  } else {
    (script.beats ?? []).filter((b) => clean(b?.visual)).slice(0, 30).forEach((b, i) =>
      shots.push(shotFrom(`bt${i + 1}`, "scene", i + 1, { name: clean(b.title), location: "", setup: clean(b.visual), action: clean(b.visual), lines: clean(b.voice), onScreen: clean(b.on_screen), seconds: secondsOf(b.time) || 4, notes: "", delivery: clean(b.delivery) })),
    );
  }
  if (!shots.length) return null;
  shots.forEach((shot, i) => (shots[i] = onCamera(shot)));

  const beats: Story["beats"] = [
    { id: "scene", name: "Scenes", mood: "work" as const },
    { id: "broll", name: "B-roll", mood: "work" as const },
  ].filter((b) => shots.some((s) => s.beat === b.id));
  const story: Story = { id: "script", name: clean(script.title) || "The script", line: clean(script.concept) || "The video's script, scene by scene.", beats };
  const places = [...new Set(shots.map((s) => s.place))].slice(0, 8);
  const aspect: Aspect = script.aspect === "1:1" || script.aspect === "16:9" ? script.aspect : "9:16";
  return { story, places, shots, source: "script", aspect };
}
