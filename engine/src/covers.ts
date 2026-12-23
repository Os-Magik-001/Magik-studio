// Draws one cover (thumbnail) of a video: a real frame of it, two to five words in the brand's
// look, and nothing else. The words go where the picture is calm, never over a face, inside the
// part of the frame that survives a profile grid, and always at a contrast that reads.

import { readFile } from "node:fs/promises";
import { createCanvas, loadImage, type Canvas, type Image, type SKRSContext2D } from "@napi-rs/canvas";
import { canvasFont, inkFill, readableOn, type GradientRole, type Typography } from "./typefaces.ts";

export const LAYOUTS = ["plain", "band", "boxed", "behind", "number", "clean"] as const;
export type Layout = (typeof LAYOUTS)[number];
// `lead`: the small words before, in the accent face. `main`: what the video is about, in
// capitals. `accent`: the one word of `main` in the highlight color.
export type CoverWords = { lead: string; main: string; accent: string };
export type Box = { x: number; y: number; w: number; h: number };

type Ctx = SKRSContext2D;
type Area = { left: number; right: number; top: number; bottom: number; min: number; aim: number; most: number };

// Where the words may go, in fractions of the frame, and how tall their capitals may be, in
// fractions of its height. On 9:16 the box survives the grid's 3:4 crop and the feed's own text.
const AREAS: Record<string, Area> = {
  "9:16": { left: 0.08, right: 0.92, top: 0.2, bottom: 0.78, min: 0.036, aim: 0.066, most: 0.09 },
  "4:5": { left: 0.07, right: 0.93, top: 0.1, bottom: 0.9, min: 0.045, aim: 0.085, most: 0.12 },
  "1:1": { left: 0.07, right: 0.93, top: 0.08, bottom: 0.92, min: 0.05, aim: 0.095, most: 0.13 },
  "16:9": { left: 0.04, right: 0.96, top: 0.07, bottom: 0.93, min: 0.075, aim: 0.14, most: 0.19 },
};
const areaOf = (aspect: string) => AREAS[aspect] ?? AREAS["9:16"];
const WANTED = 4.5;

const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (r: number, g: number, b: number) => 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255);
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const fade = (hex: string, a: number) => `rgba(${rgb(hex).join(",")},${a})`;

// ---------------------------------------------------------------- the words

type Line = { text: string; words: { text: string; x: number; w: number; strong: boolean }[]; w: number };
type Block = { lead: { text: string; size: number; w: number; h: number } | null; lines: Line[]; size: number; cap: number; step: number; w: number; h: number; gap: number };

const bare = (s: string) => s.toLocaleLowerCase("fr-CA").replace(/[^\p{L}\p{N}]/gu, "");
// Nobody leaves "$", "?" or "%" alone at the start of a line.
const glue = (s: string) => s.trim().replace(/'/g, "’").replace(/\s+([$%?!:»€]|\d{3}(?!\d))/gu, "\u00a0$1").replace(/(«)\s+/gu, "$1\u00a0");
const capOf = (ctx: Ctx) => ctx.measureText("H").actualBoundingBoxAscent;

// Every way to break words into `n` lines; the one whose widest line is the shortest.
function balanced(ctx: Ctx, words: string[], n: number): string[] {
  let best: string[] = [words.join(" ")];
  let width = Infinity;
  const walk = (at: number, left: number, lines: string[]) => {
    if (left === 1) {
      const all = [...lines, words.slice(at).join(" ")];
      const w = Math.max(...all.map((l) => ctx.measureText(l).width));
      if (w < width) [best, width] = [all, w];
      return;
    }
    for (let k = at + 1; k <= words.length - left + 1; k++) walk(k, left - 1, [...lines, words.slice(at, k).join(" ")]);
  };
  walk(0, n, []);
  return best;
}

// The words as large as they go inside a width and a height.
export function typeset(ctx: Ctx, look: Typography, words: CoverWords, W: number, H: number, box: { w: number; h: number; most: number; lines?: number }): Block | null {
  const main = glue(words.main).toLocaleUpperCase("fr-CA").split(" ").filter(Boolean);
  if (!main.length) return null;
  const lead = glue(words.lead);
  const strong = new Set(glue(words.accent).split(/[ \u00a0]/).map(bare).filter(Boolean));
  const UNIT = 200;
  let best: Block | null = null;
  for (let n = 1; n <= Math.min(box.lines ?? 3, main.length); n++) {
    ctx.font = canvasFont(look, "title", UNIT);
    const lines = balanced(ctx, main, n);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const cap = capOf(ctx);
    // Capitals with an accent need the room above them.
    const tall = lines.slice(1).some((l) => /[À-ÖØ-ÝŸ]/.test(l)) ? 1.44 : 1.26;
    const fit = (size: number) => {
      const c = (cap / UNIT) * size;
      const step = c * tall;
      ctx.font = canvasFont(look, "accent", UNIT);
      const [natural, leadCap] = lead ? [ctx.measureText(lead).width, capOf(ctx)] : [0, 1];
      // The lead-in stays readable next to the words it leads to, and inside the same width.
      const leadSize = Math.min((Math.max(0.031 * H, c * 0.66) * UNIT) / leadCap, (box.w * UNIT) / Math.max(1, natural));
      ctx.font = canvasFont(look, "accent", leadSize);
      const l = lead ? { text: lead, size: leadSize, w: ctx.measureText(lead).width, h: capOf(ctx) } : null;
      const gap = l ? c * (/^[^À-ÖØ-ÝŸ]*$/.test(lines[0]) ? 0.4 : 0.56) : 0;
      return { c, step, l, gap, h: c + step * (n - 1) + (l ? l.h + gap : 0) };
    };
    let size = Math.min((UNIT * box.w) / widest, (UNIT * box.most * H) / cap);
    while (size > 12 && fit(size).h > box.h) size *= 0.96;
    const f = fit(size);
    if (f.l && f.l.h < 0.022 * H) continue; // too long to be read above the rest
    // One more line has to earn its place.
    if (best && size < best.size * 1.14) continue;
    ctx.font = canvasFont(look, "title", size);
    const space = ctx.measureText(" ").width;
    const set: Line[] = lines.map((text) => {
      let x = 0;
      const parts = text.split(" ").map((w) => {
        const width = ctx.measureText(w).width;
        const part = { text: w, x, w: width, strong: !lead && w.split("\u00a0").some((p) => strong.has(bare(p))) };
        x += width + space;
        return part;
      });
      return { text, words: parts, w: x - space };
    });
    best = { lead: f.l, lines: set, size, cap: f.c, step: f.step, gap: f.gap, w: Math.max(...set.map((l) => l.w), f.l?.w ?? 0), h: f.h };
  }
  return best;
}

type Side = "left" | "center" | "right";
const startOf = (side: Side, w: number, blockW: number) => (side === "left" ? 0 : side === "right" ? blockW - w : (blockW - w) / 2);

// Draws the block with its top left corner at (x, y). `ink` null: black, to measure letters.
function drawBlock(ctx: Ctx, look: Typography, b: Block, x: number, y: number, side: Side, ink: { title: string | null; plain?: boolean } | null) {
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const paint = (role: GradientRole, box: Box) => (ink ? inkFill(ctx, look, role, box) : "#000");
  let top = y;
  if (b.lead) {
    ctx.font = canvasFont(look, "accent", b.lead.size);
    const lx = x + startOf(side, b.lead.w, b.w);
    ctx.fillStyle = ink?.title ?? paint("accent", { x: lx, y: top, w: b.lead.w, h: b.lead.h });
    ctx.fillText(b.lead.text, lx, top + b.lead.h);
    top += b.lead.h + b.gap;
  }
  ctx.font = canvasFont(look, "title", b.size);
  const height = b.cap + b.step * (b.lines.length - 1);
  b.lines.forEach((line, i) => {
    const lx = x + startOf(side, line.w, b.w);
    const base = top + b.cap + b.step * i;
    for (const w of line.words) {
      const box = { x: lx + w.x, y: base - b.cap, w: w.w, h: b.cap };
      ctx.fillStyle = w.strong && !ink?.plain ? paint("highlight", box) : (ink?.title ?? paint("title", { x, y: top, w: b.w, h: height }));
      ctx.fillText(w.text, lx + w.x, base);
    }
  });
}

// ---------------------------------------------------------------- the picture

// The picture covers the whole frame, cropped around the faces when its shape differs.
export function coverFit(iw: number, ih: number, W: number, H: number, faces: Box[]) {
  const k = Math.max(W / iw, H / ih);
  const [w, h] = [iw * k, ih * k];
  const fx = faces.length ? faces.reduce((s, f) => s + f.x + f.w / 2, 0) / faces.length : 0.5;
  const fy = faces.length ? Math.max(0, faces[0].y + faces[0].h * 0.5 + 0.08) : 0.5;
  const clamp = (v: number, low: number) => Math.min(0, Math.max(low, v));
  return { x: clamp(W / 2 - fx * w, W - w), y: clamp(H / 2 - fy * h, H - h), w, h };
}

// How busy the picture is, cell by cell: 0 is a plain wall.
type Map2 = { cols: number; rows: number; busy: Float32Array };
function busyMap(canvas: Canvas): Map2 {
  const cols = 36;
  const rows = Math.round((cols * canvas.height) / canvas.width);
  const s = 6;
  const small = createCanvas(cols * s, rows * s);
  const ctx = small.getContext("2d");
  ctx.drawImage(canvas, 0, 0, small.width, small.height);
  const { data } = ctx.getImageData(0, 0, small.width, small.height);
  const y = (i: number, j: number) => {
    const k = (j * small.width + i) * 4;
    return 0.3 * data[k] + 0.59 * data[k + 1] + 0.11 * data[k + 2];
  };
  const busy = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      let sum = 0;
      for (let j = r * s; j < r * s + s - 1; j++) for (let i = c * s; i < c * s + s - 1; i++) sum += Math.abs(y(i + 1, j) - y(i, j)) + Math.abs(y(i, j + 1) - y(i, j));
      busy[r * cols + c] = Math.min(1, sum / ((s - 1) * (s - 1)) / 40);
    }
  return { cols, rows, busy };
}
function busyIn(m: Map2, b: Box) {
  let sum = 0;
  let n = 0;
  for (let r = Math.max(0, Math.floor(b.y * m.rows)); r < Math.min(m.rows, Math.ceil((b.y + b.h) * m.rows)); r++)
    for (let c = Math.max(0, Math.floor(b.x * m.cols)); c < Math.min(m.cols, Math.ceil((b.x + b.w) * m.cols)); c++) {
      sum += m.busy[r * m.cols + c];
      n++;
    }
  return n ? sum / n : 1;
}
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

// The place where the block costs the picture least.
// `pad`: what a block or a strip adds around the words.
function place(m: Map2, faces: Box[], area: Area, aspect: string, bw: number, bh: number, pad: { x: number; y: number }): { x: number; y: number; side: Side; cost: number } {
  const wide = aspect === "16:9";
  const sides: Side[] = wide ? ["left", "right", "center"] : ["center"];
  let best = { x: area.left, y: area.top, side: sides[0], cost: Infinity };
  for (const side of sides) {
    for (let y = area.top; y <= area.bottom - bh + 1e-6; y += 0.01) {
      // The feed's buttons sit on the right of a vertical video's lower half.
      const right = aspect === "9:16" && y + bh > 0.5 ? 0.87 : area.right;
      const x = side === "left" ? area.left : side === "right" ? right - bw : (area.left + right) / 2 - bw / 2;
      if (x < area.left - 0.005 || x + bw > right + 0.005) continue;
      const box = { x: x - pad.x, y: y - pad.y, w: bw + pad.x * 2, h: bh + pad.y * 2 };
      let cost = busyIn(m, { x: x - 0.02, y: y - 0.01, w: bw + 0.04, h: bh + 0.02 }) * 1.1;
      for (const f of faces) {
        // The face itself is never covered; the hair above it only if there is no other place.
        cost += (shared(box, { x: f.x, y: f.y - f.h * 0.06, w: f.w, h: f.h * 1.16 }) / (f.w * f.h)) * 9;
        cost += (shared(box, { x: f.x, y: f.y - f.h * 0.5, w: f.w, h: f.h * 0.44 }) / (f.w * f.h)) * 1.6;
      }
      if (wide && x + bw > 0.85 && y + bh > 0.88) cost += 1; // the video's length is written there
      if (wide && side === "center" && faces.length) cost += 0.25;
      // Near the middle of the grid's crop, a little under the face.
      const home = wide ? 0.5 : faces.length ? Math.min(0.7, faces[0].y + faces[0].h * 1.5 + bh / 2) : 0.5;
      cost += Math.abs(y + bh / 2 - home) * 0.35;
      if (cost < best.cost) best = { x, y, side, cost };
    }
  }
  return best;
}

// The contrast of a color against the pixels right behind the letters: the tenth that reads worst.
// A gradient reads as badly as the worst of its colors.
const contrastBehind = (ctx: Ctx, mask: Canvas, at: Box, inks: string[]) => Math.min(...inks.map((hex) => contrastOf(ctx, mask, at, hex)));
function contrastOf(ctx: Ctx, mask: Canvas, at: Box, hex: string) {
  const [x, y, w, h] = [Math.max(0, Math.floor(at.x)), Math.max(0, Math.floor(at.y)), Math.ceil(at.w), Math.ceil(at.h)];
  const under = ctx.getImageData(x, y, w, h).data;
  const letters = mask.getContext("2d").getImageData(x, y, w, h).data;
  const own = luminance(...rgb(hex));
  const all: number[] = [];
  for (let k = 0; k < under.length; k += 4 * 5) if (letters[k + 3] > 128) all.push(ratio(own, luminance(under[k], under[k + 1], under[k + 2])));
  if (!all.length) return 21;
  all.sort((a, b) => a - b);
  return all[Math.floor(all.length * 0.1)];
}

// ---------------------------------------------------------------- one cover

export type CoverInput = { frame: string; faces: Box[]; matte?: string | null; look: Typography; words: CoverWords; layout: Layout; aspect: string; W: number; H: number };
export type Cover = { jpeg: Buffer; layout: Layout; contrast: number | null; box: Box | null };

export async function drawCover(input: CoverInput): Promise<Cover> {
  const { look, aspect, W, H } = input;
  const area = areaOf(aspect);
  const image: Image = await loadImage(await readFile(input.frame));
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  const fit = coverFit(image.width, image.height, W, H, input.faces);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, fit.x, fit.y, fit.w, fit.h);
  // The faces where they land on the cover, in fractions of it.
  const faces = input.faces.map((f) => ({ x: (fit.x + f.x * fit.w) / W, y: (fit.y + f.y * fit.h) / H, w: (f.w * fit.w) / W, h: (f.h * fit.h) / H }));
  const done = async (layout: Layout, contrast: number | null, box: Box | null): Promise<Cover> => ({ jpeg: await canvas.encode("jpeg", 92), layout, contrast, box });
  if (input.layout === "clean" || !input.words.main.trim()) return done("clean", null, null);

  if (input.layout === "behind" && input.matte) {
    const made = await drawBehind(ctx, input, image, fit, area);
    if (made) return done("behind", made.contrast, made.box);
  }
  let layout: Layout = input.layout === "behind" || (input.layout === "number" && !/\d/.test(input.words.main)) ? "plain" : input.layout;

  const wide = aspect === "16:9";
  const map = busyMap(canvas);
  const room = { w: (wide ? 0.56 : area.right - area.left) * W, h: (wide ? 0.72 : layout === "number" ? 0.3 : 0.26) * H, most: layout === "number" ? area.most * 1.45 : area.aim * (input.words.main.length <= 9 ? 1.3 : 1) };
  let block: Block | null = null;
  let spot: ReturnType<typeof place> | null = null;
  // Large first; smaller while it would cover a face.
  for (const k of [1, 0.88, 0.76, 0.66]) {
    const b = typeset(ctx, look, input.words, W, H, { w: Math.min(room.w, (aspect === "9:16" ? 0.79 : 1) * W) * (k < 0.8 ? 0.94 : 1), h: room.h * k, most: Math.max(area.min, room.most * k) });
    if (!b) break;
    const pad = layout === "band" ? 0.62 : layout === "boxed" ? 0.34 : 0;
    const s = place(map, faces, area, aspect, b.w / W, b.h / H, { x: (pad * b.cap) / W, y: (pad * b.cap) / H });
    if (!spot || s.cost < spot.cost - 0.12) [block, spot] = [b, s];
    if (spot.cost < 0.75) break;
  }
  if (!block || !spot || !Number.isFinite(spot.cost)) return done("clean", null, null);
  const x = spot.x * W;
  const y = spot.y * H;
  const b = block;

  const mask = createCanvas(W, H);
  drawBlock(mask.getContext("2d"), look, b, x, y, spot.side, null);
  const bounds = { x, y: y - b.cap * 0.2, w: b.w, h: b.h + b.cap * 0.4 };
  const title = look.colors.title;
  const inks = look.gradients?.title?.stops ?? [title];

  // The lead-in has its own color: both have to read.
  const reads = () => {
    if (!b.lead) return contrastBehind(ctx, mask, bounds, inks);
    const split = y + b.lead.h + b.gap * 0.4;
    const small = look.gradients?.accent?.stops ?? [look.colors.accent];
    return Math.min(contrastBehind(ctx, mask, { ...bounds, h: split - bounds.y }, small), contrastBehind(ctx, mask, { ...bounds, y: split, h: bounds.y + bounds.h - split }, inks));
  };

  if (layout === "plain" || layout === "number") {
    // A soft shade under the words, only as strong as they need. Black or white: the brand's
    // colors go in the words, never over the room.
    const dark = luminance(...rgb(title)) > 0.35;
    const shade = dark ? "#0B0B0C" : "#FFFFFF";
    const clean = ctx.getImageData(0, 0, W, H);
    let contrast = reads();
    for (let a = 0.24; contrast < WANTED && a <= 0.8; a += 0.08) {
      ctx.putImageData(clean, 0, 0);
      softShade(ctx, bounds, shade, a, W, H, b.cap);
      contrast = reads();
    }
    if (contrast >= WANTED * 0.92) {
      ctx.save();
      ctx.shadowColor = dark ? "rgba(0,0,0,0.4)" : "rgba(255,255,255,0.35)";
      ctx.shadowBlur = b.cap * 0.22;
      ctx.shadowOffsetY = b.cap * 0.03;
      drawBlock(ctx, look, b, x, y, spot.side, { title: null });
      ctx.restore();
      return done(layout, contrast, { x: spot.x, y: spot.y, w: b.w / W, h: b.h / H });
    }
    ctx.putImageData(clean, 0, 0);
    layout = "band";
  }

  if (layout === "band") {
    // A solid block of the brand's background, from the edge of the frame to the end of the words.
    const pad = b.cap * 0.62;
    const { background } = look.colors;
    const text = readableOn(background, title);
    const left = spot.side === "left" || !wide ? 0 : x - pad;
    const right = Math.min(W * (aspect === "9:16" ? 0.94 : 1), (wide ? x : area.left * W) + b.w + pad);
    const at = wide ? x : area.left * W;
    ctx.fillStyle = fade(background, 0.96);
    ctx.beginPath();
    ctx.roundRect(left, y - pad, right - left, b.h + pad * 2, left === 0 ? [0, b.cap * 0.2, b.cap * 0.2, 0] : b.cap * 0.2);
    ctx.fill();
    drawBlock(ctx, look, b, at, y, wide ? spot.side : "left", { title: text === title ? null : text, plain: ratio(luminance(...rgb(look.colors.highlight)), luminance(...rgb(background))) < 3 });
    return done("band", ratio(luminance(...rgb(text)), luminance(...rgb(background))), { x: at / W, y: spot.y, w: b.w / W, h: b.h / H });
  }

  // Boxed: each line on its own strip of the highlight color.
  const { highlight, background } = look.colors;
  // The strip may be a gradient: the words have to read on every part of it.
  const strips = (look.gradients?.highlight?.stops ?? [highlight]).map((c) => luminance(...rgb(c)));
  const legible = (c: string) => Math.min(...strips.map((s) => ratio(luminance(...rgb(c)), s)));
  const dark = luminance(...rgb(background)) < 0.2 ? background : "#141413";
  const text = (strips.reduce((a, b) => a + b, 0) / strips.length > 0.35 ? [dark, title] : [title, dark]).find((c) => legible(c) >= 3) ?? (legible("#141413") >= legible("#FFFFFF") ? "#141413" : "#FFFFFF");
  const padX = b.cap * 0.34;
  let top = y;
  if (b.lead) {
    softShade(ctx, { x: x + startOf(spot.side, b.lead.w, b.w), y: y - b.lead.h * 0.4, w: b.lead.w, h: b.lead.h * 1.8 }, "#0B0B0C", 0.42, W, H, b.lead.h);
    top += b.lead.h + b.gap + b.cap * 0.1;
  }
  ctx.font = canvasFont(look, "title", b.size);
  const step = Math.max(b.cap * 1.52, b.step * 1.1);
  b.lines.forEach((line, i) => {
    const lx = x + startOf(spot!.side, line.w, b.w);
    const base = top + b.cap + step * i;
    const strip = { x: lx - padX, y: base - b.cap * 1.24, w: line.w + padX * 2, h: b.cap * 1.48 };
    ctx.fillStyle = inkFill(ctx, look, "highlight", strip);
    ctx.beginPath();
    ctx.roundRect(strip.x, strip.y, strip.w, strip.h, b.cap * 0.14);
    ctx.fill();
    ctx.fillStyle = text;
    ctx.textAlign = "left";
    ctx.fillText(line.text, lx, base);
  });
  if (b.lead) drawBlock(ctx, look, { ...b, lines: [] }, x, y, spot.side, { title: null });
  return done("boxed", legible(text), { x: spot.x, y: spot.y, w: b.w / W, h: b.h / H });
}

// A cloud under the words that fades out well before its edge shows.
function softShade(ctx: Ctx, b: Box, hex: string, a: number, W: number, H: number, unit: number) {
  const layer = createCanvas(W, H);
  const l = layer.getContext("2d");
  l.filter = `blur(${Math.round(unit * 0.95)}px)`;
  l.fillStyle = fade(hex, a);
  l.beginPath();
  l.roundRect(b.x - unit * 0.8, b.y - unit * 0.55, b.w + unit * 1.6, b.h + unit * 1.1, unit);
  l.fill();
  ctx.drawImage(layer, 0, 0);
}

// One long word behind the person: large, high in the frame, with the head over a small part of it.
async function drawBehind(ctx: Ctx, input: CoverInput, image: Image, fit: Box, area: Area) {
  const { look, W, H, aspect } = input;
  const words = input.words.main.trim().split(/\s+/);
  if (words.length > 3 || input.words.main.length > 16) return null;
  const b = typeset(ctx, look, input.words, W, H, { w: (aspect === "16:9" ? 0.9 : 0.88) * W, h: 0.34 * H, most: area.most * 1.5, lines: input.words.main.length > 10 ? 2 : 1 });
  if (!b || b.cap / H < area.aim * 0.85) return null;

  // The person, cut out of the same picture.
  const matte = await loadImage(await readFile(input.matte!));
  const cut = createCanvas(W, H);
  const c = cut.getContext("2d");
  c.drawImage(matte, fit.x, fit.y, fit.w, fit.h);
  const alpha = c.getImageData(0, 0, W, H);
  let person = 0;
  for (let k = 0; k < alpha.data.length; k += 4) {
    // The matte's soft edge a little tighter, so no halo of the background comes along.
    const v = Math.min(1, Math.max(0, (alpha.data[k] / 255 - 0.22) / 0.62));
    alpha.data[k + 3] = Math.round(v * 255);
    if (v > 0.5) person++;
  }
  if (person / (W * H) < 0.06) return null;

  const letters = createCanvas(W, H);
  const lc = letters.getContext("2d");
  const x = (W - b.w) / 2;
  const reach = (y: number) => {
    lc.clearRect(0, 0, W, H);
    drawBlock(lc, look, b, x, y, "center", null);
    const { data } = lc.getImageData(0, 0, W, H);
    let all = 0;
    let hidden = 0;
    for (let k = 3; k < data.length; k += 4 * 7) if (data[k] > 128) (all++, alpha.data[k] > 128 && hidden++);
    return all ? hidden / all : 1;
  };
  // Every part of the words stays readable, and nobody the cut-out missed has letters on the face.
  const spoiled = (y: number) => {
    const bands = 14;
    const all = new Array(bands).fill(0);
    const hidden = new Array(bands).fill(0);
    const { data } = lc.getImageData(0, 0, W, H);
    for (let k = 3, i = 0; k < data.length; k += 4 * 7, i += 7) {
      if (data[k] <= 128) continue;
      const n = Math.min(bands - 1, Math.max(0, Math.floor((((i % W) - x) / b.w) * bands)));
      all[n]++;
      if (alpha.data[k] > 128) hidden[n]++;
    }
    if (all.some((a, n) => a > 40 && hidden[n] / a > 0.66)) return true;
    return input.faces.some((f) => {
      const [fx, fy, fw, fh] = [fit.x + f.x * fit.w, fit.y + f.y * fit.h, f.w * fit.w, f.h * fit.h].map(Math.round);
      if (fy > y + b.h || fw < 4 || fh < 4) return false;
      const [fL, fA] = [lc.getImageData(fx, fy, fw, fh).data, c.getImageData(fx, fy, fw, fh).data];
      let over = 0;
      for (let k = 3; k < fL.length; k += 4) if (fL[k] > 128 && fA[k - 3] < 128) over++;
      return over / (fw * fh) > 0.04;
    });
  };
  const topMost = aspect === "9:16" ? 0.15 : area.top;
  let spot: { y: number; hidden: number } | null = null;
  for (let y = topMost; y + b.h / H < 0.62; y += 0.012) {
    const hidden = reach(y * H);
    if (hidden > 0.27) break;
    if (hidden > 0.03) spot = { y, hidden };
    if (hidden > 0.15) break;
  }
  if (!spot) return null;
  const y = spot.y * H;
  reach(y);
  if (spoiled(y)) return null;
  const title = look.colors.title;
  const inks = look.gradients?.title?.stops ?? [title];
  const bounds = { x, y: y - b.cap * 0.2, w: b.w, h: b.h + b.cap * 0.4 };
  const before = ctx.getImageData(0, 0, W, H);
  const dark = luminance(...rgb(title)) > 0.35;
  let contrast = contrastBehind(ctx, letters, bounds, inks);
  for (let a = 0.24; contrast < WANTED && a <= 0.72; a += 0.08) {
    ctx.putImageData(before, 0, 0);
    softShade(ctx, { x: 0, y: bounds.y - b.cap * 0.4, w: W, h: bounds.h + b.cap * 0.8 }, dark ? "#0B0B0C" : "#FFFFFF", a, W, H, b.cap);
    contrast = contrastBehind(ctx, letters, bounds, inks);
  }
  if (contrast < WANTED * 0.8) {
    ctx.putImageData(before, 0, 0);
    return null;
  }
  drawBlock(ctx, look, b, x, y, "center", { title: null });
  // The person again, over the words.
  const p = createCanvas(W, H);
  const pc = p.getContext("2d");
  pc.imageSmoothingQuality = "high";
  c.putImageData(alpha, 0, 0);
  pc.drawImage(image, fit.x, fit.y, fit.w, fit.h);
  pc.globalCompositeOperation = "destination-in";
  pc.drawImage(cut, 0, 0);
  ctx.drawImage(p, 0, 0);
  return { contrast, box: { x: x / W, y: spot.y, w: b.w / W, h: b.h / H } };
}
