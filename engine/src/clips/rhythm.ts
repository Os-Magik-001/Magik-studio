// Mass clipping: when the picture changes. Measured on 54 clips that worked (see
// engine/eval/learn): a first change before 3.5 s, then two or three every ten seconds; frank
// changes of size, never a timid 5 %; at the start of a sentence, a tenth of a second before its
// first word; the person who listens seen now and then. A camera never creeps in on its own.

import type { Frame, Stretch } from "./framing.ts";

export type Timed = { text: string; start: number; end: number };
// A stretch on the clip: `closer`, the same frame seen from nearer; `listening`, whoever isn't speaking.
export type Beat = Stretch & { words: Timed[]; piece: unknown; since?: number; until?: number; closer: boolean; listening?: boolean };

export const near = (a: Frame, b: Frame) => a.kind === "fill" && b.kind === "fill" && !a.path && !b.path && Math.abs(a.focus.x - b.focus.x) < 0.06 && Math.abs(a.focus.y - b.focus.y) < 0.08;

// The picture arrives this long before the first word of the sentence.
export const LEAD = 0.1;
// A change is worth making from this much closer.
const FRANK = 1.15;

const stops = (w: Timed) => /[.!?…]["»”)]*$/.test(w.text);
const breathes = (a: Timed, b: Timed) => /[,;:]["»”)]*$/.test(a.text) || b.start - a.end > 0.22;

export function rhythmOf(stretches: Omit<Beat, "closer">[], o: { tone: string; pace: "natural" | "tight"; fps: number; closerBy: (f: Frame) => number }): Beat[] {
  const every = o.tone === "serious" ? 9 : o.pace === "tight" || o.tone === "energetic" ? 5 : 6.5;
  const out: Beat[] = [];
  let clock = 0;
  let changed = 0;
  let any = false;
  let closer = false;
  let listened = -Infinity;
  stretches.forEach((s, i) => {
    const before = stretches[i - 1];
    if (before) {
      if (!near(before.frame, s.frame)) [closer, changed, any] = [false, clock, true];
      // Two pieces joined inside one shot: the size changes, so it reads as another shot. Not right
      // after another change: two sizes in a second would flash.
      else if (before.piece !== s.piece && clock - changed >= 1) [closer, changed, any] = [!closer, clock, true];
    }
    const from = clock - s.start;
    const can = s.frame.kind === "fill" && !s.frame.path && o.closerBy(s.frame) >= FRANK;
    const words = s.words.filter((w) => w.end > s.start && w.start < s.end);
    let open: Beat = { ...s, closer };
    const cutAt = (at: number, next: Partial<Beat>) => {
      const t = s.start + Math.round((at - s.start) * o.fps) / o.fps;
      out.push({ ...open, end: t, until: undefined });
      open = { ...s, start: t, since: undefined, ...next } as Beat;
      [changed, any] = [from + t, true];
    };
    for (let k = 1; k < words.length; k++) {
      const [prev, w] = [words[k - 1], words[k]];
      const at = Math.max(prev.end, w.start - LEAD);
      if (at < open.start + 1.2 || s.end - at < 1.5) continue;
      const lasted = from + at - changed;
      const due = any ? every : 1.9;
      if (!((stops(prev) && lasted >= due) || (breathes(prev, w) && lasted >= due + (any ? 2 : 1.4)))) continue;
      // The listener, for a second or two, then back to the one who speaks, seen from nearer.
      const back = words.findIndex((x, j) => j > k && x.start - at >= 1.15);
      const until = back > 0 ? Math.max(words[back - 1].end, words[back].start - 0.04) : 0;
      if (s.listener && o.tone !== "serious" && from + at - listened > 11 && from + at > 2.2 && until && until - at <= 2.3 && s.end - until >= 1.3) {
        listened = from + at;
        cutAt(at, { frame: s.listener, closer: false, listening: true });
        closer = can && !closer;
        cutAt(until, { closer });
        k = back;
      } else if (can) {
        closer = !closer;
        cutAt(at, { closer });
      }
    }
    out.push(open);
    clock = from + s.end;
  });
  return out;
}
