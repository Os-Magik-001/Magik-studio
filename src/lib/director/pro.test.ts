import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_PRO, review, scriptMatch, wordsOf, type ProMeasures } from "./pro.ts";
import { judge } from "./judge.ts";
import type { Measures, Shot } from "./types.ts";

const shot: Shot = {
  id: "sc1",
  beat: "scene",
  place: "Counter",
  title: "Bonjour",
  direction: "Léa greets the camera.",
  feeling: "welcome",
  moods: ["work"],
  subject: "face",
  framing: "medium",
  camera: "back",
  zoom: "1x",
  setup: "Medium shot.",
  tip: "",
  hold: 4,
  textRoom: false,
  lines: "Léa: Ici, on se lève avant le soleil.",
  delivery: "warm, smiling",
};

const measures = (pro: Partial<ProMeasures>): Measures => ({
  seconds: 5,
  width: 1080,
  height: 1920,
  faceSeen: 1,
  faceHeight: 0.22,
  headroom: 0.2,
  light: 140,
  blown: 0,
  contrast: 40,
  side: 0,
  shake: 0.002,
  noFaceCheck: false,
  pro: { ...EMPTY_PRO, ...pro },
});

const voice = { level: -24, speaking: 0.6, leadIn: 0.6, tail: 0.8, cutOff: false, clipped: false };

test("words of a line: no speaker, no accents, elisions split", () => {
  assert.deepEqual(wordsOf("Léa: C'est l'été !"), ["c", "est", "l", "ete"]);
});

test("the script said word for word covers it all", () => {
  const m = scriptMatch(shot.lines!, "ici on se lève avant le soleil");
  assert.equal(m.coverage, 1);
  assert.deepEqual(m.missing, []);
});

test("a skipped part of the script is named, and fillers are counted", () => {
  const m = scriptMatch(shot.lines!, "euh ici on se lève euh");
  assert.ok((m.coverage ?? 1) < 0.75);
  assert.deepEqual(m.missing, ["avant le soleil"]);
  assert.equal(m.fillers, 2);
});

test("a take that misses the script is retaken, with the missing words", () => {
  const v = judge(measures({ voice, speech: { heard: "ici on se lève", coverage: 0.57, missing: ["avant le soleil"], fillers: 0, wordsPerSecond: 2.2 } }), shot, 1, "9:16", "fr");
  assert.equal(v.good, false);
  assert.equal(v.badge, "off script");
  assert.match(v.say, /avant le soleil/);
});

test("cut-off words ask for a retake", () => {
  const v = judge(measures({ voice: { ...voice, cutOff: true }, speech: { heard: "ici on se lève avant le soleil", coverage: 1, missing: [], fillers: 0, wordsPerSecond: 2.4 } }), shot, 1);
  assert.equal(v.badge, "cut off");
});

test("eyes away from the lens on a line ask for a retake", () => {
  const v = judge(measures({ eyeContact: 0.3, voice }), shot, 1, "9:16", "fr");
  assert.equal(v.badge, "eyes away");
  assert.match(v.say, /objectif/);
});

test("a good take is kept, with one tip like a director gives", () => {
  const v = judge(measures({ eyeContact: 0.9, smile: 0.05, expression: 0.02, voice, speech: { heard: "ici on se lève avant le soleil", coverage: 1, missing: [], fillers: 0, wordsPerSecond: 2.5 } }), shot, 1, "9:16", "fr");
  assert.equal(v.good, true);
  // The note is something to do (an action), not a feeling to show.
  assert.match(v.say, /confiiez un secret/);
  assert.ok(v.scores?.some((s) => s.key === "confidence"));
});

test("a tilted horizon and a backlit face are caught", () => {
  assert.equal(review({ ...EMPTY_PRO, horizon: 9 }, shot).retake?.badge, "tilted");
  assert.equal(review({ ...EMPTY_PRO, backlit: 0.5 }, shot).retake?.badge, "backlit");
});
