// The director's shot recognition, scored on labelled frames of the studio's own shoots
// (training/frames.json: what the on-device models read on each, and the size and subject a person
// named on it). The numbers it was trained to on 2026-12-14 are the floor: a change to the
// recognition must not lose ground.  node --test src/lib/director/

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readBody } from "./vision.ts";
import { focusOf, sizeFor, type Thing } from "./recognize.ts";
import { SIZES, type Focus, type Size } from "./grammar.ts";

type Point = [number, number, number];
type Frame = {
  id: string;
  focus: Focus;
  size: Size;
  w: number;
  h: number;
  face: { x: number; y: number; w: number; h: number } | null;
  poses: Record<string, Point>[];
  hands: { n: number; box: { x: number; y: number; w: number; h: number } } | null;
  things: Thing[];
};

const { frames } = JSON.parse(readFileSync(new URL("./training/frames.json", import.meta.url), "utf8")) as { frames: Frame[] };

// The pose as the model gives it: 33 points, the ones not kept unseen.
const landmarksOf = (pose: Record<string, Point>) => Array.from({ length: 33 }, (_, i) => (pose[i] ? { x: pose[i][0], y: pose[i][1], visibility: pose[i][2] } : { x: 0, y: 0, visibility: 0 }));

function score(list: Frame[]) {
  let exact = 0;
  let near = 0;
  let subject = 0;
  for (const f of list) {
    const canvas = { width: f.w, height: f.h } as HTMLCanvasElement;
    const body = readBody({ detect: () => ({ landmarks: f.poses.map(landmarksOf) }) }, canvas);
    const reads = { face: f.face, body, hands: f.hands, things: f.things };
    const size = sizeFor(reads, { focus: f.focus, size: f.size, angle: "eye", move: "static", props: [] });
    const off = size ? Math.abs(SIZES.indexOf(size) - SIZES.indexOf(f.size)) : 9;
    if (off === 0) exact++;
    if (off <= 1) near++;
    const seen = focusOf(reads);
    // A person seen head to toe or smaller is also the place's shot.
    if (seen === f.focus || (f.focus === "person" && seen === "place" && (f.size === "ws" || f.size === "ews"))) subject++;
  }
  return { exact: exact / list.length, near: near / list.length, subject: subject / list.length };
}

test("the training set is there: real shoots and tighter crops of them", () => {
  assert.ok(frames.length >= 180);
  assert.ok(frames.filter((f) => f.id.includes("-crop-")).length >= 60);
});

test("people: the shot's size, read like a camera operator, on real frames", () => {
  const s = score(frames.filter((f) => f.focus === "person" && !f.id.includes("-crop-")));
  // Before training (2026-12-13 rules): 56% exact, 82% within one size.
  assert.ok(s.exact >= 0.72, `exact ${s.exact}`);
  assert.ok(s.near >= 0.9, `within one size ${s.near}`);
  assert.ok(s.subject >= 0.9, `subject ${s.subject}`);
});

test("people: close-ups and medium close-ups cut at the neck and the chest", () => {
  const s = score(frames.filter((f) => f.id.includes("-crop-")));
  assert.ok(s.exact >= 0.95, `exact ${s.exact}`);
});

test("everything: people, hands, things and places", () => {
  const s = score(frames);
  // Before training: 63% exact, 84% within one size, 90% the right subject.
  assert.ok(s.exact >= 0.73, `exact ${s.exact}`);
  assert.ok(s.near >= 0.86, `within one size ${s.near}`);
  assert.ok(s.subject >= 0.9, `subject ${s.subject}`);
});
