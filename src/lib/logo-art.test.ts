import { test } from "node:test";
import assert from "node:assert/strict";
import { artSvg, cleanArt, contrast, pathPoints, readPath, readsOnWhite } from "./logo-art.ts";

const near = (a: number, b: number, by = 0.6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test("a path is read, with its implied lines and its glued arc flags", () => {
  assert.deepEqual(readPath("M0 0 10 10-5,5Z")?.map((s) => s.cmd), ["M", "L", "L", "Z"]);
  assert.deepEqual(readPath("M10 50a40 40 0 0180 0")?.[1].args, [40, 40, 0, 0, 1, 80, 0]);
  assert.equal(readPath("M1.5.5L-.5-.5")?.length, 2);
});

test("anything but path data is refused", () => {
  for (const bad of ["", "L10 10", "M0", "M0 0 url(#x)", 'M0 0"/><script>', "M0 0 L99999 5", "M0 0 A5 5 0 2 1 9 9", "M0 0 B 5 5"]) assert.equal(readPath(bad), null, bad);
});

test("a circle drawn with two arcs measures as a circle", () => {
  const art = cleanArt({ parts: [{ d: "M10 50A40 40 0 1 0 90 50A40 40 0 1 0 10 50Z" }] });
  assert.ok(art);
  near(art.box[0], 10);
  near(art.box[1], 10);
  near(art.box[2], 90);
  near(art.box[3], 90);
});

test("curves are measured by where they go, not by their control points", () => {
  const ys = pathPoints(readPath("M0 50C0 0 100 0 100 50")!).map((p) => p[1]);
  near(Math.min(...ys), 12.5);
  const smooth = pathPoints(readPath("M0 50q25-50 50 0t50 0")!).map((p) => p[1]);
  near(Math.min(...smooth), 25);
  near(Math.max(...smooth), 75);
});

test("a line counts its thickness, and stays thick enough to see small", () => {
  const art = cleanArt({ parts: [{ d: "M20 50H80", stroke: 1 }, { d: "M50 20V80", stroke: 10, tone: "second" }] });
  assert.equal(art?.parts[0].stroke, 3);
  assert.equal(art?.parts[1].tone, "second");
  assert.deepEqual(art?.box, [18.5, 15, 81.5, 85]);
});

test("shapes off the page are left out, and a mark with nothing left isn't one", () => {
  assert.equal(cleanArt({ parts: [{ d: "M300 300H400V400Z" }] }), null);
  assert.equal(cleanArt({ parts: [{ d: "M50 50H52V52Z" }] }), null);
  assert.equal(cleanArt({ parts: [{ d: "M0 0H90V90Z" }, { d: "M0 0<script>" }] })?.parts.length, 1);
  assert.equal(cleanArt(null), null);
});

test("the picture of a mark holds its shapes and nothing else", () => {
  const svg = artSvg(cleanArt({ parts: [{ d: "M0 0H90V90Z", rule: "evenodd" }] })!, { main: "#112233", second: "#445566" }, "#FFFFFF");
  assert.match(svg, /fill="#112233" fill-rule="evenodd"/);
  assert.match(svg, /<rect [^>]*fill="#FFFFFF"/);
});

test("a pale color is darkened until it reads on white, a dark one is left alone", () => {
  assert.ok(contrast(readsOnWhite("#F6D43A", 2.4), "#FFFFFF") >= 2.4);
  assert.equal(readsOnWhite("#14213D", 2.4), "#14213D");
});
