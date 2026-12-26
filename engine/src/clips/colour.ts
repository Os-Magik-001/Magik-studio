// Mass clipping: the footage's colour. A clip is cut from raw rushes as often as from a finished
// episode: too dark, a warm or a green cast, a flat camera profile, a phone filming in HDR. What a
// colorist does first is measured here on the picture and corrected with one gentle curve per
// camera; a picture that is already right isn't touched.
//
// Skin never sets the exposure: people are as light or as dark as they are, and only the picture's
// own whites and blacks say how it was exposed. The hue of skin, close to the same for everyone,
// says what the light did to the colours.

import { spawn } from "node:child_process";
import { stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { config } from "../config.ts";
import { SWS } from "../media.ts";
import { run } from "../exec.ts";
import type { Face } from "./framing.ts";

export type RGB = [number, number, number];
// What a frame looks like, 0 to 1: the median colour of the skin, and the picture's levels.
export type Shade = { skin: RGB | null; dark: number; mid: number; light: number; colour: number };

const WIDE = 320;
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export function shadeOf(rgb: Uint8Array, w: number, h: number, faces: Pick<Face, "x" | "y" | "w" | "h">[]): Shade {
  const lights = new Uint32Array(256);
  let colour = 0;
  for (let i = 0; i < w * h * 3; i += 3) {
    lights[Math.round(luma(rgb[i], rgb[i + 1], rgb[i + 2]))]++;
    colour += Math.max(rgb[i], rgb[i + 1], rgb[i + 2]) - Math.min(rgb[i], rgb[i + 1], rgb[i + 2]);
  }
  const at = (share: number) => {
    let n = 0;
    for (let v = 0; v < 256; v++) if ((n += lights[v]) >= share * w * h) return v / 255;
    return 1;
  };
  // Cheeks and nose: no hair, no beard, no background.
  const skins: number[][] = [];
  for (const f of faces) {
    for (let y = Math.floor((f.y + f.h * 0.38) * h); y < (f.y + f.h * 0.72) * h; y++) {
      for (let x = Math.floor((f.x + f.w * 0.25) * w); x < (f.x + f.w * 0.75) * w; x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const i = (y * w + x) * 3;
        skins.push([rgb[i], rgb[i + 1], rgb[i + 2]]);
      }
    }
  }
  const mid = (k: number) => skins.map((s) => s[k]).sort((a, b) => a - b)[skins.length >> 1] / 255;
  return { skin: skins.length > 60 ? [mid(0), mid(1), mid(2)] : null, dark: at(0.02), mid: at(0.5), light: at(0.985), colour: colour / (w * h * 255) };
}

type Size = { width: number; height: number };
// One small frame. `before`: a filter that comes first (the HDR conversion).
async function look(file: string, size: Size, t: number, before: string) {
  const [w, h] = [WIDE, Math.round((WIDE * size.height) / size.width / 2) * 2];
  const parts: Buffer[] = [];
  await new Promise<void>((done) => {
    const ff = spawn(config.ffmpeg, ["-v", "error", "-ss", t.toFixed(3), "-i", file, "-frames:v", "1", "-an", "-sws_flags", SWS, "-vf", `${before}scale=${w}:${h}:flags=area,format=rgb24`, "-f", "rawvideo", "-"], { stdio: ["ignore", "pipe", "ignore"] });
    ff.stdout.on("data", (d) => parts.push(d));
    ff.on("error", () => done());
    ff.on("close", () => done());
  });
  const rgb = Buffer.concat(parts);
  return rgb.length === w * h * 3 ? { rgb, w, h } : null;
}

export async function shadeAt(file: string, size: Size, t: number, faces: Pick<Face, "x" | "y" | "w" | "h">[], before = ""): Promise<Shade | null> {
  const f = await look(file, size, t, before);
  return f && shadeOf(f.rgb, f.w, f.h, faces);
}

// How light a part of the picture is once corrected, 0 to 1: where words will be written.
export async function lightAt(file: string, size: Size, t: number, part: { x0: number; y0: number; x1: number; y1: number }, grade: Grade, before = ""): Promise<number | null> {
  const f = await look(file, size, t, before);
  if (!f) return null;
  const seen: number[] = [];
  for (let y = Math.max(0, Math.floor(part.y0 * f.h)); y < Math.min(f.h, part.y1 * f.h); y++) {
    for (let x = Math.max(0, Math.floor(part.x0 * f.w)); x < Math.min(f.w, part.x1 * f.w); x++) {
      const i = (y * f.w + x) * 3;
      seen.push(luma(...graded([f.rgb[i] / 255, f.rgb[i + 1] / 255, f.rgb[i + 2] / 255], grade)));
    }
  }
  return seen.length ? seen.sort((a, b) => a - b)[Math.floor(seen.length * 0.7)] : null;
}

// ---------------------------------------------------------------- the correction

// One camera's correction: the black it starts from, each colour's gain, how far the picture is
// opened (1 = as filmed; the whites are never clipped), and the saturation.
export type Grade = { black: number; gains: RGB; open: number; saturation: number };
export const AS_FILMED: Grade = { black: 0, gains: [1, 1, 1], open: 1, saturation: 1 };

// Measured on 54 Shorts that did well (eval/learn/mass-clipping.md), the middle eight in ten:
// skin hue 108 to 125 degrees, skin saturation .18 to .34, whites .68 to .95, blacks under .07.
// What falls inside, with some room, is a choice and stays.
const HUE = [105, 127] as const;
const SAT = [0.09, 0.38] as const;
const SAT_FLAT = [0.22, 0.38] as const; // a flat profile washes the colours out too
const WHITES = { low: 0.68, aim: 0.8 };
const BLACKS = { high: 0.09, aim: 0.03 };
const FLAT = 0.58; // whites minus blacks, under this: a log or flat profile
const LIT = 0.4; // a face this bright was exposed on purpose, whatever is around it
const MOST = 2; // the most a picture is opened: past it, noise and plastic skin

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const opened = (x: number, open: number) => (open * x) / (1 + (open - 1) * x);
const openTo = (from: number, to: number) => (to * (1 - from)) / Math.max(1e-3, from * (1 - to));

export function graded(c: RGB, g: Grade): RGB {
  const one = c.map((x, k) => opened(clamp(((x - g.black) / (1 - g.black)) * g.gains[k], 0, 1), g.open)) as RGB;
  const y = luma(...one);
  return one.map((x) => clamp(y + (x - y) * g.saturation, 0, 1)) as RGB;
}

export function hueOf([r, g, b]: RGB) {
  const y = luma(r, g, b);
  const [u, v] = [(b - y) / 1.8556, (r - y) / 1.5748];
  return { y, hue: (Math.atan2(v, u) * 180) / Math.PI, sat: Math.hypot(u, v) / Math.max(0.02, y) };
}

const outside = (x: number, [lo, hi]: readonly [number, number]) => (x < lo ? lo - x : x > hi ? x - hi : 0);

export function gradeFor(s: Shade): Grade {
  const flat = s.dark > BLACKS.high && s.light - s.dark < FLAT;
  const black = flat ? clamp((s.dark - BLACKS.aim) / (1 - BLACKS.aim), 0, 0.3) : 0;
  const after = (x: number) => Math.max(0, (x - black) / (1 - black));
  const whites = after(s.light);
  const skin = s.skin ? hueOf(s.skin) : null;
  let open = 1;
  if (whites < WHITES.low && (flat || (skin && after(skin.y) < LIT))) {
    open = openTo(whites, WHITES.aim);
    // The face stops at the brightness where nobody would have touched it.
    if (skin) open = Math.min(open, Math.max(1, openTo(Math.max(0.02, after(skin.y)), LIT + 0.04)));
    open = clamp(open, 1, flat ? MOST * 1.5 : MOST);
  }
  const base: Grade = { ...AS_FILMED, black, open };
  // Black and white, or a coloured stage light: a look, not a fault.
  if (!s.skin || !skin || skin.sat < 0.05 || outside(skin.hue, [80, 155])) return tidy(base);
  // The smallest change of white balance and saturation that puts the skin back where skin is.
  let best = { cost: Infinity, grade: base };
  for (let warm = -8; warm <= 8; warm++) {
    for (let tint = -8; tint <= 8; tint++) {
      const [w, t] = [warm / 80, tint / 100];
      const gains: RGB = [1 + w + t / 2, 1 - t, 1 - w + t / 2];
      for (let sat = 14; sat <= 30; sat++) {
        const saturation = sat / 20;
        const h = hueOf(graded(s.skin, { ...base, gains, saturation }));
        const cost = outside(h.hue, HUE) ** 2 / 9 + (outside(h.sat, flat ? SAT_FLAT : SAT) * 30) ** 2 + (w * 12) ** 2 + (t * 14) ** 2 + (Math.log(saturation) * 1.6) ** 2;
        if (cost < best.cost) best = { cost, grade: { ...base, gains, saturation } };
      }
    }
  }
  return tidy(best.grade);
}

// A change nobody would see is no change: the footage goes through untouched.
function tidy(g: Grade): Grade {
  const round = (x: number) => Math.round(x * 1000) / 1000;
  const same = g.black < 0.01 && g.open < 1.08 && Math.abs(g.saturation - 1) < 0.06 && g.gains.every((x) => Math.abs(x - 1) < 0.015);
  return same ? AS_FILMED : { black: round(g.black), gains: g.gains.map(round) as RGB, open: round(g.open), saturation: round(g.saturation) };
}

export const untouched = (g: Grade | undefined) => !g || (g.black === 0 && g.open === 1 && g.saturation === 1 && g.gains.every((x) => x === 1));

// The same thing as filters.
export function gradeFilters(g: Grade | undefined): string[] {
  if (!g || untouched(g)) return [];
  const channel = (gain: number) => {
    const x = `clip((val/maxval-${g.black})*${(gain / (1 - g.black)).toFixed(5)},0,1)`;
    return `'maxval*${g.open}*${x}/(1+${(g.open - 1).toFixed(4)}*${x})'`;
  };
  const steps = ["format=gbrp|gbrp10le|gbrp12le", `lutrgb=r=${channel(g.gains[0])}:g=${channel(g.gains[1])}:b=${channel(g.gains[2])}`];
  if (g.saturation !== 1) {
    const [k, s] = [[0.2126, 0.7152, 0.0722], g.saturation];
    const row = (own: number) => k.map((x, i) => (x * (1 - s) + (i === own ? s : 0)).toFixed(5));
    const [r, gr, b] = [row(0), row(1), row(2)];
    steps.push(`colorchannelmixer=rr=${r[0]}:rg=${r[1]}:rb=${r[2]}:gr=${gr[0]}:gg=${gr[1]}:gb=${gr[2]}:br=${b[0]}:bg=${b[1]}:bb=${b[2]}`);
  }
  return steps;
}

// Shots that look alike come from the same camera and take one correction, so nothing shifts
// between two pieces of the same person.
export function camerasOf(shades: (Shade | null)[][]): Grade[] {
  const middle = (list: Shade[]): Shade => {
    const mid = (pick: (s: Shade) => number) => { const xs = list.map(pick).sort((a, b) => a - b); return xs[xs.length >> 1]; };
    const faces = list.filter((s) => s.skin);
    const skin = faces.length ? ([0, 1, 2].map((k) => { const xs = faces.map((s) => s.skin![k]).sort((a, b) => a - b); return xs[xs.length >> 1]; }) as RGB) : null;
    return { skin, dark: mid((s) => s.dark), mid: mid((s) => s.mid), light: mid((s) => s.light), colour: mid((s) => s.colour) };
  };
  const shots = shades.map((list) => { const seen = list.filter((s): s is Shade => !!s); return seen.length ? middle(seen) : null; });
  const near = (a: Shade, b: Shade) =>
    Math.abs(a.light - b.light) < 0.1 && Math.abs(a.dark - b.dark) < 0.05 && Math.abs(a.mid - b.mid) < 0.09 && (!a.skin || !b.skin || a.skin.every((x, k) => Math.abs(x - b.skin![k]) < 0.09));
  const cameras: { first: Shade; all: Shade[] }[] = [];
  const which = shots.map((s) => {
    if (!s) return -1;
    let k = cameras.findIndex((c) => near(c.first, s));
    if (k < 0) k = cameras.push({ first: s, all: [] }) - 1;
    cameras[k].all.push(s);
    return k;
  });
  const grades = cameras.map((c) => gradeFor(middle(c.all)));
  return which.map((k) => (k < 0 ? AS_FILMED : grades[k]));
}

// ---------------------------------------------------------------- phones filming in HDR

export type Hdr = "hlg" | "pq";
export async function hdrOf(file: string): Promise<Hdr | null> {
  const { stdout } = await run(config.ffprobe, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=color_transfer", "-of", "csv=p=0", file]);
  return /arib-std-b67/.test(stdout) ? "hlg" : /smpte2084/.test(stdout) ? "pq" : null;
}

const WHITE = 300; // nits
const [HA, HB, HC] = [0.17883277, 0.28466892, 0.55991073];
const HLG = (x: number) => (x <= 0.5 ? (x * x) / 3 : (Math.exp((x - HC) / HA) + HB) / 12);
const PQ = (x: number) => {
  const p = x ** (1 / 78.84375);
  return 10000 * (Math.max(0, p - 0.8359375) / (18.8515625 - 18.6875 * p)) ** (1 / 0.1593017578125);
};

// One HDR colour (BT.2020, 0 to 1 as coded) as an ordinary screen shows it (BT.709), close to
// how the phone's own conversion shows it: what shines above white rolls off instead of clipping.
export function toneMapped(c: RGB, kind: Hdr): RGB {
  let nits: RGB;
  if (kind === "pq") nits = c.map(PQ) as RGB;
  else {
    const scene = c.map(HLG) as RGB;
    const y = 0.2627 * scene[0] + 0.678 * scene[1] + 0.0593 * scene[2];
    nits = scene.map((x) => 1000 * x * Math.max(1e-6, y) ** 0.2) as RGB;
  }
  const top = Math.max(...nits) / WHITE;
  const KNEE = 0.5;
  const PEAK = 1000 / WHITE;
  // Straight up to the knee, then a curve that reaches 1 at the brightest an HDR phone writes.
  const a = (PEAK - KNEE) / (1 - KNEE);
  const over = (top - KNEE) / (1 - KNEE);
  const mapped = top <= KNEE ? top : KNEE + (1 - KNEE) * Math.min(1, (over * (1 + over / a ** 2)) / (1 + over));
  const k = top > 0 ? mapped / top / WHITE : 0;
  const [r, g, b] = nits.map((x) => x * k);
  const wide: RGB = [1.6605 * r - 0.5876 * g - 0.0728 * b, -0.1246 * r + 1.1329 * g - 0.0083 * b, -0.0182 * r - 0.1006 * g + 1.1187 * b];
  // Colours an ordinary screen can't show come in towards grey, keeping their hue.
  const y = Math.max(0, luma(...wide));
  const low = Math.min(...wide);
  const high = Math.max(...wide);
  const pull = Math.min(low < 0 ? y / (y - low) : 1, high > 1 && high > y ? (1 - Math.min(1, y)) / (high - y) : 1);
  return wide.map((x) => clamp(y + (x - y) * pull, 0, 1) ** (1 / 2.4)) as RGB;
}

// The conversion as a table of colours, written once, and the filters that use it.
const SIZE = 33;
export async function hdrFilter(kind: Hdr, dir: string): Promise<string> {
  const file = path.join(dir, `hdr-${kind}.cube`);
  if (!(await stat(file).catch(() => null))) {
    const rows: string[] = [`LUT_3D_SIZE ${SIZE}`];
    const at = (i: number) => i / (SIZE - 1);
    for (let b = 0; b < SIZE; b++) for (let g = 0; g < SIZE; g++) for (let r = 0; r < SIZE; r++) rows.push(toneMapped([at(r), at(g), at(b)], kind).map((x) => x.toFixed(6)).join(" "));
    await writeFile(file, `${rows.join("\n")}\n`);
  }
  // Read twice by ffmpeg, once as an option and once as a chain of filters: escaped for both.
  const name = file.replace(/([\\':])/g, "\\$1").replace(/([\\'[\],;])/g, "\\$1");
  return `scale=in_color_matrix=bt2020:out_color_matrix=bt709,format=gbrp10le,lut3d=file=${name}:interp=tetrahedral,setparams=color_primaries=bt709:color_trc=bt709,`;
}
