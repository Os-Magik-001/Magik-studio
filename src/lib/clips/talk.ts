import type { Range } from "./settings";

// What was said in the footage, as the engine saved it (clip_sources.talk): every word with its
// times, and the sentences. Changing a clip is choosing which of these words it keeps.

export type TalkWord = { text: string; start: number; end: number };
// `first`, `last`: its words' places in the talk.
export type TalkSentence = { first: number; last: number };
export type Talk = { words: TalkWord[]; sentences: TalkSentence[] };

export function readTalk(stored: unknown): Talk | null {
  const t = stored as { v?: number; words?: unknown; sentences?: unknown } | null;
  if (!t || t.v !== 1 || !Array.isArray(t.words) || !Array.isArray(t.sentences)) return null;
  return {
    words: (t.words as [number, number, string][]).map(([start, end, text]) => ({ start, end, text })),
    sentences: (t.sentences as [number, number][]).map(([first, last]) => ({ first, last })),
  };
}

// ---------------------------------------------------------------- what a clip shows

// The sentences around a clip, in stretches: a clip made of two moments far apart shows both.
// Each word keeps its place in the talk.
export type Stretch = { sentences: { first: number; words: string[]; at: number }[] };
const AROUND = 10;

export function stretchesOf(talk: Talk, ranges: Range[], around = AROUND): Stretch[] {
  const wanted = new Set<number>();
  for (const [a, b] of ranges) {
    const from = talk.sentences.findIndex((s) => s.last >= a);
    const to = talk.sentences.findLastIndex((s) => s.first <= b);
    if (from < 0 || to < 0) continue;
    for (let i = Math.max(0, from - around); i <= Math.min(talk.sentences.length - 1, to + around); i++) wanted.add(i);
  }
  const out: Stretch[] = [];
  let before = -2;
  for (const i of [...wanted].sort((a, b) => a - b)) {
    if (i !== before + 1) out.push({ sentences: [] });
    const s = talk.sentences[i];
    out.at(-1)!.sentences.push({ first: s.first, words: talk.words.slice(s.first, s.last + 1).map((w) => w.text), at: talk.words[s.first].start });
    before = i;
  }
  return out;
}

export const sayOf = (talk: Talk, ranges: Range[]) => ranges.map(([a, b]) => talk.words.slice(a, b + 1).map((w) => w.text).join(" ")).join(" ");

// ---------------------------------------------------------------- changing it

export const keeps = (ranges: Range[], word: number) => ranges.some(([a, b]) => word >= a && word <= b);

// Takes words a to b out.
export function without(ranges: Range[], a: number, b: number): Range[] {
  return ranges.flatMap(([x, y]): Range[] => {
    if (b < x || a > y) return [[x, y]];
    return [...(x < a ? [[x, a - 1] as Range] : []), ...(y > b ? [[b + 1, y] as Range] : [])];
  });
}

// Brings words a to b in, next to the run they are closest to: a clip whose parts don't play in
// the order they were said keeps its order.
export function withWords(ranges: Range[], a: number, b: number): Range[] {
  const rest = without(ranges, a, b);
  if (!rest.length) return [[a, b]];
  const far = ([x, y]: Range) => (b < x ? x - b : a - y);
  let near = 0;
  rest.forEach((r, i) => {
    if (far(r) < far(rest[near])) near = i;
  });
  const out = [...rest];
  out.splice(a > rest[near][1] ? near + 1 : near, 0, [a, b]);
  // Runs that touch become one.
  return out.reduce<Range[]>((all, r) => {
    const last = all.at(-1);
    if (last && last[1] + 1 === r[0]) last[1] = r[1];
    else all.push([...r]);
    return all;
  }, []);
}

// The clip starts on this word, or stops after it. What came before (or after) it goes.
export function startAt(ranges: Range[], word: number): Range[] {
  const i = ranges.findIndex(([a, b]) => word >= a && word <= b);
  return i < 0 ? ranges : [[word, ranges[i][1]], ...ranges.slice(i + 1)];
}
export function endAt(ranges: Range[], word: number): Range[] {
  const i = ranges.findLastIndex(([a, b]) => word >= a && word <= b);
  return i < 0 ? ranges : [...ranges.slice(0, i), [ranges[i][0], word]];
}

// The clip starts on (or stops after) a word that isn't in it yet: everything between comes in.
export function reach(ranges: Range[], word: number): Range[] {
  if (!ranges.length) return [[word, word]];
  if (keeps(ranges, word)) return ranges;
  const [first, last] = [ranges[0], ranges.at(-1)!];
  if (word < first[0]) return withWords(ranges, word, first[0] - 1);
  if (word > last[1]) return withWords(ranges, last[1] + 1, word);
  return ranges;
}

// Roughly how long it lasts, silences shortened.
export function secondsOf(times: (word: number) => { start: number; end: number } | undefined, ranges: Range[]): number {
  let total = 0.4;
  for (const [a, b] of ranges) {
    total += 0.25;
    for (let i = a; i <= b; i++) {
      const [w, next] = [times(i), i < b ? times(i + 1) : undefined];
      if (!w) continue;
      total += Math.max(0.04, w.end - w.start);
      if (next) total += Math.min(0.4, Math.max(0, next.start - w.end));
    }
  }
  return total;
}
