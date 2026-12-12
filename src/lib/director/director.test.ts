// The Filming Director's planner and its judgement of a take:  node --test src/lib/director/

import assert from "node:assert/strict";
import { test } from "node:test";
import { judge } from "./judge.ts";
import { clipName, makePlan, swapShot } from "./plan.ts";
import { planFromScript } from "./script-plan.ts";
import { SCENES, STORIES } from "./scenes.ts";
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
