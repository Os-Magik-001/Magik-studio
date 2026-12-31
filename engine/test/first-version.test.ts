// What makes a first version the right one: people upright, choices held to, nothing on a face, and
// every skill answered for.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Look } from "../src/clips/framing.ts";
import { clearFaces, coveredIn, describeCovered } from "../src/covered.ts";
import { designSystem } from "../src/design.ts";
import { drawnByDesigner } from "../src/job.ts";
import { parseStoredPlan, type Clip, type EditPlan } from "../src/plan.ts";
import { checkLine, checkNotes, saidLines, unanswered, type Check } from "../src/skillcheck.ts";
import { loadSkills } from "../src/skills.ts";
import { followTurns, turnedPoint, turnFrom, turnsOf } from "../src/upright.ts";
import { describeWishes, NO_WISHES, obey, parseWishes, wantsCircles } from "../src/wishes.ts";

const plan = (extra: Partial<EditPlan> = {}): EditPlan => ({
  ...parseStoredPlan({ summary: "s", segments: [{ clip: "C1", start: 0, end: 4, purpose: "hook", focus: { x: 0.2, y: 0.4 } }, { clip: "C2", start: 0, end: 4, purpose: "talk", transition_in: { type: "crossfade", seconds: 0.4 } }], on_screen_text: [], end_card: { include: false, headline: null, seconds: 0 }, open_questions: [] })!,
  ...extra,
});
const title = (over: Partial<EditPlan["on_screen_text"][number]> = {}) => ({ text: "IMMOBILIER", start: 1, end: 3, style: "title" as const, position: "center" as const, animation: "none" as const, color: null, accent: null, behind_subject: false, ...over });
const graphic = (kind: EditPlan["graphics"][number]["kind"], y = 0.4) => ({ kind, start: 1, end: 3, text: "", x: 0.5, y, size: 1 });

test("people lying on their side are seen, and a head that leans isn't", () => {
  // Measured on a real shoot (MVI files with no rotation written in them).
  assert.equal(turnFrom([[97, 86, 99], [87, 103, 98], [87, 104, 96]]), 270);
  assert.equal(turnFrom([[-92], [-88], [-95]]), 90);
  assert.equal(turnFrom([[178], [-176], [181]]), 180);
  assert.equal(turnFrom([[6], [-14], [25]]), 0);
  assert.equal(turnFrom([[95], [], []]), null, "one face in one frame proves nothing");
  assert.equal(turnFrom([[90, 0], [92, 3], [88, -4]]), null, "half the people upright: someone is lying down");
  const c = (turn: 0 | 90 | 180 | 270 | null, width = 1920) => ({ width, height: 1080, turn });
  assert.deepEqual(turnsOf([c(270), c(null), c(270)]), [270, 270, 270]);
  assert.deepEqual(turnsOf([c(270), c(null), c(0)]), [270, 0, 0], "the shoot disagrees: left as it is");
  assert.deepEqual(turnsOf([c(270), c(null)]), [270, 0]);
});

test("a cut planned on footage lying down follows it when it stands up", () => {
  const near = (a: { x: number; y: number }, b: { x: number; y: number }) => assert.ok(Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9, JSON.stringify([a, b]));
  for (const turn of [90, 180, 270] as const) {
    let p = { x: 0.2, y: 0.4 };
    for (let k = 0; k < 360 / (turn === 180 ? 180 : 90); k++) p = turnedPoint(p, turn);
    near(p, { x: 0.2, y: 0.4 });
  }
  const clips = [{ id: "C1", turn: 270 }, { id: "C2" }] as unknown as Clip[];
  const { plan: now, moved } = followTurns(plan(), clips);
  assert.deepEqual(moved, ["C1"]);
  near(now.segments[0].focus, { x: 0.4, y: 0.8 });
  assert.deepEqual(now.segments[1].focus, { x: 0.5, y: 0.5 });
  assert.deepEqual(followTurns(now, clips), { plan: now, moved: [] }, "once is enough");
});

test("circles only come when someone asks for one", () => {
  for (const no of ["delete all the circles", "enlève le cercle gris à 0:01", "Pas de cercles", "no circles. big titles", null, "un plus gros focus sur la machine"]) assert.equal(wantsCircles(no), false, String(no));
  for (const yes of ["draw a circle around the price", "Entoure le prix d'un cercle", "no emojis. circle the machine"]) assert.equal(wantsCircles(yes), true, yes);
  const drawn = plan({ graphics: [graphic("circle"), graphic("counter")] });
  assert.deepEqual(obey(drawn, NO_WISHES, false).plan.graphics.map((g) => g.kind), ["counter"]);
  assert.equal(obey(drawn, NO_WISHES, true).changed.length, 0);
});

test("what was chosen before launching is said, and held to", () => {
  assert.deepEqual(parseWishes(null), NO_WISHES);
  assert.deepEqual(parseWishes({ length: "for ever", graphics: "full", open: 4 }), { ...NO_WISHES, graphics: "full" });
  assert.equal(describeWishes(NO_WISHES), null);
  const w = parseWishes({ length: "30-60", graphics: "none", captions: "none", joins: "cuts", music: "none", avoid: " emojis " });
  const said = describeWishes(w)!;
  for (const part of [/between 30 and 60 seconds/, /No graphics/, /No captions/, /Straight cuts/, /No music/, /Never: emojis/]) assert.match(said, part);
  const { plan: held, changed } = obey(plan({ graphics: [graphic("counter")], on_screen_text: [title(), title({ style: "caption" })], captions: { ...plan().captions, mode: "auto" }, music: { track: "x", start: 0, volume: "low", sections: [] } }), w, true);
  assert.equal(changed.length, 4);
  assert.deepEqual([held.graphics, held.on_screen_text, held.captions.mode, held.music.track, held.segments[1].transition_in.type], [[], [], "off", null, "cut"]);
});

test("the motion designer draws first versions, unless few or no graphics are wanted", () => {
  const v = { exact: false, previousDesign: false, first: true, clean: false, graphics: "auto" as const, kit: false };
  assert.equal(drawnByDesigner(v), true);
  assert.equal(drawnByDesigner({ ...v, clean: true }), false);
  assert.equal(drawnByDesigner({ ...v, graphics: "light" }), false);
  assert.equal(drawnByDesigner({ ...v, graphics: "none", kit: true }), false);
  assert.equal(drawnByDesigner({ ...v, first: false }), false, "a revision keeps the graphics it has");
  assert.equal(drawnByDesigner({ ...v, first: false, previousDesign: true }), true);
  assert.equal(drawnByDesigner({ ...v, exact: true }), false);
});

test("something over a face is found, a full-frame scene isn't one", () => {
  const [cols, rows] = [18, 32];
  const looks: Look[] = Array.from({ length: 16 }, (_, k) => ({ t: k / 8, faces: [{ x: 0.3, y: 0.3, w: 0.4, h: 0.2 }] }));
  const film = (paint: (k: number, x: number, y: number) => boolean) => Buffer.from(looks.flatMap((_, k) => Array.from({ length: cols * rows }, (_, i) => (paint(k, (i % cols) / cols, Math.floor(i / cols) / rows) ? 200 : 3))));
  const over = coveredIn(looks, film((k, _x, y) => k >= 4 && k < 12 && y >= 0.36 && y < 0.42), cols, rows);
  assert.equal(over.length, 1);
  assert.deepEqual([over[0].start, over[0].end], [0.5, 1.5]);
  assert.ok(over[0].share > 0.2 && over[0].share < 0.5, String(over[0].share));
  assert.equal(coveredIn(looks, film((_k, _x, y) => y > 0.7 && y < 0.8), cols, rows).length, 0, "captions below the chin");
  assert.equal(coveredIn(looks, film(() => true), cols, rows).length, 0, "a scene that replaces the picture");
  assert.equal(coveredIn(looks, film((k) => k === 5), cols, rows).length, 0, "a flash");
});

test("what still sits on a face is moved to a free place, or goes", () => {
  const c = { start: 1.2, end: 2, share: 0.3, face: { top: 0.42, bottom: 0.6 } };
  const { plan: clear, changed } = clearFaces(plan({ on_screen_text: [title(), title({ text: "PRIX", start: 5, end: 6 })], graphics: [graphic("emoji", 0.5), graphic("counter", 0.8)] }), [c]);
  assert.deepEqual(clear.on_screen_text.map((t) => [t.text, t.position]), [["IMMOBILIER", "top"], ["PRIX", "center"]]);
  assert.deepEqual(clear.graphics.map((g) => g.kind), ["counter"]);
  assert.equal(changed.length, 2);
  assert.match(describeCovered(c, plan({ on_screen_text: [title()] })), /30% of a face.*IMMOBILIER.*top and bottom are free/);
  const captions = clearFaces(plan({ captions: { ...plan().captions, mode: "auto" } }), [c]).plan.captions.places!;
  assert.ok(captions.length === 1 && captions[0].y > 0.6, JSON.stringify(captions));
});

test("every skill gets a verdict, and what is missing goes back to the editor", () => {
  const check: Check = {
    asked: [{ ask: "Horizontal", done: "no", at: null, fix: "Set shape to 16:9." }, { ask: "Open on Hanna", done: "yes", at: 0, fix: "" }],
    skills: [{ name: "hooks", state: "missing", at: 0, weight: "must", fix: "Open on the price." }, { name: "retention", state: "missing", at: 12.4, weight: "better", fix: "Cut the pause." }, { name: "ad", state: "not_for_this_video", at: null, weight: "better", fix: "" }],
  };
  assert.deepEqual(unanswered(check, ["hooks", "retention", "ad", "cutting"]), ["cutting"]);
  const { must, better } = checkNotes(check);
  assert.deepEqual(must.map((n) => n.timecodeMs), [null, 0]);
  assert.match(must[0].body, /\[must\].*not done: Horizontal.*16:9/);
  assert.deepEqual(better.map((n) => n.timecodeMs), [12400]);
  assert.match(checkLine(check), /1 of 2 done.*Horizontal.*0 applied, 2 missing, 1 not for this video/);
  assert.equal(saidLines([{ text: "Salut", start: 0, end: 0.4 }, { text: "toi.", start: 0.5, end: 0.9 }, { text: "Bon", start: 3, end: 3.3 }]), "0.0–0.9: Salut toi.\n3.0–3.3: Bon");
});

test("the motion skills reach the motion designer, and the hook skills the editor", async () => {
  const motion = await loadSkills("social_short", undefined, assert.fail, "dynamic", "", "motion");
  for (const name of ["frame-design", "motion-curves", "motion-qc", "numbers-and-screens", "object-morphs", "motion-story-devices", "designed-transitions", "3d-motion"]) assert.ok(motion.some((s) => s.name === name), name);
  const [block] = designSystem("BRIEF", motion, 1080, 1920);
  assert.ok(block.text.startsWith("BRIEF") && motion.every((s) => block.text.includes(`<skill name="${s.name}">`)));
  assert.doesNotMatch(block.text, /This video's stage/);
  assert.match(designSystem("BRIEF", [], 1920, 1080)[0].text, /1920x1080.*wide screen/s);
  const editor = await loadSkills("social_short", undefined, assert.fail, "dynamic", "");
  for (const name of ["hooks", "calls-to-action", "story-structures", "cutting", "retention"]) assert.ok(editor.some((s) => s.name === name), name);
});
