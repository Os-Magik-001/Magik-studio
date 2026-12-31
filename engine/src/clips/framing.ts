// Mass clipping: what the vertical frame shows. The footage is usually wide (an interview, a
// stage, two people at a table) and a clip is tall, so for every moment something has to be left
// out. The faces are followed in the picture itself, their mouths tell who is speaking, and the
// frame goes to that person with a plain cut, on a word boundary, the way an editor does it; two
// people answering each other fast share the screen; a slide or a screen keeps its whole width.

import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { config } from "../config.ts";
import { swiftTool } from "../swift.ts";

export type Face = { x: number; y: number; w: number; h: number; m?: number; yaw?: number };
export type Look = { t: number; faces: Face[] };
type Point = { x: number; y: number };

// How a stretch of a clip is framed. `fill`: the frame around `focus`, `zoom` closer, sliding
// along `path` (seconds from the stretch's start, focus x) when the person walks. `split`: two
// people, one above the other. `window`: the picture in a band, its whole width, or no less than
// the `span` its people need. `eyes`: where they are in the footage, for a closer frame; `head`:
// from where to where the head goes meanwhile, ears included, in shares of the footage's width.
export type Frame =
  | { kind: "fill"; focus: Point; zoom: number; path?: [number, number][]; eyes?: Point; head?: [number, number] }
  | { kind: "split"; top: Point & { zoom: number }; bottom: Point & { zoom: number } }
  | { kind: "window"; focus: Point; zoom: number; span?: number };
// `listener`: the frame on whoever listens, when they are in the same picture all along.
export type Stretch = { start: number; end: number; frame: Frame; who: number | null; listener?: Frame };
export type Source = { file: string; width: number; height: number };
export type FramingChoice = "auto" | "speaker" | "split" | "window";

const track = swiftTool("track", fileURLToPath(new URL("../../tools/track/main.swift", import.meta.url)));
export const trackTool = track;
export const trackingAvailable = () => track.available();

export const LOOKS = 8; // a second

// ---------------------------------------------------------------- watching

// The faces of a stretch of footage, LOOKS times a second.
export async function watchFaces(src: Source, from: number, to: number): Promise<Look[]> {
  const binary = await track.binary();
  const scale = Math.min(1, 1280 / Math.max(src.width, src.height));
  const [w, h] = [Math.round((src.width * scale) / 2) * 2, Math.round((src.height * scale) / 2) * 2];
  const args = [
    "-v", "error", ...(process.platform === "darwin" ? ["-hwaccel", "videotoolbox"] : []), "-ss", from.toFixed(3), "-t", (to - from).toFixed(3), "-i", src.file,
    "-an", "-vf", `fps=${LOOKS},scale=${w}:${h}`, "-f", "rawvideo", "-pix_fmt", "bgra", "-",
  ];
  return new Promise((resolve, reject) => {
    const ff = spawn(config.ffmpeg, args, { stdio: ["ignore", "pipe", "pipe"] });
    const eyes = spawn(binary, [String(w), String(h)], { stdio: ["pipe", "pipe", "ignore"] });
    let err = "";
    let out = "";
    ff.stderr.on("data", (d) => (err = (err + d).slice(-2000)));
    ff.on("error", reject);
    eyes.on("error", reject);
    ff.stdout.pipe(eyes.stdin);
    eyes.stdin.on("error", () => {});
    eyes.stdout.on("data", (d) => (out += d));
    let code: number | null = null;
    ff.on("close", (c) => (code = c));
    eyes.on("close", () => {
      if (code) return reject(new Error(`The footage can't be read: ${err.trim().split("\n").at(-1)}`));
      resolve(out.split("\n").filter(Boolean).map((l, k) => ({ t: from + k / LOOKS, faces: (JSON.parse(l) as { faces: Face[] }).faces })));
    });
  });
}

// Where the footage itself cuts from one shot to another (an interview already edited from
// several cameras), to the frame. Measured on small grey pictures, against how much the footage
// moves around that moment and how contrasted it is: two dark shots of the same room are a cut
// like any other, and a hand waving close to the camera isn't one.
const [SW, SH] = [64, 36];
export async function shotsIn(src: Source, from: number, to: number, fps = 30): Promise<number[]> {
  const grey = await new Promise<Buffer>((resolve) => {
    const parts: Buffer[] = [];
    const ff = spawn(config.ffmpeg, [
      "-v", "error", ...(process.platform === "darwin" ? ["-hwaccel", "videotoolbox"] : []), "-ss", from.toFixed(3), "-t", (to - from).toFixed(3), "-i", src.file, "-an",
      "-vf", `fps=${fps},scale=${SW}:${SH}:flags=area,format=gray`, "-f", "rawvideo", "-",
    ], { stdio: ["ignore", "pipe", "ignore"] });
    ff.stdout.on("data", (d) => parts.push(d));
    ff.on("error", () => resolve(Buffer.alloc(0)));
    ff.on("close", () => resolve(Buffer.concat(parts)));
  });
  return cutsIn(grey, SW * SH).map((k) => from + k / fps);
}

// The frames that start a new shot, in a run of small grey pictures.
export function cutsIn(grey: Buffer, size: number): number[] {
  const n = Math.floor(grey.length / size);
  const moves = new Float64Array(n);
  const contrast = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    let [sum, sq, diff] = [0, 0, 0];
    for (let i = 0; i < size; i++) {
      const v = grey[k * size + i];
      sum += v;
      sq += v * v;
      if (k) diff += Math.abs(v - grey[(k - 1) * size + i]);
    }
    contrast[k] = Math.sqrt(Math.max(0, sq / size - (sum / size) ** 2));
    moves[k] = diff / size;
  }
  const out: number[] = [];
  for (let k = 1; k < n; k++) {
    const near = [];
    for (let j = Math.max(1, k - 9); j < Math.min(n, k + 10); j++) if (Math.abs(j - k) > 1) near.push(moves[j]);
    const usual = middle(near);
    const how = moves[k] / Math.max(6, (contrast[k] + contrast[k - 1]) / 2);
    if (how > 0.3 && moves[k] > 4 * usual + 1.5 && (!out.length || k - out.at(-1)! > 4)) out.push(k);
  }
  return out;
}

// ---------------------------------------------------------------- who is who

export type Person = { id: number; at: (Face | null)[]; x: number; y: number; w: number; h: number; seen: number };

const middle = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

const high = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.8)] ?? 0;

// The faces of one shot linked from look to look into people. Faces seen for less than a fifth
// of the shot (a passer-by, a poster read as a face) are nobody.
export function peopleOf(looks: Look[]): Person[] {
  const found: { at: (Face | null)[]; last: Face; seen: number; k: number }[] = [];
  looks.forEach((look, k) => {
    const free = new Set(look.faces);
    // The closest pairs first, so two people side by side don't swap.
    const pairs = found
      .flatMap((p) => look.faces.map((f) => ({ p, f, d: Math.hypot(f.x + f.w / 2 - p.last.x - p.last.w / 2, f.y + f.h / 2 - p.last.y - p.last.h / 2) / Math.max(f.w, p.last.w) })))
      .sort((a, b) => a.d - b.d);
    const taken = new Set<(typeof found)[number]>();
    for (const { p, f, d } of pairs) {
      const gone = k - p.k;
      if (taken.has(p) || !free.has(f) || d > 1.1 + Math.min(1.5, gone * 0.15)) continue;
      while (p.at.length < k) p.at.push(null);
      p.at.push(f);
      p.last = f;
      p.k = k;
      p.seen++;
      taken.add(p);
      free.delete(f);
    }
    for (const f of free) found.push({ at: [...new Array(k).fill(null), f], last: f, seen: 1, k });
  });
  return found
    .filter((p) => p.seen >= Math.max(2, looks.length * 0.2))
    .map((p, id) => {
      while (p.at.length < looks.length) p.at.push(null);
      const faces = p.at.filter((f): f is Face => !!f);
      return { id, at: p.at, seen: p.seen / looks.length, x: middle(faces.map((f) => f.x + f.w / 2)), y: middle(faces.map((f) => f.y + f.h / 2)), w: middle(faces.map((f) => f.w)), h: middle(faces.map((f) => f.h)) };
    })
    // Someone filmed from behind, or cut by the edge of the picture, is only caught now and
    // then: next to a person seen all along, never the one to show.
    .filter((p, _, all) => {
      const best = Math.max(...all.map((x) => x.seen));
      const edge = Math.min(p.x, 1 - p.x) < p.w * 0.6;
      return p.seen >= best * (edge ? 0.85 : 0.45);
    })
    .sort((a, b) => a.x - b.x)
    .map((p, id) => ({ ...p, id }));
}

// How much each person's mouth moves around each look (the spread of its opening over about
// 0.9 s). A still mouth, open or closed, moves 0.004 of the face; a speaking one 0.012 and more.
export function mouths(p: Person): number[] {
  const reach = Math.round(LOOKS * 0.45);
  return p.at.map((_, k) => {
    const near = p.at.slice(Math.max(0, k - reach), k + reach + 1).flatMap((f) => (f?.m === undefined ? [] : [f.m]));
    if (near.length < 3) return 0;
    const mean = near.reduce((a, b) => a + b, 0) / near.length;
    return Math.sqrt(near.reduce((a, b) => a + (b - mean) ** 2, 0) / near.length);
  });
}

export const SPEAKS = 0.009;

// Who speaks at each look: the person whose mouth moves most while there is a voice, changing
// only when it is worth it (a nod or a laugh from the listener isn't a change of speaker).
// `known`: who it is when the words say so (cast.ts), which a mouth only corrects over a long time.
export function speakers(people: Person[], voiced: boolean[], known: (number | null)[] = [], change = 3.2): (number | null)[] {
  if (!people.length) return voiced.map(() => null);
  if (people.length === 1) return voiced.map(() => 0);
  // Each mouth against its own range: raw movement always favours the livelier face. One that
  // never moves like speech keeps its small numbers.
  const moves = people.map((p) => {
    const raw = mouths(p);
    const top = Math.max(high(raw.filter((_, k) => p.at[k])), SPEAKS * 1.35);
    return raw.map((v) => Math.min(1.2, v / top));
  });
  let cost = people.map(() => 0);
  const from: number[][] = [];
  for (let k = 0; k < voiced.length; k++) {
    const total = moves.reduce((s, m) => s + m[k], 0) + 0.25;
    // The costs so far stay as they are while the next ones are worked out: read and written in
    // the same list, the best one was lost, and everything before the last change of speaker went
    // to the first person on the left.
    const before = cost;
    const best = Math.min(...before);
    const first = before.indexOf(best);
    const back: number[] = [];
    cost = before.map((stay) => Math.min(stay, best + change));
    people.forEach((p, i) => {
      back[i] = before[i] <= best + change ? i : first;
      // Only while someone speaks does a mouth count; a face out of the picture can't hold it.
      if (voiced[k]) cost[i] += 1 - moves[i][k] / total;
      if (!p.at[k]) cost[i] += 0.35;
      if (known[k] !== undefined && known[k] !== null && known[k] !== i) cost[i] += 3;
    });
    from.push(back);
  }
  const out: number[] = new Array(voiced.length);
  let at = cost.indexOf(Math.min(...cost));
  for (let k = voiced.length - 1; k >= 0; k--) {
    out[k] = at;
    at = from[k][at];
  }
  return out;
}

// How much of what is said in a stretch comes from the mouths in the picture, 0 to 1: near 0,
// the voice is someone else's (the interviewer behind the camera).
export function lipShare(people: Person[], looks: Look[], voiced: boolean[], from: number, to: number): number | null {
  const own = looks.flatMap((l, k) => (l.t >= from && l.t <= to && voiced[k] ? [k] : []));
  const seen = own.filter((k) => people.some((p) => p.at[k]?.m !== undefined));
  if (own.length < 4 || seen.length < own.length * 0.5) return null;
  const moves = people.map(mouths);
  return seen.filter((k) => moves.some((m) => m[k] >= SPEAKS)).length / seen.length;
}

// ---------------------------------------------------------------- framing

const [W, H] = [1080, 1920];
// Where the eyes go, and how big a face is, as shares of the frame's height: the middle of the
// interviews that worked (eyes 0.28 to 0.33, face 0.20 to 0.29).
export const EYES = 0.3;
const FACE = 0.25;
// How far the footage is enlarged at most before it looks soft, and for a closer shot, which
// doesn't last.
const SOFT = 1.9;
const SOFT_CLOSE = 2.5;
const CLOSER = 1.34;
// The share of the frame's width kept free on each side of a head.
const AIR = 0.06;
const widthOf = (src: Source, zoom: number) => W / (src.width * Math.max(W / src.width, H / src.height) * zoom);
// How much closer a frame can go: a third, less when the footage has no more detail to give or
// when the head moves so much that it would touch the edge.
export const closerBy = (src: Source, f: Frame) => {
  if (f.kind !== "fill") return 1;
  const sharp = SOFT_CLOSE / (Math.max(W / src.width, H / src.height) * f.zoom);
  const roomy = f.head ? (widthOf(src, f.zoom) * (1 - 2 * AIR)) / Math.max(0.001, f.head[1] - f.head[0]) : Infinity;
  return clamp(Math.min(sharp, roomy), 1, CLOSER);
};
// The middle of a frame `zoom` close that keeps the whole head inside, as near `x` as it can.
export function aside(src: Source, x: number, zoom: number, head?: [number, number]): number {
  if (!head) return x;
  const cw = widthOf(src, zoom);
  const [low, high] = [head[1] + AIR * cw - cw / 2, head[0] - AIR * cw + cw / 2];
  return low <= high ? clamp(x, low, high) : (head[0] + head[1]) / 2;
}
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

// The frame around one person. `w`, `h`: the box to fill, in pixels of the clip.
function around(src: Source, face: { x: number; y: number; w: number; h: number }, yaw: number, w = W, h = H, eyes = EYES, size = FACE): Point & { zoom: number; eyes: Point } {
  const fill = Math.max(w / src.width, h / src.height);
  const most = clamp(SOFT / fill, 1, 2.4);
  const zoom = clamp((size * h) / (face.h * src.height * fill), 1, most);
  const [cw, ch] = [w / (src.width * fill * zoom), h / (src.height * fill * zoom)];
  // A little room on the side they look to (Vision's yaw is positive when they turn to the
  // left of the picture).
  const room = clamp(-yaw * 0.07, -0.05, 0.05) * cw;
  const eyeY = face.y - face.h * 0.1;
  return { x: clamp(face.x + room, cw / 2, 1 - cw / 2), y: clamp(eyeY + (0.5 - eyes) * ch, ch / 2, 1 - ch / 2), zoom, eyes: { x: face.x + room, y: eyeY } };
}

const yawOf = (p: Person, a: number, b: number) => middle(p.at.slice(a, b).flatMap((f) => (f?.yaw === undefined ? [] : [f.yaw])));

// The frame on one person for the looks [a, b): still when they stay put, sliding with them
// when they walk.
function onPerson(src: Source, p: Person, looks: Look[], a: number, b: number, start: number): Frame {
  const own = p.at.slice(a, b).filter((f): f is Face => !!f);
  const faces = own.length ? own : [{ x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h }];
  const face = { x: middle(faces.map((f) => f.x + f.w / 2)), y: middle(faces.map((f) => f.y + f.h / 2)), w: middle(faces.map((f) => f.w)), h: middle(faces.map((f) => f.h)) };
  const frame = around(src, face, yawOf(p, a, b));
  const fill = Math.max(W / src.width, H / src.height) * frame.zoom;
  const cw = W / (src.width * fill);
  const xs = faces.map((f) => f.x + f.w / 2).sort((x, y) => x - y);
  const spread = xs[Math.floor(xs.length * 0.95)] - xs[Math.floor(xs.length * 0.05)];
  if (spread < cw * 0.34 || cw >= 0.99) {
    // A face is found from temple to temple: the ears, and the back of a head that turns, go further.
    const back = faces.map((f) => clamp((f.yaw ?? 0) * 0.5, -0.3, 0.3) * f.w);
    const edges = (of: (f: { x: number; w: number }, k: number) => number, at: number) => faces.map(of).sort((x, y) => x - y)[Math.round((faces.length - 1) * at)];
    const head: [number, number] = [edges((f, k) => f.x - f.w * 0.12 + Math.min(0, back[k]), 0.05), edges((f, k) => f.x + f.w * 1.12 + Math.max(0, back[k]), 0.95)];
    const x = clamp(aside(src, frame.x, frame.zoom, head), cw / 2, 1 - cw / 2);
    return { kind: "fill", focus: { x, y: frame.y }, zoom: frame.zoom, eyes: frame.eyes, head };
  }
  // Walking: a point every second, smoothed over two and a half, that never runs faster than
  // half a frame a second.
  const path: [number, number][] = [];
  const reach = Math.round(LOOKS * 1.25);
  for (let k = a; k < b; k += LOOKS) {
    const near = p.at.slice(Math.max(a, k - reach), Math.min(b, k + reach + 1)).flatMap((f) => (f ? [f.x + f.w / 2] : []));
    const x = clamp(near.length ? near.reduce((s, v) => s + v, 0) / near.length : (path.at(-1)?.[1] ?? frame.x), cw / 2, 1 - cw / 2);
    const last = path.at(-1);
    path.push([Math.max(0, looks[k].t - start), last ? clamp(x, last[1] - cw * 0.5, last[1] + cw * 0.5) : x]);
  }
  return { kind: "fill", focus: { x: frame.x, y: frame.y }, zoom: frame.zoom, ...(path.length > 1 ? { path } : {}) };
}

const HALF = H / 2;
const HALF_EYES = 0.38;
function together(src: Source, a: Person, b: Person): Frame {
  const one = (p: Person) => around(src, { x: p.x, y: p.y, w: p.w, h: p.h }, 0, W, HALF, HALF_EYES, 0.36);
  // Side by side in the footage: the left one on top. The halves have the same enlargement, so
  // nobody looks like a giant next to the other.
  const [t, u] = [one(a), one(b)];
  const zoom = Math.min(t.zoom, u.zoom) * 0.5 + Math.max(t.zoom, u.zoom) * 0.5;
  const again = (p: Person, own: number) => {
    const z = Math.min(own, zoom * 1.12);
    const fill = Math.max(W / src.width, HALF / src.height) * z;
    const [cw, ch] = [W / (src.width * fill), HALF / (src.height * fill)];
    return { x: clamp(p.x, cw / 2, 1 - cw / 2), y: clamp(p.y - p.h * 0.1 + (0.5 - HALF_EYES) * ch, ch / 2, 1 - ch / 2), zoom: z };
  };
  return { kind: "split", top: again(a, t.zoom), bottom: again(b, u.zoom) };
}

const SHORTEST = 1.4;
const sides = (people: Person[]) => [Math.min(...people.map((p) => p.x - p.w / 2)), Math.max(...people.map((p) => p.x + p.w / 2))];

// Whoever listens in a turn, when they can be shown: in the picture nearly all along, about as
// big as the one who speaks, not from behind.
function listenerOf(src: Source, people: Person[], who: number, looks: Look[], a: number, b: number, start: number): Frame | undefined {
  const speaker = people[who];
  const other = people
    .filter((p) => p !== speaker && p.at.slice(a, b).filter(Boolean).length >= (b - a) * 0.85 && p.h >= speaker.h * 0.6 && Math.abs(yawOf(p, a, b)) < 0.95)
    .sort((x, y) => y.seen * y.h - x.seen * x.h)[0];
  const frame = other && onPerson(src, other, looks, a, b, start);
  return frame?.kind === "fill" && !frame.path ? frame : undefined;
}

// One piece of the clip (seconds of the footage), as stretches with one framing each.
// `gaps`: the silences between words, where a change of picture looks natural.
export function frameStretches(src: Source, looks: Look[], voiced: boolean[], shots: number[], from: number, to: number, gaps: { start: number; end: number }[], choice: FramingChoice = "auto", seated: (people: Person[], look: number) => number | null = () => null): Stretch[] {
  const tall = src.width / src.height < 0.8;
  const edges = [from, ...shots.filter((t) => t > from + 0.02 && t < to - 0.02), to];
  const out: Stretch[] = [];
  for (let e = 0; e + 1 < edges.length; e++) {
    const [s0, s1] = [edges[e], edges[e + 1]];
    // The whole shot is read, before and after the piece too: more to tell the people by.
    const shotFrom = Math.max(looks[0]?.t ?? s0, ...shots.filter((t) => t <= s0 + 0.03).map((t) => t + 0.06));
    const shotTo = Math.min(looks.at(-1)?.t ?? s1, ...shots.filter((t) => t >= s1 - 0.03).map((t) => t - 0.06));
    const a0 = looks.findIndex((l) => l.t >= shotFrom - 1e-6);
    const b0 = looks.findLastIndex((l) => l.t <= shotTo + 1e-6) + 1;
    const own = a0 < 0 || b0 <= a0 ? [] : looks.slice(a0, b0);
    const said = a0 < 0 ? [] : voiced.slice(a0, b0);
    const people = peopleOf(own);
    const at = (t: number) => clamp(own.findIndex((l) => l.t >= t - 1e-6) < 0 ? own.length : own.findIndex((l) => l.t >= t - 1e-6), 0, own.length);
    const wide = (): Frame => (tall ? { kind: "fill", focus: { x: 0.5, y: 0.5 }, zoom: 1 } : { kind: "window", focus: { x: 0.5, y: 0.5 }, zoom: 1 });
    if (choice === "window" || !people.length) {
      const frame = wide();
      if (frame.kind === "window" && people.length) {
        const [l, r] = sides(people);
        frame.focus.x = (l + r) / 2;
        frame.span = r - l;
      }
      out.push({ start: s0, end: s1, frame, who: null });
      continue;
    }
    // Two people who both fit in the frame are simply in it.
    const cw = (W / H) / (src.width / src.height);
    const [left, right] = sides(people);
    const span = right - left;
    if (people.length > 1 && (tall || span < cw * 0.86) && choice !== "split") {
      const all = { x: (Math.max(...people.map((p) => p.x)) + Math.min(...people.map((p) => p.x))) / 2, y: people.reduce((s, p) => s + p.y, 0) / people.length };
      out.push({ start: s0, end: s1, frame: { kind: "fill", focus: { x: clamp(all.x, Math.min(0.5, cw / 2), Math.max(0.5, 1 - cw / 2)), y: tall ? 0.5 : clamp(all.y + 0.12, 0.5, 0.5) }, zoom: 1 }, who: null });
      continue;
    }
    // The two who matter: the ones seen most, biggest first.
    const main = [...people].sort((x, y) => y.seen * y.h - x.seen * x.h).slice(0, 2).sort((x, y) => x.x - y.x);
    if (choice === "split" && main.length === 2) {
      out.push({ start: s0, end: s1, frame: together(src, main[0], main[1]), who: null });
      continue;
    }
    const who = speakers(people, said, own.map((_, k) => seated(people, a0 + k)));
    // The runs of one speaker inside the piece, moved to the nearest silence.
    let turns: { start: number; end: number; who: number }[] = [];
    for (let k = at(s0); k < Math.max(at(s1), at(s0) + 1); k++) {
      const w = who[Math.min(k, who.length - 1)] ?? 0;
      const last = turns.at(-1);
      if (last && last.who === w) last.end = own[Math.min(k, own.length - 1)].t;
      else turns.push({ start: last ? own[k].t : s0, end: own[Math.min(k, own.length - 1)].t, who: w });
    }
    turns.forEach((t, i) => {
      if (!i) return;
      const near = gaps.filter((g) => Math.abs((g.start + g.end) / 2 - t.start) < 0.8).sort((x, y) => Math.abs((x.start + x.end) / 2 - t.start) - (x.end - x.start) - (Math.abs((y.start + y.end) / 2 - t.start) - (y.end - y.start)))[0];
      // The picture changes just before the new voice starts.
      if (near) t.start = Math.max(near.start, near.end - 0.1);
    });
    turns.forEach((t, i) => (t.end = turns[i + 1]?.start ?? s1));
    turns = turns.filter((t) => t.end - t.start > 0.02);
    // Fast back and forth: they share the screen instead of the picture jumping.
    const quick = turns.length >= 4 && (s1 - s0) / turns.length < 2;
    if (quick && main.length === 2 && choice === "auto") {
      out.push({ start: s0, end: s1, frame: together(src, main[0], main[1]), who: null });
      continue;
    }
    // A turn too short to look at stays on whoever was there.
    for (let i = 0; i < turns.length; ) {
      const t = turns[i];
      if (t.end - t.start >= SHORTEST || turns.length === 1) {
        i++;
        continue;
      }
      if (i > 0) turns[i - 1].end = t.end;
      else turns[1].start = t.start;
      turns.splice(i, 1);
      if (i > 0 && turns[i] && turns[i - 1].who === turns[i].who) {
        turns[i - 1].end = turns[i].end;
        turns.splice(i, 1);
      }
    }
    for (const t of turns) {
      const [a, b] = [at(t.start), Math.max(at(t.end), at(t.start) + 1)];
      out.push({ start: t.start, end: t.end, frame: onPerson(src, people[t.who], own, a, b, t.start), who: t.who, listener: listenerOf(src, people, t.who, own, a, b, t.start) });
    }
  }
  return out;
}
