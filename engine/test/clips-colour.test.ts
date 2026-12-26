import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { AS_FILMED, camerasOf, graded, gradeFilters, gradeFor, hdrFilter, hueOf, toneMapped, untouched, type RGB, type Shade } from "../src/clips/colour.ts";
import { config } from "../src/config.ts";
import { SWS } from "../src/media.ts";

const shade = (skin: RGB | null, dark: number, light: number): Shade => ({ skin, dark, mid: (dark + light) / 3, light, colour: 0.1 });

test("a picture that is already right isn't touched, whoever is in it", () => {
  // Pale skin in daylight, brown skin, dark skin, all in well exposed pictures.
  for (const skin of [[0.86, 0.66, 0.56], [0.62, 0.43, 0.33], [0.33, 0.215, 0.165]] as RGB[]) assert.ok(untouched(gradeFor(shade(skin, 0.02, 0.86))), String(skin));
  // A dark set, a well lit face.
  assert.ok(untouched(gradeFor(shade([0.62, 0.43, 0.33], 0, 0.6))));
  // Black and white; a blue stage light.
  assert.ok(untouched(gradeFor(shade([0.5, 0.5, 0.5], 0.02, 0.8))));
  assert.deepEqual(gradeFor(shade([0.2, 0.3, 0.7], 0.02, 0.8)), AS_FILMED);
});

test("an under-exposed interview is opened without burning, and its skin comes back", () => {
  const skin: RGB = [0.39, 0.18, 0.13];
  const g = gradeFor(shade(skin, 0.012, 0.576));
  const [was, is] = [hueOf(skin), hueOf(graded(skin, g))];
  assert.ok(g.open > 1.5 && g.open <= 2, `${g.open}`);
  assert.ok(is.y > was.y + 0.08 && is.y <= 0.45, `${is.y}`);
  assert.ok(is.sat < 0.43 && is.sat < was.sat);
  assert.ok(Math.max(...graded([1, 1, 1], g)) <= 1 && Math.max(...graded([0.95, 0.95, 0.95], g)) < 1);
});

test("dark skin in a dim picture is never pushed to look light", () => {
  const skin: RGB = [0.26, 0.16, 0.12];
  assert.ok(hueOf(graded(skin, gradeFor(shade(skin, 0.01, 0.6)))).y < 0.32);
});

test("a green cast goes, a flat profile gets its blacks back", () => {
  const green: RGB = [0.56, 0.464, 0.31];
  assert.ok(hueOf(green).hue > 135);
  const fixed = hueOf(graded(green, gradeFor(shade(green, 0.02, 0.8)))).hue;
  assert.ok(fixed < 133 && fixed < hueOf(green).hue, `${fixed}`);
  const flat = gradeFor(shade([0.5, 0.44, 0.41], 0.18, 0.62));
  const levels = [0.18, 0.62].map((x) => graded([x, x, x], flat)[1]);
  assert.ok(levels[0] < 0.08 && levels[1] > 0.6, levels.join(" "));
  assert.ok(flat.saturation > 1.05);
});

test("two pieces from one camera take one correction, another camera has its own", () => {
  const a = shade([0.39, 0.18, 0.13], 0.012, 0.57);
  const b = shade([0.41, 0.19, 0.14], 0.015, 0.59);
  const c = shade([0.62, 0.43, 0.33], 0.02, 0.86);
  const [ga, gc, gb, none] = camerasOf([[a, a, null], [c], [b], [null]]);
  assert.equal(ga, gb);
  assert.ok(!untouched(ga) && untouched(gc) && untouched(none));
});

test("HDR: grey stays grey, brighter stays brighter, white doesn't clip early", () => {
  for (const kind of ["hlg", "pq"] as const) {
    const greys = Array.from({ length: 21 }, (_, i) => toneMapped([i / 20, i / 20, i / 20], kind));
    for (const [r, g, b] of greys) assert.ok(Math.abs(r - g) < 0.01 && Math.abs(b - g) < 0.01);
    greys.slice(1).forEach(([r], i) => assert.ok(r >= greys[i][0] - 1e-6));
  }
  // An 18% grey card is written at 38% in HLG: it shows as a mid grey.
  const [card] = toneMapped([0.38, 0.38, 0.38], "hlg");
  assert.ok(card > 0.3 && card < 0.45, `${card}`);
  assert.ok(toneMapped([0.75, 0.75, 0.75], "hlg")[0] < 0.95);
});

test("the filters give the colours that were worked out", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "colour test's "));
  const through = async (c: RGB, vf: string, inTags = "colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv") => {
    const hex = c.map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
    const out = path.join(dir, "out.rgb");
    const matrix = inTags.includes("bt2020") ? "bt2020" : "bt709";
    execFileSync(config.ffmpeg, ["-v", "error", "-y", "-f", "lavfi", "-i", `color=0x${hex}:s=1080x64:d=0.1:r=10,format=gbrp`, "-frames:v", "1", "-sws_flags", SWS, "-vf", `scale=out_color_matrix=${matrix}:out_range=tv,format=yuv420p10le,setparams=${inTags},${vf},format=yuv420p,scale=out_color_matrix=bt709,format=rgb24`, "-f", "rawvideo", out]);
    const px = await readFile(out);
    return [0, 1, 2].map((k) => px[(540 + 1080 * 30) * 3 + k] / 255);
  };
  const g = { black: 0.06, gains: [1.05, 0.98, 0.94] as RGB, open: 1.7, saturation: 0.9 };
  for (const c of [[0.4, 0.2, 0.15], [0.7, 0.7, 0.72], [0.1, 0.12, 0.3]] as RGB[]) {
    const [got, want] = [await through(c, gradeFilters(g).join(",")), graded(c, g)];
    got.forEach((x, k) => assert.ok(Math.abs(x - want[k]) < 0.015, `${got} ${want}`));
  }
  const hdr = (await hdrFilter("hlg", dir)).replace(/,$/, "");
  for (const c of [[0.5, 0.42, 0.38], [0.7, 0.7, 0.7], [0.3, 0.35, 0.3]] as RGB[]) {
    const [got, want] = [await through(c, hdr, "colorspace=bt2020nc:color_primaries=bt2020:color_trc=arib-std-b67:range=tv"), toneMapped(c, "hlg")];
    got.forEach((x, k) => assert.ok(Math.abs(x - want[k]) < 0.03, `${got.map((v) => v.toFixed(3))} ${want.map((v) => v.toFixed(3))}`));
  }
});
