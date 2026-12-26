// The captions of a clip, cut the way a person reads: whole phrases of a few words, never two
// sentences on one screen, never a line that ends on "the" or "de", and long enough to be read.

export type Word = { text: string; start: number; end: number };
export type Phrase = { words: Word[]; start: number; end: number };

// Small words that lean on the next one: a screen doesn't end on them.
const LEANS = new Set(
  (
    "a an the of to in on at by for with from and or but so if as than that this these those my your his her its our their is are was were be been am not no very more most i you he she it we they who what which when where why how because about into over " +
    "le la les l' un une des du de d' à au aux en dans sur sous par pour avec sans chez et ou mais donc car ni si que qu' qui quoi dont où quand comme ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs je tu il elle on nous vous ils elles j' t' m' s' n' c' y ne pas plus très trop est sont était es suis ai as a ont avait être avoir se me te lui parce puis alors aussi tout tous toute toutes"
  ).split(/\s+/),
);
const bare = (s: string) => s.toLowerCase().replace(/[’`]/g, "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}']+$/gu, "");
const leans = (w: Word) => LEANS.has(bare(w.text)) && !/[.,;:!?…]$/.test(w.text);
const stops = (w: Word) => /[.!?…]["»”)]*$/.test(w.text);
const breathes = (w: Word) => /[,;:]["»”)]*$/.test(w.text);

// A mark on its own ("?", "%", "»") belongs to the word before; an opening one to the next.
export function tidyWords(words: Word[]): Word[] {
  const out: Word[] = [];
  let open = "";
  for (const w of words) {
    const text = w.text.trim();
    if (!text) continue;
    if (/^[«“"(]+$/.test(text)) {
      open = text + (text.includes("«") ? "\u00a0" : "");
      continue;
    }
    const before = out.at(-1);
    if (before && /^[^\p{L}\p{N}]+$/u.test(text)) {
      before.text += (/^[?!:;»%$€]/.test(text) ? "\u00a0" : "") + text;
      before.end = Math.max(before.end, w.end);
      continue;
    }
    out.push({ ...w, text: open + text });
    open = "";
  }
  return out;
}

export type Measure = { chars: number; most: number; words: number };

// Where to break: the cheapest set of breaks over each run of words said without a real stop.
export function phrasesOf(all: Word[], size: Measure): Phrase[] {
  const words = tidyWords(all);
  const out: Phrase[] = [];
  let run: Word[] = [];
  const flush = () => {
    if (run.length) out.push(...split(run, size));
    run = [];
  };
  words.forEach((w, i) => {
    run.push(w);
    const next = words[i + 1];
    if (!next || stops(w) || next.start - w.end > 0.7) flush();
  });
  flush();
  // A screen stays until the next one, unless nobody speaks for a while.
  out.forEach((p, i) => {
    const next = out[i + 1];
    p.start = Math.max(0, p.start - 0.03);
    p.end = next && next.start - p.end < 0.9 ? next.start - 0.03 : p.end + 0.35;
  });
  return out;
}

function split(run: Word[], size: Measure): Phrase[] {
  const n = run.length;
  const chars = (i: number, j: number) => run.slice(i, j).reduce((c, w) => c + w.text.length + 1, -1);
  const cost = (i: number, j: number) => {
    const c = chars(i, j);
    const last = run[j - 1];
    const end = j < n ? run[j].start : last.end + 0.3;
    const lasts = end - run[i].start;
    let bad = ((c - size.chars) / size.chars) ** 2 * (c > size.chars ? 2.2 : 1);
    if (j - i > 1 && c > size.most) bad += 40 + c - size.most;
    if (j - i > size.words) bad += 3 * (j - i - size.words);
    if (lasts < 0.6) bad += (0.6 - lasts) * 6;
    // Faster than anyone reads.
    if (c / Math.max(0.1, lasts) > 19) bad += 0.5;
    if (j < n) {
      const gap = run[j].start - last.end;
      if (leans(last)) bad += 1.6;
      else if (breathes(last)) bad -= 0.55;
      else if (gap > 0.22) bad -= 0.3;
      if (/\p{N}/u.test(last.text) && !breathes(last)) bad += 1;
    }
    return bad;
  };
  const best = Array<number>(n + 1).fill(Infinity);
  const from = Array<number>(n + 1).fill(0);
  best[0] = 0;
  for (let j = 1; j <= n; j++)
    for (let i = Math.max(0, j - size.words - 4); i < j; i++) {
      const c = best[i] + cost(i, j);
      if (c < best[j]) [best[j], from[j]] = [c, i];
    }
  const cuts: number[] = [];
  for (let j = n; j > 0; j = from[j]) cuts.unshift(j);
  let at = 0;
  return cuts.map((j) => {
    const words = run.slice(at, j);
    at = j;
    return { words, start: words[0].start, end: words.at(-1)!.end };
  });
}

// One phrase over one or two lines (three when it has to), the lines as even as they can be and
// not ending on a small word. `width` measures some words on one line.
export function linesOf<W extends { text: string }>(words: W[], width: (words: W[]) => number, most: number, lines = 2): W[][] {
  if (words.length < 2 || width(words) <= most * 0.72) return width(words) <= most || words.length < 2 ? [words] : breakIn(words, width, most, lines);
  return breakIn(words, width, most, lines);
}
function breakIn<W extends { text: string }>(words: W[], width: (words: W[]) => number, most: number, lines: number): W[][] {
  if (lines < 2 || words.length < 2) return [words];
  let best: { at: number; cost: number } | null = null;
  for (let at = 1; at < words.length; at++) {
    const [a, b] = [width(words.slice(0, at)), width(words.slice(at))];
    const over = Math.max(0, a - most) + Math.max(0, b - most) / (lines - 1);
    const cost = over * 8 + Math.abs(a - b / (lines > 2 && b > most ? 2 : 1)) + (LEANS.has(bare(words[at - 1].text)) ? most * 0.3 : 0) + (breathes(words[at - 1] as unknown as Word) ? -most * 0.12 : 0);
    if (!best || cost < best.cost) best = { at, cost };
  }
  const [first, rest] = [words.slice(0, best!.at), words.slice(best!.at)];
  return width(rest) > most && lines > 2 ? [first, ...breakIn(rest, width, most, lines - 1)] : [first, rest];
}

export const isSmall = (text: string) => LEANS.has(bare(text));
export const plain = bare;
