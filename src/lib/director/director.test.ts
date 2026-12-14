// The Filming Director's planner and its judgement of a take:  node --test src/lib/director/

import assert from "node:assert/strict";
import { test } from "node:test";
import { judge, takeWords } from "./judge.ts";
import { advise, measuresOf, type Box, type Sample, type Watch } from "./coach.ts";
import { clipName, makePlan, swapShot } from "./plan.ts";
import { planFromScript } from "./script-plan.ts";
import { SCENES, STORIES, localPlan, localShot } from "./scenes.ts";
import type { Measures, Shot } from "./types.ts";

const GOOD: Measures = { seconds: 6.4, width: 1080, height: 1920, faceSeen: 1, faceHeight: 0.2, headroom: 0.16, light: 120, blown: 0.01, contrast: 40, side: 0.2, shake: 0.002, noFaceCheck: false };
const face = (over: Partial<Shot> = {}): Shot => ({ ...SCENES.find((s) => s.subject === "face" && s.framing === "medium" && s.textRoom)!, beat: "struggle", ...over });

test("a plan is three beats of three shots, in the places picked, with no scene twice", () => {
  for (const story of STORIES) {
    const plan = makePlan(story.id, ["Kitchen", "Desk", "Living room"], "seed-1");
    assert.equal(plan.shots.length, 9);
    assert.equal(new Set(plan.shots.map((s) => s.id)).size, 9);
    assert.ok(plan.shots.every((s) => ["Kitchen", "Desk", "Living room"].includes(s.place)));
    for (const beat of story.beats) {
      const shots = plan.shots.filter((s) => s.beat === beat.id);
      assert.equal(shots.length, 3);
      assert.ok(shots.every((s) => s.moods.includes(beat.mood)), `${story.id}/${beat.id}`);
      assert.equal(shots[0].subject, "face");
    }
    assert.equal(new Set(plan.shots.map((s) => s.place)).size, 3);
  }
});

test("the same seed gives the same plan; another seed, another one", () => {
  const a = makePlan("journey", ["Kitchen", "Desk", "Window"], "abc");
  assert.deepEqual(makePlan("journey", ["Kitchen", "Desk", "Window"], "abc"), a);
  assert.notDeepEqual(makePlan("journey", ["Kitchen", "Desk", "Window"], "abd").shots.map((s) => s.id), a.shots.map((s) => s.id));
});

test("one place still fills nine shots; no place picked falls back to three", () => {
  assert.equal(makePlan("care", ["Treatment room"], "x").shots.length, 9);
  const plan = makePlan("day", [], "x");
  assert.equal(plan.shots.length, 9);
  assert.equal(plan.places.length, 3);
});

test("swapping a shot keeps its beat and brings a scene that isn't in the plan", () => {
  const plan = makePlan("journey", ["Kitchen", "Desk"], "s");
  const target = plan.shots[4];
  const next = swapShot(plan, target.id, "s");
  assert.equal(next.shots.length, 9);
  assert.notEqual(next.shots[4].id, target.id);
  assert.equal(next.shots[4].beat, target.beat);
  assert.equal(new Set(next.shots.map((s) => s.id)).size, 9);
});

test("clips are named by their place in the story", () => {
  const plan = makePlan("journey", ["Kitchen"], "n");
  assert.match(clipName(plan, plan.shots[2].id), /^03-struggle-kitchen-[a-z-]+\.mp4$/);
});

test("a good take is kept", () => {
  const verdict = judge(GOOD, face());
  assert.equal(verdict.good, true);
  assert.equal(verdict.badge, "good shot");
  assert.deepEqual(verdict.findings.map((f) => f.key), ["framing", "headroom", "light", "steadiness", "length"]);
  assert.ok(verdict.findings.every((f) => f.ok));
});

test("too tight with no room for text: step back", () => {
  const verdict = judge({ ...GOOD, faceHeight: 0.42, headroom: 0.03 }, face());
  assert.equal(verdict.good, false);
  assert.equal(verdict.badge, "too tight");
  assert.match(verdict.say, /no room above your head for text/);
  assert.equal(verdict.findings.find((f) => f.key === "headroom")?.value, "3%");
});

test("framed well but cramped at the top: tilt up", () => {
  const verdict = judge({ ...GOOD, headroom: 0.05 }, face());
  assert.equal(verdict.badge, "no room for text");
  // A close-up needs no room for text.
  assert.equal(judge({ ...GOOD, faceHeight: 0.42, headroom: 0.02 }, face({ framing: "close", textRoom: false })).good, true);
});

test("one thing to fix at a time, the most basic first", () => {
  assert.equal(judge({ ...GOOD, width: 1920, height: 1080, seconds: 1 }, face()).badge, "sideways");
  assert.equal(judge({ ...GOOD, seconds: 2.2, light: 20 }, face()).badge, "too short");
  assert.equal(judge({ ...GOOD, light: 30 }, face()).badge, "too dark");
  assert.equal(judge({ ...GOOD, blown: 0.3 }, face()).badge, "too bright");
  assert.equal(judge({ ...GOOD, shake: 0.02 }, face()).badge, "shaky");
});

test("a face hidden for the whole take isn't a fault: the framing is left unchecked", () => {
  const verdict = judge({ ...GOOD, faceSeen: 0, faceHeight: null, headroom: null }, face());
  assert.equal(verdict.good, true);
  assert.equal(verdict.findings.find((f) => f.key === "framing")?.value, "not checked");
  // Seen in one frame only is enough to measure it.
  assert.equal(judge({ ...GOOD, faceSeen: 0.125, faceHeight: 0.42, headroom: 0.02 }, face()).badge, "too tight");
});

test("a shot of hands is not judged on a face; a small wobble is kept with a note", () => {
  const hands: Shot = { ...SCENES.find((s) => s.subject === "hands")!, beat: "work" };
  const verdict = judge({ ...GOOD, faceSeen: 0, faceHeight: null, headroom: null, shake: 0.007 }, hands);
  assert.equal(verdict.good, true);
  assert.equal(verdict.note, "a little shaky");
  assert.ok(!verdict.findings.some((f) => f.key === "framing"));
});

test("when the face check can't run, the rest still decides", () => {
  const verdict = judge({ ...GOOD, noFaceCheck: true, faceSeen: 0, faceHeight: null, headroom: null }, face());
  assert.equal(verdict.good, true);
  assert.equal(judge({ ...GOOD, noFaceCheck: true, shake: 0.03 }, face()).good, false);
});

// ---------------------------------------------------------------- a video's script as the shot list

const SCRIPT = {
  title: "Bûches des fêtes",
  concept: "Three flavours, made by hand, limited.",
  scenes: [
    { name: "The hook", location: "Comptoir", setup: "Plan moyen, caméra à hauteur des yeux", action: "Camille regarde la caméra et sourit.", lines: "Il nous en reste 40.", on_screen_text: "40 bûches", seconds: 4, notes: "Lumière de la vitrine" },
    { name: "Glaçage", location: "Cuisine", setup: "Gros plan sur les mains", action: "Les mains glacent la bûche.", lines: "", on_screen_text: "", seconds: 6, notes: "" },
    { name: "", location: "", setup: "", action: "", lines: "", on_screen_text: "", seconds: 3, notes: "" },
  ],
  broll: ["Vitrine au lever du jour", "  "],
  shots: ["ignored when there is a shoot plan"],
};

test("a script's shoot plan becomes the shot list: its scenes, then its b-roll", () => {
  const plan = planFromScript(SCRIPT)!;
  assert.equal(plan.source, "script");
  assert.deepEqual(plan.shots.map((s) => s.id), ["sc1", "sc2", "br1"]);
  assert.deepEqual(plan.story.beats.map((b) => b.id), ["scene", "broll"]);
  const [hook, glaze, broll] = plan.shots;
  assert.equal(hook.subject, "face");
  assert.equal(hook.lines, "Il nous en reste 40.");
  assert.equal(hook.onScreen, "40 bûches");
  assert.equal(hook.textRoom, true);
  assert.equal(hook.framing, "medium");
  assert.equal(hook.camera, "back");
  assert.equal(hook.place, "Comptoir");
  assert.equal(glaze.subject, "hands");
  assert.equal(glaze.framing, "close");
  assert.equal(glaze.hold, 6);
  assert.equal(broll.beat, "broll");
  assert.equal(broll.place, "On set");
  assert.deepEqual(plan.places, ["Comptoir", "Cuisine", "On set"]);
});

test("without a shoot plan, the shot list or the beats give the shots; nothing gives no plan", () => {
  const fromList = planFromScript({ title: "T", shots: ["Close-up of the croissant", "Wide shot of the shop"] })!;
  assert.deepEqual(fromList.shots.map((s) => s.framing), ["close", "wide"]);
  assert.deepEqual(fromList.story.beats.map((b) => b.id), ["scene"]);
  const fromBeats = planFromScript({ title: "T", beats: [{ title: "Hook", visual: "Selfie au comptoir", voice: "Bonjour !", on_screen: "" }] })!;
  assert.equal(fromBeats.shots[0].camera, "front");
  assert.equal(fromBeats.shots[0].lines, "Bonjour !");
  assert.equal(planFromScript({ title: "T", scenes: [], shots: [" "], beats: [] }), null);
});

test("a script's shots aren't swapped, and their clips are named from the scene", () => {
  const plan = planFromScript(SCRIPT)!;
  assert.equal(swapShot(plan, "sc1", "x"), plan);
  assert.equal(clipName(plan, "sc2"), "02-scene-cuisine-glacage.mp4");
});

// ---------------------------------------------------------------- the live camera

const WATCH: Watch = { cameraWidth: 1080, cameraHeight: 1920, phone: true, mirrored: true, aspect: "9:16", faceCheck: true };
// Ten looks a second for a second and a half: a face of the given box every other look.
const looks = (over: Partial<Sample> = {}, face: Box | null = { x: 0.4, y: 0.3, w: 0.2, h: 0.12 }) =>
  Array.from({ length: 15 }, (_, i): Sample => ({ at: i * 100, light: 120, blown: 0.01, contrast: 40, side: 0, move: [0, 0], width: 240, ...(i % 2 === 0 ? { face } : {}), ...over }));
const NOW = 1400;

test("the live director says one thing to fix at a time, in order, then 'hold it there'", () => {
  const shot = face();
  assert.equal(advise(looks(), shot, WATCH, NOW).key, "ready");
  assert.equal(advise(looks(), shot, WATCH, NOW).ready, true);
  assert.equal(advise(looks(), shot, { ...WATCH, cameraWidth: 1920, cameraHeight: 1080 }, NOW).key, "upright");
  // A computer's camera is wide: the picture is cropped instead, nothing to turn.
  assert.equal(advise(looks(), shot, { ...WATCH, phone: false, cameraWidth: 1920, cameraHeight: 1080 }, NOW).key, "ready");
  assert.equal(advise(looks({ light: 30 }), shot, WATCH, NOW).key, "dark");
  assert.equal(advise(looks({ blown: 0.3 }), shot, WATCH, NOW).key, "blown");
  assert.equal(advise(looks({}, { x: 0.25, y: 0.1, w: 0.5, h: 0.32 }), shot, WATCH, NOW).key, "tight");
  assert.equal(advise(looks({}, { x: 0.45, y: 0.05, w: 0.12, h: 0.1 }), shot, WATCH, NOW).key, "room");
  assert.equal(advise(looks({}, { x: 0.47, y: 0.4, w: 0.05, h: 0.04 }), shot, WATCH, NOW).key, "far");
  assert.equal(advise(looks({}, null), shot, WATCH, NOW).key, "noface");
  const shaky = looks().map((s, i) => ({ ...s, move: [i % 2 ? 6 : -6, i % 3 ? 5 : -5] as [number, number] }));
  assert.equal(advise(shaky, shot, WATCH, NOW).key, "shaky");
  assert.equal(advise(looks().slice(0, 2), shot, WATCH, 150).key, "looking");
});

test("off to one side: 'your right' in the selfie mirror, 'turn the phone' from behind it", () => {
  const shot = face();
  const atLeftOfFrame = looks({}, { x: 0.02, y: 0.3, w: 0.15, h: 0.12 });
  // In the mirror the face shows on the right: the person moves to their left.
  assert.equal(advise(atLeftOfFrame, shot, WATCH, NOW).say, "Move a little to your left.");
  assert.equal(advise(atLeftOfFrame, shot, { ...WATCH, mirrored: false }, NOW).say, "Turn the phone a little to the left.");
});

test("a shot of hands isn't held up for a face; a wide video wants the phone on its side", () => {
  const hands: Shot = { ...SCENES.find((s) => s.subject === "hands")!, beat: "work" };
  assert.equal(advise(looks({}, null), hands, WATCH, NOW).key, "ready");
  assert.equal(advise(looks(), face(), { ...WATCH, aspect: "16:9" }, NOW).key, "sideways");
  assert.equal(judge({ ...GOOD, width: 1920, height: 1080 }, face(), 1, "16:9").findings.length > 0, true);
  assert.notEqual(judge({ ...GOOD, width: 1920, height: 1080 }, face(), 1, "16:9").badge, "sideways");
  assert.equal(judge({ ...GOOD, width: 1080, height: 1920 }, face(), 1, "16:9").badge, "upright");
  assert.equal(judge({ ...GOOD, width: 1080, height: 1080 }, face(), 1, "1:1").good, true);
});

test("a recorded take's measures come from the looks taken while it was filmed", () => {
  const m = measuresOf(looks(), { seconds: 5.2, width: 1080, height: 1920, noFaceCheck: false });
  assert.equal(m.seconds, 5.2);
  assert.equal(m.faceSeen, 1);
  assert.ok(Math.abs((m.faceHeight ?? 0) - 0.162) < 0.001);
  assert.equal(m.shake, 0);
  assert.equal(judge(m, face(), 1).good, true);
  const none = measuresOf(looks({}, null), { seconds: 5, width: 1080, height: 1920, noFaceCheck: false });
  assert.equal(none.faceHeight, null);
  assert.equal(none.faceSeen, 0);
});

// ---------------------------------------------------------------- in French

test("in French the director speaks French; the take's badge and note stay English for the record", () => {
  const verdict = judge({ ...GOOD, faceHeight: 0.42, headroom: 0.03 }, face(), 1, "9:16", "fr");
  assert.equal(verdict.badge, "too tight");
  // What went well comes first, then the one note.
  assert.equal(verdict.say, "La lumière est belle. Une chose : le plan est trop serré et il n'y a pas de place au-dessus de votre tête pour le texte. Reculez et recommencez.");
  assert.deepEqual(verdict.findings.map((f) => f.label), ["Cadrage", "Espace au-dessus", "Lumière", "Stabilité", "Durée"]);
  assert.equal(verdict.findings.find((f) => f.key === "headroom")?.value, "3 %");
  assert.equal(judge({ ...GOOD, seconds: 1.2 }, face(), 1, "9:16", "fr").say, "La lumière est belle. Une chose : c'était 1 seconde. Tenez le plan 5 secondes, puis arrêtez.");
  const kept = judge({ ...GOOD, shake: 0.007, seconds: 26 }, face(), 1, "9:16", "fr");
  assert.equal(kept.say, "C'est la bonne.");
  assert.equal(kept.note, "a little shaky, long");
  assert.equal(takeWords(kept.note!, "fr"), "un peu instable, longue");
  assert.equal(takeWords("good shot", "fr"), "bonne prise");
  assert.equal(takeWords("good shot", "en"), "good shot");
});

test("the live director gives its advice in French", () => {
  const shot = face();
  const atLeftOfFrame = looks({}, { x: 0.02, y: 0.3, w: 0.15, h: 0.12 });
  assert.equal(advise(atLeftOfFrame, shot, WATCH, NOW, "fr").say, "Déplacez-vous un peu vers votre gauche.");
  assert.equal(advise(atLeftOfFrame, shot, { ...WATCH, mirrored: false }, NOW, "fr").say, "Tournez un peu le téléphone vers la gauche.");
  const ready = advise(looks(), shot, WATCH, NOW, "fr");
  assert.equal(ready.key, "ready");
  assert.equal(ready.say, "Bien. Restez comme ça.");
  assert.equal(advise(looks({ light: 30 }), shot, WATCH, NOW, "fr").label, "trop sombre");
});

test("a plan shows in French but keeps its English for the clips' names", () => {
  const plan = makePlan("journey", ["Kitchen"], "n");
  const fr = localPlan(plan, "fr");
  assert.equal(fr.story.name, "Difficulté, travail, victoire");
  assert.deepEqual(fr.story.beats.map((b) => b.name), ["Difficulté", "Travail", "Victoire"]);
  assert.deepEqual(fr.places, ["Cuisine"]);
  assert.equal(fr.shots[0].place, "Cuisine");
  assert.ok(fr.shots.every((s, i) => s.id === plan.shots[i].id && s.direction !== plan.shots[i].direction && s.title !== plan.shots[i].title));
  assert.equal(localPlan(plan, "en"), plan);
  assert.match(clipName(plan, plan.shots[2].id), /^03-struggle-kitchen-[a-z-]+\.mp4$/);
  // A script's shot is the client's words: only the app's own fallbacks change.
  const script = planFromScript(SCRIPT)!;
  const [hook, , broll] = localPlan(script, "fr").shots;
  assert.equal(hook.title, "The hook");
  assert.equal(hook.setup, "Plan moyen, caméra à hauteur des yeux");
  assert.equal(broll.place, "Sur le plateau");
  assert.equal(broll.setup, "Plan de coupe : personne ne parle.");
  assert.deepEqual(localPlan(script, "fr").story.beats.map((b) => b.name), ["Scènes", "Plans de coupe"]);
  assert.equal(localShot(planFromScript({ title: "T", scenes: [{ setup: "Wide shot" }] })!.shots[0], "fr").title, "Scène 1");
});
