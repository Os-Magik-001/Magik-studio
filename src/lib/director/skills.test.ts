// The director's skills: which recipe a shot gets, and what each recipe changes on set.
//   node --test src/lib/director/

import assert from "node:assert/strict";
import { test } from "node:test";
import { SKILL_LIST, beforeOf, rollFor, skillFor } from "./skills.ts";
import { advise, type Sample, type Watch } from "./coach.ts";
import { judge } from "./judge.ts";
import { EMPTY_PRO } from "./pro.ts";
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

test("every skill says how to film it in both languages, with a cue and a bonus shot", () => {
  assert.equal(SKILL_LIST.length, 20);
  for (const s of SKILL_LIST) {
    assert.ok(s.steps.length >= 2 && s.steps.length <= 3, s.id);
    for (const text of [s.name, s.why, s.say, s.cue, s.bonus, ...s.steps]) assert.ok(text.en.trim() && text.fr.trim(), s.id);
  }
});

test("a shot gets the recipe a videographer would use, from the script's words", () => {
  const id = (over: Partial<Shot>) => skillFor(shot(over)).id;
  assert.equal(id({ lines: "Il nous en reste 40.", subject: "face" }), "to-camera");
  assert.equal(id({ lines: "On a commencé en 2019.", direction: "Entrevue : elle répond à l'intervieweur, hors champ.", subject: "face" }), "interview");
  assert.equal(id({ lines: "Suivez-moi.", direction: "Elle marche vers la caméra en parlant.", subject: "face" }), "walk-and-talk");
  assert.equal(id({ title: "Coffee, hands only", setup: "Close on the hands around the cup", subject: "hands", framing: "close" }), "hands-at-work");
  assert.equal(id({ title: "Le café", direction: "Il verse le lait lentement dans la tasse.", subject: "object", framing: "close" }), "pour-and-food");
  assert.equal(id({ title: "La façade", direction: "Plan d'ensemble de la vitrine au lever du jour.", subject: "object" }), "storefront");
  assert.equal(id({ title: "Le salon", direction: "Plan large de l'intérieur, toutes les lumières allumées.", subject: "object", framing: "wide" }), "the-room");
  assert.equal(id({ title: "Walking in", direction: "Walk into the room and stop by the counter.", subject: "body", framing: "wide" }), "entrance");
  assert.equal(id({ title: "S'éloigner", direction: "Elle s'éloigne vers la porte.", subject: "body" }), "exit");
  assert.equal(id({ title: "Notebook, over the shoulder", direction: "Writing in the notebook.", subject: "body" }), "over-the-shoulder");
  assert.equal(id({ title: "Le sérum", direction: "Slow push in on the serum bottle.", subject: "object", framing: "close" }), "product-hero");
  assert.equal(id({ title: "Flat lay", setup: "Top-down flat lay of the products", subject: "object" }), "top-down");
  assert.equal(id({ title: "Avant : les cheveux", direction: "La cliente avant la coupe.", subject: "body" }), "before-after");
  assert.equal(id({ title: "L'équipe", direction: "Toute l'équipe ensemble devant le comptoir.", subject: "body" }), "team");
  assert.equal(id({ title: "Le site", direction: "On fait défiler le site web sur l'écran du téléphone.", subject: "object", framing: "close" }), "screen");
  assert.equal(id({ title: "Stop and look up", direction: "Stop and look up at the sky.", subject: "body" }), "moment");
  // "Ça marche" is "it works", not walking; "à plat" is flat, not a dish.
  assert.equal(id({ lines: "Ça marche à tous les coups.", direction: "Ça marche, dit-elle.", subject: "face" }), "to-camera");
  assert.equal(id({ title: "Les produits", setup: "Téléphone à plat au-dessus, vue de dessus", subject: "object" }), "top-down");
});

test("the 'after' shot is lined up on the 'before' one", () => {
  const before = shot({ id: "b", title: "Avant : la barbe", direction: "Le client avant la coupe." });
  const after = shot({ id: "a", title: "Après : la barbe", direction: "Le client après la coupe." });
  const other = shot({ id: "o", title: "Les ciseaux", subject: "object", framing: "close" });
  assert.equal(beforeOf(after, [before, after, other])?.id, "b");
  assert.equal(beforeOf(before, [before, after, other]), null);
});

test("b-roll rolls longer than its hold: the editor needs room around the action", () => {
  const hands = shot({ title: "Hands", subject: "hands", framing: "close", hold: 4 });
  assert.equal(rollFor(hands, skillFor(hands)), 7);
  const talk = shot({ lines: "Bonjour.", subject: "face", hold: 5 });
  assert.equal(rollFor(talk, skillFor(talk)), 5);
});

const watch: Watch = { cameraWidth: 1080, cameraHeight: 1920, phone: true, mirrored: false, aspect: "9:16", faceCheck: true };
const looks = (s: Partial<Sample>, n = 12): Sample[] => Array.from({ length: n }, (_, i) => ({ at: i * 100, light: 120, blown: 0, contrast: 40, side: 0, move: [0, 0], width: 240, ...s }));

test("an entrance starts on an empty frame: no face yet is ready to roll", () => {
  const walkIn = shot({ title: "Walking in", direction: "Walk into the room.", subject: "face", framing: "wide" });
  assert.equal(advise(looks({ face: null }), walkIn, watch, 1100).ready, true);
  const talk = shot({ lines: "Bonjour.", subject: "face" });
  assert.equal(advise(looks({ face: null }), talk, watch, 1100).key, "noface");
});

test("a storefront wants straight walls; a product goes in the middle", () => {
  const front = shot({ title: "La façade", direction: "La vitrine depuis la rue.", subject: "object", framing: "wide" });
  assert.equal(advise(looks({ lean: 3.5 }), front, watch, 1100).key, "level");
  const moment = shot({ title: "Stop and look up", subject: "body" });
  assert.notEqual(advise(looks({ lean: 3.5 }), moment, watch, 1100).key, "level");
  const product = shot({ title: "Le flacon", direction: "Slow push in on the bottle.", subject: "object", framing: "close" });
  const off = advise(looks({ things: [{ label: "bottle", score: 0.8, box: { x: 0.02, y: 0.3, w: 0.2, h: 0.5 } }] }), product, watch, 1100);
  assert.equal(off.key, "center");
  assert.equal(off.soft, true);
});

const take = (over: Partial<Measures>): Measures => ({ seconds: 6, width: 1080, height: 1920, faceSeen: 1, faceHeight: 0.2, headroom: 0.2, light: 120, blown: 0, contrast: 40, side: 0, shake: 0, noFaceCheck: false, ...over });

test("in an interview the eyes belong beside the lens; to camera, in it", () => {
  const away = { ...EMPTY_PRO, eyeContact: 0.1 };
  const interview = shot({ lines: "On a commencé en 2019.", direction: "Entrevue : elle répond à l'intervieweur.", subject: "face" });
  assert.equal(judge(take({ pro: away }), interview).good, true);
  const toCamera = shot({ lines: "On a commencé en 2019.", subject: "face" });
  assert.equal(judge(take({ pro: away }), toCamera).badge, "eyes away");
});

test("a walking shot may sway; a detail must be stiller", () => {
  const walking = shot({ title: "Following her", direction: "Follow her down the street.", subject: "body" });
  assert.equal(judge(take({ shake: 0.016, faceHeight: null }), walking).good, true);
  const still = shot({ title: "Statue", direction: "Still shot of the statue.", subject: "body" });
  assert.equal(judge(take({ shake: 0.016, faceHeight: null }), still).badge, "shaky");
});
