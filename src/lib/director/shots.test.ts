// The director's film grammar and its recognition of shots:  node --test src/lib/director/

import assert from "node:assert/strict";
import { test } from "node:test";
import { angleIn, moveIn, propsIn, sizeIn, specFromFields, specOf } from "./grammar.ts";
import { angleOf, betterShot, checkShot, moveOf, personSize, seenOver, shotAdvice, type Reads, type Seen } from "./recognize.ts";
import { advise, measuresOf, type Sample, type Watch } from "./coach.ts";
import { judge } from "./judge.ts";
import { planFromScript } from "./script-plan.ts";
import type { Measures, Shot } from "./types.ts";

const shot = (over: Partial<Shot>): Shot => ({
  id: "s1",
  beat: "scene",
  place: "Kitchen",
  title: "",
  direction: "",
  feeling: "",
  moods: ["work"],
  subject: "body",
  framing: "medium",
  camera: "back",
  zoom: "1x",
  setup: "",
  tip: "",
  hold: 4,
  textRoom: false,
  ...over,
});

test("the script's words give the shot's size, angle and move, in English and in French", () => {
  assert.equal(sizeIn("Gros plan sur les mains"), "cu");
  assert.equal(sizeIn("Très gros plan sur les yeux"), "ecu");
  assert.equal(sizeIn("Plan rapproché, caméra à hauteur des yeux"), "mcu");
  assert.equal(sizeIn("Medium wide of the team"), "mws");
  assert.equal(sizeIn("Plan américain"), "mws");
  assert.equal(sizeIn("Full body, head to toe"), "ws");
  assert.equal(sizeIn("Establishing shot of the storefront"), "ews");
  assert.equal(angleIn("Contre-plongée sur la façade"), "low");
  assert.equal(angleIn("Plongée sur l'assiette"), "high");
  assert.equal(angleIn("Top-down flat lay of the products"), "top");
  assert.equal(angleIn("Vue de dessus de la table"), "top");
  assert.equal(moveIn("Slow push in on the cake"), "push");
  assert.equal(moveIn("Travelling arrière qui révèle la boutique"), "pull");
  assert.equal(moveIn("Panoramique de gauche à droite"), "pan");
  assert.equal(moveIn("Téléphone posé sur le comptoir, plan fixe"), "static");
  assert.equal(moveIn("A man in a suit walks in"), null);
  assert.deepEqual(propsIn("Close-up of the coffee cup on the counter").map((p) => p.id), ["cup", "table"]);
  assert.deepEqual(propsIn("La voiture devant le salon").map((p) => p.id), ["car"]);
  // "car" in French means "because": not a car.
  assert.deepEqual(propsIn("On le fait car c'est bon").map((p) => p.id), []);
});

test("a shot's spec: the scriptwriter's fields first, then its words, then its old fields", () => {
  const hands = specOf(shot({ setup: "Gros plan sur les mains", direction: "Les mains glacent la bûche.", subject: "hands", framing: "close" }));
  assert.equal(hands.focus, "hands");
  assert.equal(hands.size, "cu");
  assert.deepEqual(hands.props.map((p) => p.id), ["cake"]);
  const talking = specOf(shot({ lines: "Il nous en reste 40.", setup: "Caméra à hauteur des yeux", subject: "face" }));
  assert.equal(talking.focus, "person");
  assert.equal(talking.size, "ms");
  assert.equal(talking.angle, "eye");
  const place = specOf(shot({ direction: "Vitrine au lever du jour", subject: "object", framing: "medium" }));
  assert.equal(place.focus, "place");
  const fields = specOf(shot({ spec: specFromFields({ shot_size: "close-up", angle: "top-down", movement: "static", subject: "object", props: ["cup", "unknown thing"] }) }));
  assert.deepEqual([fields.size, fields.angle, fields.move, fields.focus, fields.props.map((p) => p.id).join()], ["cu", "top", "static", "object", "cup"]);
  // "Hand-held" is how the camera is held, not hands in the shot.
  assert.equal(specOf(shot({ setup: "Hand-held, following her to the door", subject: "body" })).focus, "person");
});

test("a scriptwriter's structured shot is saved with the plan's shot", () => {
  const plan = planFromScript({ title: "T", scenes: [{ name: "Latte art", action: "The barista pours the milk.", setup: "", shot_size: "extreme close-up", angle: "top-down", movement: "static", subject: "hands", props: ["cup"] }] })!;
  assert.deepEqual(plan.shots[0].spec, { size: "ecu", angle: "top", move: "static", focus: "hands", props: [{ id: "cup", labels: ["cup", "bowl", "wine glass"] }] });
  assert.equal(plan.shots[0].subject, "hands");
  assert.equal(plan.shots[0].framing, "close");
});

test("a person's size is where the frame's bottom falls on the body, in head heights", () => {
  // The chin cut off: just the eyes and mouth.
  assert.equal(personSize({ x: 0.15, y: 0.05, w: 0.7, h: 0.75 }, null), "ecu");
  // Two heads: the face and the neck.
  assert.equal(personSize({ x: 0.3, y: 0.2, w: 0.4, h: 0.35 }, { cut: "shoulders", span: 0.9 }), "cu");
  assert.equal(personSize({ x: 0.38, y: 0.22, w: 0.24, h: 0.24 }, { cut: "shoulders", span: 0.8 }), "mcu");
  assert.equal(personSize({ x: 0.4, y: 0.15, w: 0.15, h: 0.15 }, { cut: "hips", span: 0.8 }), "ms");
  assert.equal(personSize({ x: 0.45, y: 0.1, w: 0.1, h: 0.11 }, { cut: "knees", span: 0.85 }), "mws");
  // A desk hides the legs: the head's size still says the frame goes down to the knees and past.
  assert.equal(personSize(null, { cut: "hips", span: 0.4, head: { h: 0.1, top: 0.3 } }), "ws");
  // Feet in the frame: head to toe at least, whatever the head says.
  assert.equal(personSize({ x: 0.4, y: 0.15, w: 0.15, h: 0.15 }, { cut: "ankles", span: 0.8 }), "ws");
  assert.equal(personSize(null, { cut: "ankles", span: 0.25 }), "ews");
  assert.equal(personSize(null, null), null);
  assert.equal(angleOf(-80), "top");
  assert.equal(angleOf(-25), "high");
  assert.equal(angleOf(0), "eye");
  assert.equal(angleOf(30), "low");
});

const second = (r: Reads, n = 12) => Array.from({ length: n }, () => ({ ...r }));

test("before filming, the director says what to change so the picture is the script's shot", () => {
  const talk = specOf(shot({ lines: "Bonjour !", subject: "face" }));
  // Waist up asked; a face filling the frame: step back.
  assert.equal(shotAdvice(second({ face: { x: 0.25, y: 0.15, w: 0.5, h: 0.4 }, body: { cut: "head", span: 0.9 } }), talk, { phone: true, mirrored: true })?.key, "size-tight");
  // Head to toe in the picture: come closer, in French.
  const far = shotAdvice(second({ face: null, body: { cut: "ankles", span: 0.8 } }), talk, { phone: true, mirrored: true }, "fr");
  assert.equal(far?.say, "Rapprochez-vous : cadrez de la taille à la tête.");
  // One size either way is close enough.
  assert.equal(shotAdvice(second({ face: { x: 0.4, y: 0.2, w: 0.2, h: 0.17 }, body: { cut: "shoulders", span: 0.8 } }), talk, { phone: true, mirrored: true }), null);

  const hands = specOf(shot({ setup: "Gros plan sur les mains", subject: "hands", framing: "close" }));
  assert.equal(shotAdvice(second({ hands: null, face: { x: 0.25, y: 0.15, w: 0.5, h: 0.4 } }), hands, { phone: true, mirrored: false })?.key, "focus-hands");
  assert.equal(shotAdvice(second({ hands: null, face: null }), hands, { phone: true, mirrored: false })?.key, "no-hands");
  assert.equal(shotAdvice(second({ hands: { n: 2, box: { x: 0.4, y: 0.5, w: 0.15, h: 0.1 } } }), hands, { phone: true, mirrored: false })?.say, "Get closer: the hands fill the frame.");
  assert.equal(shotAdvice(second({ hands: { n: 2, box: { x: 0.1, y: 0.3, w: 0.7, h: 0.4 } } }), hands, { phone: true, mirrored: false }), null);

  const cup = specOf(shot({ spec: { focus: "object", size: "cu", angle: "top", props: [{ id: "cup", labels: ["cup"] }] } }));
  assert.equal(shotAdvice(second({ things: [], pitch: -85 }), cup, { phone: true, mirrored: false }, "fr")?.say, "Je ne vois pas encore la tasse. Amenez-la dans le cadre.");
  assert.equal(shotAdvice(second({ things: [{ label: "cup", score: 0.8, box: { x: 0.2, y: 0.2, w: 0.6, h: 0.5 } }], pitch: -20 }), cup, { phone: true, mirrored: false })?.key, "angle-top");
  assert.equal(shotAdvice(second({ things: [{ label: "cup", score: 0.8, box: { x: 0.2, y: 0.2, w: 0.6, h: 0.5 } }], pitch: -85 }), cup, { phone: true, mirrored: false }), null);
  // A computer has no level sensors: no angle advice.
  assert.equal(shotAdvice(second({ things: [{ label: "cup", score: 0.8, box: { x: 0.2, y: 0.2, w: 0.6, h: 0.5 } }] }), cup, { phone: false, mirrored: false }), null);
});

test("the camera's move over a take: still, pan, push in", () => {
  const still = Array.from({ length: 30 }, (_, i) => ({ move: [i % 2 ? 1 : -1, 0] as [number, number], width: 240, flow: i % 5 === 0 ? { dx: 0, dy: 0, scale: 1 } : undefined }));
  assert.equal(moveOf(still), "static");
  const pan = Array.from({ length: 30 }, () => ({ move: [4, 0] as [number, number], width: 240 }));
  assert.equal(moveOf(pan), "pan");
  const push = Array.from({ length: 30 }, (_, i) => ({ move: [0, 0] as [number, number], width: 240, flow: i % 5 === 0 ? { dx: 0, dy: 0, scale: 1.04 } : undefined }));
  assert.equal(moveOf(push), "push");
  assert.equal(moveOf(pan.slice(0, 4)), null);
});

const GOOD: Measures = { seconds: 6.4, width: 1080, height: 1920, faceSeen: 1, faceHeight: 0.2, headroom: 0.16, light: 120, blown: 0.01, contrast: 40, side: 0.2, shake: 0.002, noFaceCheck: false };
const SEEN: Seen = { focus: "hands", size: "cu", angle: "eye", move: "static", props: [], missing: [] };

test("a take is judged against the script's shot: the right one is kept, the wrong one retaken", () => {
  const hands = shot({ setup: "Gros plan sur les mains", subject: "hands", framing: "close", hold: 5 });
  const kept = judge({ ...GOOD, faceHeight: null, headroom: null, seen: SEEN }, hands);
  assert.equal(kept.good, true);
  assert.equal(kept.findings[0].key, "shot");
  assert.equal(kept.findings[0].value, "Close-up");
  assert.equal(kept.scores?.[0].key, "shot");
  const face = judge({ ...GOOD, faceHeight: null, headroom: null, seen: { ...SEEN, focus: "person", size: "cu" } }, hands, 1, "9:16", "fr");
  assert.equal(face.good, false);
  assert.equal(face.badge, "not the shot");
  assert.match(face.say, /Le script demande les mains/);
  const wide = judge({ ...GOOD, faceHeight: null, headroom: null, seen: { ...SEEN, size: "ms" } }, hands);
  assert.equal(wide.badge, "too wide");
  assert.equal(wide.say, "The light is good. One thing: the script asks for a close-up, the hands fill the frame. This one is a medium shot. Come closer and we go again.");
  const near = judge({ ...GOOD, faceHeight: null, headroom: null, seen: { ...SEEN, size: "mcu" } }, hands);
  assert.equal(near.good, true);
  assert.equal(near.note, "a little wide");
  // A push in asked, the phone never moved: the shot loses its point.
  const push = shot({ setup: "Slow push in on the cake", subject: "object", framing: "close" });
  assert.equal(judge({ ...GOOD, faceHeight: null, headroom: null, seen: { ...SEEN, focus: "object", move: "static" } }, push).badge, "no move");
  // From above, asked: filmed at eye level, retaken.
  const top = shot({ setup: "Vue de dessus du latte", subject: "object", framing: "close" });
  assert.equal(judge({ ...GOOD, faceHeight: null, headroom: null, seen: { ...SEEN, focus: "object" } }, top).badge, "angle");
  assert.equal(checkShot({ focus: null, size: null, angle: null, move: null, props: [], missing: [] }, specOf(top)), null);
});

test("a take that fits another shot of the script much better is offered to be filed there", () => {
  const shots = [shot({ id: "a", lines: "Bonjour !", subject: "face" }), shot({ id: "b", setup: "Gros plan sur les mains", subject: "hands", framing: "close" }), shot({ id: "c", setup: "Establishing shot of the storefront", subject: "object", framing: "wide" })];
  const better = betterShot(SEEN, shots[0], shots, new Set(), false);
  assert.equal(better?.shot.id, "b");
  // Already kept: nothing to offer.
  assert.equal(betterShot(SEEN, shots[0], shots, new Set(["b"]), false), null);
  // The take fits the shot it was filmed for.
  assert.equal(betterShot({ ...SEEN, focus: "person", size: "ms" }, shots[0], shots, new Set(), true), null);
});

const WATCH: Watch = { cameraWidth: 1080, cameraHeight: 1920, phone: true, mirrored: false, aspect: "9:16", faceCheck: true };
const look = (over: Partial<Sample>, i: number): Sample => ({ at: i * 100, light: 120, blown: 0.01, contrast: 40, side: 0, move: [0, 0], width: 240, ...over });

test("the live director holds a take back until the shot is the script's, then lets it go", () => {
  const hands = shot({ setup: "Gros plan sur les mains", subject: "hands", framing: "close" });
  const none = Array.from({ length: 15 }, (_, i) => look({ hands: null }, i));
  assert.equal(advise(none, hands, WATCH, 1400).key, "no-hands");
  // Hands the detector may miss (gloves, half in view): said, the take only waits a little.
  assert.equal(advise(none, hands, WATCH, 1400).ready, true);
  assert.equal(advise(none, hands, WATCH, 1400).soft, true);
  // A face where the hands should be holds it back, until the same advice has stood a long while.
  const faceInstead = Array.from({ length: 15 }, (_, i) => look({ hands: null, face: { x: 0.25, y: 0.15, w: 0.5, h: 0.4 } }, i));
  assert.equal(advise(faceInstead, hands, WATCH, 1400).key, "focus-hands");
  assert.equal(advise(faceInstead, hands, WATCH, 1400).ready, false);
  assert.equal(advise(faceInstead, hands, { ...WATCH, relax: true }, 1400).ready, true);
  const seen = Array.from({ length: 15 }, (_, i) => look({ hands: { n: 2, box: { x: 0.1, y: 0.3, w: 0.7, h: 0.4 } } }, i));
  assert.equal(advise(seen, hands, WATCH, 1400).key, "ready");
  // A shot from above: the phone held flat has no horizon to level.
  const top = shot({ setup: "Vue de dessus des mains", subject: "hands", framing: "close" });
  const flat = Array.from({ length: 15 }, (_, i) => look({ hands: { n: 2, box: { x: 0.1, y: 0.3, w: 0.7, h: 0.4 } }, pitch: -84, lean: 40 }, i));
  assert.equal(advise(flat, top, WATCH, 1400).key, "ready");
  const m = measuresOf(seen, { seconds: 5, width: 1080, height: 1920, noFaceCheck: false }, specOf(hands));
  assert.equal(m.seen?.focus, "hands");
  assert.equal(m.seen?.size, "cu");
  assert.equal(seenOver(seen, specOf(hands), false).move, null);
});

test("the prompter follows the voice phrase by phrase", async () => {
  const { phrasesOf, follow, phraseAt, START } = await import("./prompter.ts");
  const p = phrasesOf("Il nous en reste 40, pas une de plus. Venez vite les chercher avant samedi !");
  assert.deepEqual(p.ends, [5, 9, 16]);
  let s = START;
  // Speaking for a second and a half: well into the first phrase, never past its end.
  for (let i = 0; i < 15; i++) s = follow(s, true, 0.1, p);
  assert.equal(phraseAt(p, s.at), 0);
  // A pause near the end of the phrase moves on to the next.
  for (let i = 0; i < 4; i++) s = follow(s, false, 0.1, p);
  assert.equal(phraseAt(p, s.at), 1);
  // A short pause early in a phrase doesn't.
  for (let i = 0; i < 4; i++) s = follow(s, false, 0.1, p);
  assert.equal(phraseAt(p, s.at), 1);
  // Talking on without a pause runs into the next phrase after a moment.
  for (let i = 0; i < 40; i++) s = follow(s, true, 0.1, p);
  assert.equal(phraseAt(p, s.at), 2);
});

test("the app's own fallback words for a script's shot don't decide what it is", () => {
  const steam = shot({ subject: "body", setup: "Plan de coupe : personne ne parle.", direction: "Steam over the trays", title: "Steam over the trays" });
  assert.equal(specOf(steam).focus, "object");
  assert.equal(specOf({ ...steam, setup: "B-roll: no one speaks." }).focus, "object");
});

test("a voice-over line isn't said on camera: the shot is read from what it shows", async () => {
  const { voiceOverOnly } = await import("./script-plan.ts");
  assert.equal(voiceOverOnly("Léa (VO): Montréal dort. Pas nous."), true);
  assert.equal(voiceOverOnly("VO: Montréal dort."), true);
  assert.equal(voiceOverOnly("Voix off : On ouvre à 7 h."), true);
  assert.equal(voiceOverOnly("Léa: Le secret, c'est le beurre."), false);
  assert.equal(voiceOverOnly("Léa (VO): Bonjour. Marc: Salut !"), false);
  assert.equal(voiceOverOnly("Il nous en reste 40."), false);
  const plan = planFromScript({ title: "T", scenes: [{ name: "The street", setup: "Wide, tripod, from across the street", action: "The empty street; the window lit.", lines: "Léa (VO): Montréal dort. Pas nous." }] })!;
  assert.equal(plan.shots[0].lines, undefined);
  assert.equal(plan.shots[0].voiceOver, "Léa (VO): Montréal dort. Pas nous.");
  assert.equal(specOf(plan.shots[0]).focus, "place");
});

test("a slash between a script's beats ends a phrase of the prompter", async () => {
  const { phrasesOf } = await import("./prompter.ts");
  const p = phrasesOf("Commence par ces 2 exercices. / La plupart des blessures");
  assert.deepEqual(p.words.includes("/"), false);
  assert.deepEqual(p.ends, [5, 9]);
});
