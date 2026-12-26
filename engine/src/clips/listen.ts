// Mass clipping, step 1: the whole footage written down, however long it is. An hour is
// transcribed in parts of about ten minutes, each ending where the sound is quietest, so a
// stopped engine carries on from the part it was at, and people see how far it is. The words'
// exact places on the sound are only set later, for the passages that become clips (timing.ts):
// that takes a second listen, and most of the footage never needs it.

import { mkdir, open, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { config } from "../config.ts";
import { run } from "../exec.ts";
import { spokenLanguage, transcribe, type TranscriptLine, type Word } from "../transcribe.ts";

// One sentence of the talk, numbered so everyone downstream can point at it. `first` and `last`
// are its words' places in `words`; `gap` is the silence before it. `lift`: how much louder than
// the rest of the talk it is said, in dB; `noise`: seconds of sound without words before it (a
// laugh, applause, a hesitation).
export type Sentence = { id: string; start: number; end: number; text: string; first: number; last: number; gap: number; lift?: number; noise?: number };
export type Talk = { language: string; duration: number; words: Word[]; sentences: Sentence[] };

const RATE = 16000;
const PART = 600;
// How far from the ten-minute mark the quietest instant is looked for.
const REACH = 25;

// ---------------------------------------------------------------- where to split

// The middle of the quietest third of a second near `at`, read from a 16 kHz mono wav.
async function quietNear(wav: string, at: number, duration: number) {
  const from = Math.max(0, at - REACH);
  const to = Math.min(duration, at + REACH);
  const bytes = Buffer.alloc(Math.floor((to - from) * RATE) * 2);
  const file = await open(wav, "r");
  try {
    await file.read(bytes, 0, bytes.length, 44 + Math.floor(from * RATE) * 2);
  } finally {
    await file.close();
  }
  const hop = RATE / 20;
  const level: number[] = [];
  for (let k = 0; (k + 1) * hop * 2 <= bytes.length; k++) {
    let sum = 0;
    for (let i = k * hop; i < (k + 1) * hop; i += 2) sum += bytes.readInt16LE(i * 2) ** 2;
    level.push(sum);
  }
  let best = { at, cost: Infinity };
  for (let k = 3; k + 3 < level.length; k++) {
    let cost = 0;
    for (let j = k - 3; j <= k + 3; j++) cost += level[j];
    if (cost < best.cost) best = { at: from + (k + 0.5) / 20, cost };
  }
  return best.at;
}

export async function partsOf(wav: string, duration: number, part = PART): Promise<[number, number][]> {
  const edges = [0];
  while (duration - edges.at(-1)! > part * 1.4) edges.push(await quietNear(wav, edges.at(-1)! + part, duration));
  edges.push(duration);
  return edges.slice(1).map((to, i) => [edges[i], to]);
}

// ---------------------------------------------------------------- sentences

const ENDS = /[.?!…]["»”)]*$/;
// A stop that isn't the end of a sentence: "M. Tremblay", "Dr.", "3.5".
const SHORT = /^(m|mr|mrs|ms|dr|prof|st|ste|vs|etc|mme|mlle|no|p|inc|ltd|jr|sr|[a-z])\.$/i;
const LONGEST = 45;

// Whisper's words as sentences: they end at a full stop, at a long silence, or before they get
// too long to point at.
export function sentencesOf(words: Word[]): Sentence[] {
  const out: Sentence[] = [];
  let first = 0;
  const close = (last: number) => {
    const before = first > 0 ? words[first - 1].end : 0;
    out.push({
      id: `S${out.length + 1}`,
      start: words[first].start,
      end: words[last].end,
      text: words.slice(first, last + 1).map((w) => w.text).join(" "),
      first,
      last,
      gap: Math.max(0, words[first].start - before),
    });
    first = last + 1;
  };
  words.forEach((w, i) => {
    const next = words[i + 1];
    const pause = next ? next.start - w.end : Infinity;
    const long = i - first + 1;
    if (!next || (ENDS.test(w.text) && !SHORT.test(w.text)) || pause > 1.6 || (long >= 28 && /[,;:]$/.test(w.text)) || long >= LONGEST) close(i);
  });
  return out;
}

// ---------------------------------------------------------------- what the words don't say

// How loud the talk is, twenty times a second, in dB.
async function loudness(wav: string): Promise<Float32Array> {
  const size = (await stat(wav)).size - 44;
  const hop = RATE / 20;
  const out = new Float32Array(Math.floor(size / (hop * 2)));
  const file = await open(wav, "r");
  try {
    const block = Buffer.alloc(hop * 2 * 1200);
    for (let k = 0; k < out.length; ) {
      const { bytesRead } = await file.read(block, 0, block.length, 44 + k * hop * 2);
      if (!bytesRead) break;
      for (let b = 0; b + hop * 2 <= bytesRead && k < out.length; b += hop * 2, k++) {
        let sum = 0;
        for (let i = 0; i < hop; i += 2) sum += block.readInt16LE(b + i * 2) ** 2;
        out[k] = 10 * Math.log10(sum / (hop / 2) / 32768 ** 2 + 1e-9);
      }
    }
  } finally {
    await file.close();
  }
  return out;
}

const middle = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? -90;

// Marks the sentences said louder than the rest, and the sounds between them.
export function withSounds(sentences: Sentence[], level: Float32Array): Sentence[] {
  const at = (t: number) => Math.max(0, Math.min(level.length, Math.round(t * 20)));
  const loud = sentences.map((s) => {
    const own = [...level.slice(at(s.start), at(s.end))].sort((a, b) => b - a);
    return middle(own.slice(0, Math.max(1, Math.ceil(own.length / 2))));
  });
  // Against the sentences around it: two people rarely sit at the same distance of the microphone.
  return sentences.map((s, i) => {
    const usual = middle(loud.slice(Math.max(0, i - 40), i + 41));
    const from = i ? sentences[i - 1].end : 0;
    let noise = 0;
    for (let k = at(from + 0.12); k < at(s.start - 0.08); k++) if (level[k] > usual - 14) noise++;
    return { ...s, lift: Math.round((loud[i] - usual) * 10) / 10, noise: Math.round((noise / 20) * 10) / 10 };
  });
}

// ---------------------------------------------------------------- listening

// Whisper repeats a phrase over and over on music or noise: only the first two are kept.
export function withoutLoops(lines: TranscriptLine[]): TranscriptLine[] {
  const out: TranscriptLine[] = [];
  const key = (l: TranscriptLine) => l.text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  for (const l of lines) {
    if (out.length >= 2 && key(l) && key(out.at(-1)!) === key(l) && key(out.at(-2)!) === key(l)) continue;
    out.push(l);
  }
  return out;
}

// The footage's words and sentences. `kept`: where the parts already heard are saved.
export async function listenTo(file: string, dir: string, kept: string, opts: { hint?: string; language?: string; onProgress?: (fraction: number) => void | Promise<void> } = {}): Promise<Talk> {
  await mkdir(dir, { recursive: true });
  await mkdir(kept, { recursive: true });
  const whole = path.join(kept, "talk.json");
  const saved = await readFile(whole, "utf8").then((t) => JSON.parse(t) as Talk, () => null);
  if (saved?.sentences) return saved;

  const wav = path.join(dir, "whole.wav");
  await run(config.ffmpeg, ["-v", "error", "-y", "-i", file, "-map", "0:a:0", "-vn", "-ac", "1", "-ar", String(RATE), "-c:a", "pcm_s16le", "-bitexact", "-map_metadata", "-1", wav]);
  const duration = ((await stat(wav)).size - 44) / (RATE * 2);
  const parts = await partsOf(wav, duration);
  const language = opts.language ?? (await spokenLanguage(wav, duration));
  const lines: TranscriptLine[] = [];
  for (const [i, [from, to]] of parts.entries()) {
    const own = path.join(kept, `part-${i}-${Math.round(from * 1000)}-${Math.round(to * 1000)}.json`);
    let heard = await readFile(own, "utf8").then((t) => JSON.parse(t) as TranscriptLine[], () => null);
    if (!heard) {
      const piece = path.join(dir, `part-${i}.wav`);
      await run(config.ffmpeg, ["-v", "error", "-y", "-ss", from.toFixed(3), "-t", (to - from).toFixed(3), "-i", wav, "-c:a", "pcm_s16le", piece]);
      heard = (await transcribe(piece, dir, opts.hint, { place: false, language })) ?? [];
      await rm(piece, { force: true });
      await writeFile(`${own}.new`, JSON.stringify(heard));
      await rename(`${own}.new`, own);
    }
    const shift = (w: Word): Word => ({ ...w, start: Math.round((w.start + from) * 1000) / 1000, end: Math.round((w.end + from) * 1000) / 1000 });
    lines.push(...heard.map((l) => ({ ...l, ...shift(l), words: (l.words ?? []).map(shift) })));
    await opts.onProgress?.((to / duration) * 0.98);
  }
  const level = await loudness(wav);
  await rm(wav, { force: true });

  const words = withoutLoops(lines)
    .flatMap((l) => l.words)
    // Lines overlap by a hair now and then; the words stay in order.
    .sort((a, b) => a.start - b.start);
  const talk: Talk = { language, duration, words, sentences: withSounds(sentencesOf(words), level) };
  await writeFile(`${whole}.new`, JSON.stringify(talk));
  await rename(`${whole}.new`, whole);
  return talk;
}

// ---------------------------------------------------------------- saved with the footage

// The talk as the database keeps it (clip_sources.talk), small enough for hours of footage, and
// read by the app too (src/lib/clips/talk.ts): words as [start, end, text], sentences as
// [first word, last word, lift, noise].
export type StoredTalk = { v: 1; language: string; duration: number; words: [number, number, string][]; sentences: [number, number, number, number][] };

export const packTalk = (t: Talk): StoredTalk => ({
  v: 1,
  language: t.language,
  duration: Math.round(t.duration * 100) / 100,
  words: t.words.map((w) => [Math.round(w.start * 100) / 100, Math.round(w.end * 100) / 100, w.text]),
  sentences: t.sentences.map((s) => [s.first, s.last, s.lift ?? 0, s.noise ?? 0]),
});

export function unpackTalk(stored: unknown): Talk | null {
  const t = stored as StoredTalk | null;
  if (!t || t.v !== 1 || !Array.isArray(t.words) || !Array.isArray(t.sentences)) return null;
  const words = t.words.map(([start, end, text]) => ({ start, end, text }));
  return {
    language: t.language,
    duration: t.duration,
    words,
    sentences: t.sentences.map(([first, last, lift, noise], i) => ({
      id: `S${i + 1}`,
      start: words[first].start,
      end: words[last].end,
      text: words.slice(first, last + 1).map((w) => w.text).join(" "),
      first,
      last,
      gap: Math.max(0, words[first].start - (first > 0 ? words[first - 1].end : 0)),
      lift,
      noise,
    })),
  };
}

// ---------------------------------------------------------------- reading it

const clock = (t: number) => {
  const s = Math.floor(t);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ""}${mm}:${String(s % 60).padStart(2, "0")}`;
};

// Sentences as an editor reads them: number, time and words, with what is heard between them.
export function readable(sentences: Sentence[]) {
  return sentences
    .map((s) => {
      const between = [s.gap >= 1.2 ? `${s.gap.toFixed(1)} s without words` : "", (s.noise ?? 0) >= 0.6 ? `${s.noise!.toFixed(1)} s of laughter or other sound` : ""].filter(Boolean).join(", ");
      return `${between ? `(${between})\n` : ""}${s.id} [${clock(s.start)}]${(s.lift ?? 0) >= 5 ? " (louder)" : ""} ${s.text}`;
    })
    .join("\n");
}
