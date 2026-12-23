import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { coverFit, drawCover, LAYOUTS, typeset, type Box } from "../src/covers.ts";
import { lookFor, plainOptions, splitHeadline, type Candidate } from "../src/thumbnails.ts";

let dir: string;
let busy: string;
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "covers-"));
  // A bright, busy picture with a calm floor: the hardest case for white letters.
  const c = createCanvas(1080, 1920);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#D9D4CB";
  ctx.fillRect(0, 0, 1080, 1920);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 3 ? "#FFFFFF" : "#6B6256";
    ctx.fillRect((i * 97) % 1080, (i * 53) % 900, 60, 24);
  }
  busy = path.join(dir, "busy.jpg");
  await writeFile(busy, await c.encode("jpeg", 90));
});
after(() => rm(dir, { recursive: true, force: true }));

const look = lookFor(null, { colors: ["#F2C14E", "#1E1D1B"] });
const face: Box = { x: 0.35, y: 0.24, w: 0.3, h: 0.17 };
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

test("words stay off the face, inside the grid's crop, and read on any picture", async () => {
  for (const layout of LAYOUTS.filter((l) => l !== "clean")) {
    for (const words of [{ lead: "Comment poser", main: "du gypse", accent: "gypse" }, { lead: "", main: "Une terrasse à 8 500 $", accent: "" }, { lead: "", main: "Microneedling", accent: "" }]) {
      const c = await drawCover({ frame: busy, faces: [face], look, words, layout, aspect: "9:16", W: 1080, H: 1920 });
      assert.ok(c.box, `${layout}: drawn`);
      assert.equal(overlap(c.box, face), 0, `${layout} "${words.main}" covers the face`);
      assert.ok(c.box.y >= 0.19 && c.box.y + c.box.h <= 0.79, `${layout} "${words.main}" at ${c.box.y.toFixed(2)}-${(c.box.y + c.box.h).toFixed(2)}`);
      assert.ok(c.box.x >= 0.06 && c.box.x + c.box.w <= 0.94, `${layout} "${words.main}" runs off the side`);
      assert.ok((c.contrast ?? 0) >= 4, `${layout} "${words.main}" contrast ${c.contrast}`);
    }
  }
});

test("every shape of video gets a cover of its own size; no words, no text", async () => {
  for (const [aspect, W, H] of [["16:9", 1920, 1080], ["1:1", 1080, 1080], ["4:5", 1080, 1350]] as const) {
    const c = await drawCover({ frame: busy, faces: [], look, words: { lead: "", main: "Avant et après", accent: "" }, layout: "plain", aspect, W, H });
    const image = await loadImage(c.jpeg);
    assert.deepEqual([image.width, image.height], [W, H]);
    assert.ok(c.box);
  }
  const clean = await drawCover({ frame: busy, faces: [], look, words: { lead: "", main: "", accent: "" }, layout: "plain", aspect: "9:16", W: 1080, H: 1920 });
  assert.equal(clean.layout, "clean");
  // Asked to go behind someone, with nobody cut out: in front.
  const alone = await drawCover({ frame: busy, faces: [], look, words: { lead: "", main: "Bonjour", accent: "" }, layout: "behind", aspect: "9:16", W: 1080, H: 1920 });
  assert.equal(alone.layout, "plain");
});

test("words on a strip read on every part of its gradient", async () => {
  const warm = { ...look, colors: { ...look.colors, title: "#FFF0DE", highlight: "#FF6A3D", background: "#4A0F0A" }, gradients: { highlight: { stops: ["#FFF7B0", "#FFE95E", "#FFCF1F"], angle: 180 } } };
  const c = await drawCover({ frame: busy, faces: [], look: warm, words: { lead: "", main: "Tacos de minuit", accent: "" }, layout: "boxed", aspect: "9:16", W: 1080, H: 1920 });
  assert.ok((c.contrast ?? 0) >= 4.5, `contrast ${c.contrast}`);
});

test("a line keeps its unit, and accents get their room", () => {
  const ctx = createCanvas(1080, 1920).getContext("2d");
  const price = typeset(ctx, look, { lead: "", main: "Une terrasse à 8 500 $", accent: "" }, 1080, 1920, { w: 850, h: 500, most: 0.09 })!;
  assert.ok(price.lines.some((l) => l.text.includes("8\u00a0500\u00a0$")), price.lines.map((l) => l.text).join(" / "));
  const box = { w: 420, h: 500, most: 0.06 };
  const plain = typeset(ctx, look, { lead: "", main: "Trente decembre", accent: "" }, 1080, 1920, box)!;
  const accented = typeset(ctx, look, { lead: "", main: "Trente décembre", accent: "" }, 1080, 1920, box)!;
  assert.equal(plain.lines.length, 2);
  assert.ok(accented.step / accented.cap > plain.step / plain.cap);
});

test("a cropped picture keeps the face in it", () => {
  const f = { x: 0.05, y: 0.2, w: 0.1, h: 0.2 };
  const fit = coverFit(1920, 1080, 1080, 1920, [f]);
  const left = fit.x + f.x * fit.w;
  assert.ok(left >= 0 && left + f.w * fit.w <= 1080);
  assert.ok(fit.x <= 0 && fit.x + fit.w >= 1080 && fit.y <= 0 && fit.y + fit.h >= 1920);
});

test("a title becomes the small words and the ones that count", () => {
  assert.deepEqual(splitHeadline("Why our croissant has 27 layers"), { lead: "Why our croissant has", main: "27 layers", accent: "" });
  assert.deepEqual(splitHeadline("Pumpkin latte"), { lead: "", main: "Pumpkin latte", accent: "Pumpkin" });
  assert.equal(splitHeadline("Comment poser du gypse sans fissure").main, "sans fissure");
  assert.deepEqual(splitHeadline("  "), { lead: "", main: "", accent: "" });
});

test("without Claude there are still three different covers", () => {
  const frame = (at: number): Candidate => ({ at, shot: 0, file: "", seen: { faces: [], text: [] }, sharp: 1, light: 0.5, calm: 0.6, score: 1 });
  const options = plainOptions("Why our croissant has 27 layers", [frame(1), frame(4), frame(8)], true);
  assert.deepEqual(options.map((o) => o.layout), ["number", "band", "boxed"]);
  assert.deepEqual(options.map((o) => o.frame), [0, 1, 2]);
  assert.deepEqual(plainOptions("Bonjour", [frame(1)], true).map((o) => o.frame), [0, 0, 0]);
});

test("the look: the video's own, the client's, the strategist's, then the kit's colors", () => {
  const own = { fonts: { title: "bebas", accent: "caveat", text: "inter" }, colors: { title: "#FFFFFF", accent: "#FF5C8A", text: "#FFFFFF", highlight: "#FF5C8A", background: "#101018" } };
  const brand = { ...own, fonts: { ...own.fonts, title: "anton" } };
  assert.equal(lookFor(own, { typography: brand }).fonts.title, "bebas");
  assert.equal(lookFor(null, { typography: brand }).fonts.title, "anton");
  assert.equal(lookFor(null, null, { ...own, why: "", options: [] }).fonts.title, "bebas");
  assert.equal(look.colors.highlight, "#F2C14E");
  assert.equal(look.colors.background, "#1E1D1B");
});
