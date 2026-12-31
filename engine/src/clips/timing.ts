// Mass clipping: from "these words" to exact cuts. A clip is a list of word ranges of the talk,
// in the order they play. Here each range's words are placed on the sound itself (words.ts), the
// ranges are cut where the room is quiet, never inside a word, and the dead air and hesitations
// inside them go, leaving a natural breath. What comes out is the clip's sound, piece by piece.

import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { config } from "../config.ts";
import { run } from "../exec.ts";
import { islands, levelAt, pcmOf, QUIET, quietest, SPEECH, speechMapOf, type SpeechMap } from "../speech.ts";
import { placeLines, type Word } from "../transcribe.ts";
import type { Talk } from "./listen.ts";

// [first, last] places in talk.words, both included.
export type Range = [number, number];
// A stretch of the footage that plays without a cut in its sound. `joined`: the voice ran on
// through this edge (no silence to cut in), worth listening to.
// Each word keeps its place in talk.words.
export type Said = Word & { index: number };
export type Piece = { start: number; end: number; words: Said[]; range: number; joinedIn?: boolean; joinedOut?: boolean };

// Air left around the words (edits.ts has the same for ordinary edits).
const HEAD = 0.1;
const TAIL = 0.22;
// The very end holds a little longer: the last word lands before the clip loops.
const LAST_TAIL = 0.42;

export type Pace = {
  // A silence between two words longer than this is shortened…
  pause: number;
  // …to about this.
  breath: number;
  fillers: boolean;
  // A sound no word was written for, in a silence, stays when it lasts this long (a laugh, a
  // gasp); shorter, it's an "euh" the transcript left out, and goes with the silence.
  reaction: number;
};
export const PACES = {
  natural: { pause: 0.7, breath: 0.38, fillers: true, reaction: 1 },
  tight: { pause: 0.42, breath: 0.24, fillers: true, reaction: 1.4 },
  // A joke's timing is in its silences and its laughs.
  comic: { pause: 1.1, breath: 0.55, fillers: false, reaction: 0.4 },
} satisfies Record<string, Pace>;

// ---------------------------------------------------------------- the sound around a range

export type Window = { from: number; to: number; map: SpeechMap; words: Said[] };

const AROUND = 1.6;

// The stretches of footage the ranges need, with their words placed on the sound. Ranges close
// to each other share a window.
export async function listenClosely(talk: Talk, ranges: Range[], file: string, dir: string): Promise<Window[]> {
  await mkdir(dir, { recursive: true });
  const spans = ranges.map(([a, b]) => [Math.max(0, talk.words[a].start - AROUND), Math.min(talk.duration, talk.words[b].end + AROUND)] as [number, number]).sort((x, y) => x[0] - y[0]);
  const wide: [number, number][] = [];
  for (const s of spans) {
    const last = wide.at(-1);
    if (last && s[0] <= last[1] + 4) last[1] = Math.max(last[1], s[1]);
    else wide.push([...s]);
  }
  const out: Window[] = [];
  for (const [k, [from, to]] of wide.entries()) {
    const wav = path.join(dir, `window-${k}.wav`);
    await run(config.ffmpeg, ["-v", "error", "-y", "-ss", from.toFixed(3), "-t", (to - from).toFixed(3), "-i", file, "-map", "0:a:0", "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", wav]);
    const map = speechMapOf(await pcmOf(wav));
    // Every word of the talk that falls in it, the neighbours of the range too: a word is only
    // placed well when the ones around it are there.
    // A range's own words always are, even one timed on the very edge of the footage (its first
    // word is often written from 0 to 0): without it the whole range would be lost.
    const kept = (index: number) => ranges.some(([a, b]) => index >= a && index <= b);
    const own = talk.words.map((w, index) => ({ ...w, index })).filter((w) => (w.end > from + 0.05 && w.start < to - 0.05) || (w.end >= from && w.start <= to && kept(w.index)));
    const line = { start: 0, end: to - from, text: own.map((w) => w.text).join(" "), words: own.map((w) => ({ start: Math.max(0, w.start - from), end: Math.max(0.02, w.end - from), text: w.text })) };
    const placed = own.length ? (await placeLines([line], wav, map, { language: talk.language, stripped: !!config.whisperVadModel }))[0].words : [];
    out.push({ from, to, map, words: placed.map((w, i) => ({ text: w.text, start: w.start + from, end: w.end + from, index: own[i].index })) });
    await rm(wav, { force: true });
  }
  return out;
}

// ---------------------------------------------------------------- cutting

const FILLERS = new Set("um umm uh uhm er erm hmm mm euh heu hum euhm".split(" "));
const bare = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");
export const isFiller = (w: string) => FILLERS.has(bare(w));

// A small word said twice while looking for the next one ("et, et moi"): heard, but written once.
// Only words nobody repeats on purpose: "non, non" and "très, très" are meant.
const SMALL = new Set("et mais donc car ou que qui de du des le la les un une je tu il elle on ce ça se me te en au à and but so or that the a an i we you he she it they to of in is my".split(" "));
export function writtenOnce<T extends { start: number; end: number; text: string }>(words: T[]): T[] {
  const out: T[] = [];
  for (const w of words) {
    const last = out.at(-1);
    if (last && w.start - last.end < 1.5 && SMALL.has(bare(w.text)) && bare(last.text) === bare(w.text)) out[out.length - 1] = { ...last, end: w.end, text: last.text.replace(/[^\p{L}]+$/u, "") };
    else out.push(w);
  }
  return out;
}

// The ranges as pieces, in playing order.
export function cutPieces(ranges: Range[], windows: Window[], pace: Pace = PACES.natural): Piece[] {
  const out: Piece[] = [];
  ranges.forEach(([first, last], r) => {
    const win = windows.find((w) => w.words.some((x) => x.index === first) && w.words.some((x) => x.index === last));
    // Never a clip without one of its sentences: it would say something else.
    if (!win) throw new Error("The words of this clip can't be found in the sound.");
    const t = (x: number) => x - win.from;
    const level = (x: number) => levelAt(win.map, t(x));
    const quiet = (from: number, to: number, target: number) => win.from + quietest(win.map, t(from), t(to), t(target));
    const a = win.words.findIndex((x) => x.index === first);
    const b = win.words.findIndex((x) => x.index === last);
    const own = win.words.slice(a, b + 1);

    // In: just before the first word, after whatever was said before it.
    const before = win.words[a - 1]?.end ?? win.from;
    const lead = own[0].start - before;
    const start = lead < 0.05 ? own[0].start : quiet(Math.max(before + 0.01, own[0].start - 0.3), own[0].start - 0.015, own[0].start - Math.min(HEAD, lead / 2));
    // Out: once the last word has died away, before the next one.
    const after = win.words[b + 1]?.start ?? win.to;
    const room = after - own.at(-1)!.end;
    const tail = r === ranges.length - 1 ? LAST_TAIL : TAIL;
    const end = room < 0.05 ? own.at(-1)!.end : quiet(own.at(-1)!.end + Math.min(0.04, room / 2), Math.min(after - 0.02, own.at(-1)!.end + tail + 0.12), own.at(-1)!.end + Math.min(tail, room * 0.7));

    // Inside: long silences and hesitations go, laughs and gasps stay.
    const sounds = islands(win.map).map((i) => ({ start: i.start + win.from, end: i.end + win.from }));
    const reaction = (from: number, to: number) => sounds.some((s) => Math.min(s.end, to) - Math.max(s.start, from) > pace.reaction);
    const pieces: Piece[] = [];
    let open = start;
    let words: Said[] = [];
    const close = (at: number, next: number) => {
      if (words.length) pieces.push({ start: open, end: at, words, range: r });
      open = next;
      words = [];
    };
    own.forEach((w, i) => {
      const prev = own[i - 1];
      const next = own[i + 1];
      if (pace.fillers && isFiller(w.text) && prev && next && own.length > 3) {
        // Only when it stands on its own: a filler run into a word can't be lifted cleanly.
        const [l, rr] = [w.start - prev.end, next.start - w.end];
        if (l >= 0.05 && rr >= 0.05 && words.length) {
          const out1 = quiet(prev.end + 0.02, w.start - 0.01, prev.end + Math.min(pace.breath * 0.6, l * 0.6));
          const in1 = quiet(w.end + 0.01, next.start - 0.015, next.start - Math.min(HEAD, rr / 2));
          if (level(out1) < QUIET + 4 && level(in1) < QUIET + 4) return close(out1, in1);
        }
      }
      const gap = prev ? w.start - prev.end : 0;
      if (words.length && gap > pace.pause && !reaction(prev.end + 0.08, w.start - 0.05)) {
        const share = pace.breath / 2;
        const out1 = quiet(prev.end + 0.03, prev.end + gap / 2, prev.end + share + 0.04);
        const in1 = quiet(w.start - Math.min(gap / 2, 0.35), w.start - 0.02, w.start - share + 0.04);
        if (in1 - out1 > 0.1) close(out1, in1);
      }
      words.push({ start: w.start, end: w.end, text: w.text, index: w.index });
    });
    if (words.length) pieces.push({ start: open, end, words, range: r });
    if (!pieces.length) throw new Error("The words of this clip can't be found in the sound.");
    // Clear speech on an edge means the voice ran on through it.
    if (level(pieces[0].start) > SPEECH) pieces[0].joinedIn = true;
    if (level(pieces.at(-1)!.end) > SPEECH) pieces.at(-1)!.joinedOut = true;
    out.push(...pieces);
  });
  return out.map((p) => ({ ...p, start: ms(p.start), end: ms(p.end), words: p.words.map((w) => ({ ...w, start: ms(w.start), end: ms(w.end) })) }));
}

const ms = (n: number) => Math.round(n * 1000) / 1000;

export const lengthOf = (pieces: Pick<Piece, "start" | "end">[]) => pieces.reduce((n, p) => n + p.end - p.start, 0);
