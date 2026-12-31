// Text and graphics over people's faces. Nobody forgives it ("never place any graphics or text over
// their heads or faces"), and a plan can't tell: it says where a title goes, not where the head is
// at that second. So the finished cut is compared with the same picture before its graphics, and
// what changed is laid over the faces.

import { spawn } from "node:child_process";
import { LOOKS, watchFaces, type Look } from "./clips/framing.ts";
import { config } from "./config.ts";
import { probe } from "./media.ts";
import type { EditPlan } from "./plan.ts";

export type Covered = { start: number; end: number; share: number; face: { top: number; bottom: number } };

const COLS = 180;
const CHANGED = 26;
// From this share of a face, three looks in a row, it is seen.
const TOO_MUCH = 0.08;
const IN_A_ROW = 3;

// What changed between the two files, LOOKS times a second: one byte a pixel.
function changes(clean: string, finished: string, cols: number, rows: number): Promise<Buffer> {
  const same = `fps=${LOOKS},scale=${cols}:${rows},format=gbrp`;
  return new Promise((resolve, reject) => {
    const ff = spawn(config.ffmpeg, ["-v", "error", "-i", clean, "-i", finished, "-filter_complex", `[0:v]${same}[a];[1:v]${same}[b];[a][b]blend=all_mode=difference:shortest=1,format=gray`, "-an", "-f", "rawvideo", "-"], { stdio: ["ignore", "pipe", "pipe"] });
    const parts: Buffer[] = [];
    let said = "";
    ff.stdout.on("data", (d: Buffer) => parts.push(d));
    ff.stderr.on("data", (d) => (said += d));
    ff.on("error", reject);
    ff.on("close", (code) => (code ? reject(new Error(said.slice(-300))) : resolve(Buffer.concat(parts))));
  });
}

// The moments where something sits on a face, from the looks and the changes.
export function coveredIn(looks: Look[], diff: Buffer, cols: number, rows: number): Covered[] {
  const size = cols * rows;
  const out: Covered[] = [];
  let run: Covered[] = [];
  const close = () => {
    if (run.length >= IN_A_ROW) out.push({ start: run[0].start, end: run.at(-1)!.end, share: Math.max(...run.map((r) => r.share)), face: { top: Math.min(...run.map((r) => r.face.top)), bottom: Math.max(...run.map((r) => r.face.bottom)) } });
    run = [];
  };
  for (let k = 0; k < looks.length && (k + 1) * size <= diff.length; k++) {
    const frame = diff.subarray(k * size, (k + 1) * size);
    let all = 0;
    for (const v of frame) if (v > CHANGED) all++;
    // A full-frame scene replaces the picture: there is no face under it.
    let worst: Covered | null = null;
    if (all < size * 0.6)
      for (const f of looks[k].faces) {
        // The features, not the hair or the ears.
        const [x0, x1] = [Math.max(0, Math.round((f.x + f.w * 0.1) * cols)), Math.min(cols, Math.round((f.x + f.w * 0.9) * cols))];
        const [y0, y1] = [Math.max(0, Math.round((f.y + f.h * 0.05) * rows)), Math.min(rows, Math.round((f.y + f.h * 0.95) * rows))];
        if (x1 - x0 < 3 || y1 - y0 < 3) continue;
        let hit = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (frame[y * cols + x] > CHANGED) hit++;
        const share = hit / ((x1 - x0) * (y1 - y0));
        if (share >= TOO_MUCH && (!worst || share > worst.share)) worst = { start: k / LOOKS, end: (k + 1) / LOOKS, share, face: { top: Math.max(0, f.y), bottom: Math.min(1, f.y + f.h) } };
      }
    if (worst) run.push(worst);
    else close();
  }
  close();
  return out;
}

export async function facesCovered(clean: string, finished: string): Promise<Covered[]> {
  const p = await probe(clean);
  const rows = Math.round((COLS * p.height) / p.width / 2) * 2;
  const [looks, diff] = await Promise.all([watchFaces({ file: clean, width: p.width, height: p.height }, 0, p.duration), changes(clean, finished, COLS, rows)]);
  return coveredIn(looks, diff, COLS, rows);
}

const at = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
// Where each position of a text sits, top to bottom, as shares of the frame (graphics.ts, anchorY).
const BANDS = { top: [0.1, 0.27], center: [0.48, 0.64], bottom: [0.65, 0.82] } as const;
type Band = keyof typeof BANDS;
const clear = (c: Covered) => (Object.keys(BANDS) as Band[]).filter((b) => BANDS[b][1] < c.face.top + 0.01 || BANDS[b][0] > c.face.bottom - 0.01);

const during = (x: { start: number; end: number }, c: Covered) => x.start < c.end && x.end > c.start;
const near = (b: Band, c: Covered) => BANDS[b][0] < c.face.bottom + 0.03 && BANDS[b][1] > c.face.top - 0.03;

export const describeCovered = (c: Covered, plan?: EditPlan) => {
  const what = plan
    ? [...plan.on_screen_text.filter((t) => during(t, c)).map((t) => `"${t.text}"`), ...plan.graphics.filter((g) => during(g, c)).map((g) => g.kind), ...plan.motion.filter((m) => during(m, c)).map((m) => `${m.template} "${m.title}"`)]
    : [];
  const free = clear(c);
  return `Something covers ${Math.round(c.share * 100)}% of a face from ${at(c.start)} to ${at(c.end)}${what.length ? ` (on screen then: ${what.join(", ")}, or the captions)` : ""}. The face is between ${Math.round(c.face.top * 100)}% and ${Math.round(c.face.bottom * 100)}% of the height. Nothing may sit on a face: ${free.length ? `${free.join(" and ")} ${free.length > 1 ? "are" : "is"} free` : "there is no free band, so take it out or show it before or after"}.`;
};

// The last word, when a plan still puts something on a face after its reviews: titles move to a
// free band, the captions step aside for that moment, and what can't move goes.
export function clearFaces(plan: EditPlan, covered: Covered[]): { plan: EditPlan; changed: string[] } {
  const changed: string[] = [];
  let { on_screen_text, graphics, motion, captions } = plan;
  for (const c of covered) {
    const free = clear(c);
    const before = changed.length;
    on_screen_text = on_screen_text.flatMap((t) => {
      if (!during(t, c) || t.behind_subject || t.style === "caption" || !near(t.position, c)) return [t];
      changed.push(`"${t.text}" ${free.length ? `moved to the ${free[0]}` : "taken out"}`);
      return free.length ? [{ ...t, position: free[0] }] : [];
    });
    graphics = graphics.filter((g) => {
      if (!during(g, c) || g.kind === "progress_bar" || g.y < c.face.top - 0.08 || g.y > c.face.bottom + 0.08) return true;
      changed.push(`${g.kind} taken out`);
      return false;
    });
    motion = motion.flatMap((m) => {
      if (!during(m, c) || !["title_3d", "stat_card", "lower_third_3d"].includes(m.template) || !near(m.position, c)) return [m];
      changed.push(`${m.template} ${free.length ? `moved to the ${free[0]}` : "taken out"}`);
      return free.length ? [{ ...m, position: free[0] }] : [];
    });
    // Nothing placed was there: it was the captions.
    if (changed.length === before && captions.mode !== "off") {
      const y = c.face.bottom < 0.62 ? Math.min(0.78, Math.max(0.68, c.face.bottom + 0.12)) : Math.max(0.14, c.face.top - 0.12);
      captions = { ...captions, places: [...(captions.places ?? []), { start: c.start - 0.3, end: c.end + 0.3, y }] };
      changed.push(`captions at ${Math.round(y * 100)}% of the height around ${at(c.start)}`);
    }
  }
  return { plan: { ...plan, on_screen_text, graphics, motion, captions }, changed };
}
