// Mass clipping: which face each voice belongs to. The transcript's reader says who speaks when
// (the "voices" of a cut: A asks, B answers); the picture shows whose mouth moves. Second by
// second a mouth is a poor witness: on a small face turned aside, someone who nods or smiles moves
// as much as someone who talks, and the frame would stay on the one who listens. Over all the
// sentences of a voice together it isn't: the face that moves most while A speaks is A.

import { LOOKS, mouths, peopleOf, type Look, type Person } from "./framing.ts";
import type { Voice } from "./moments.ts";
import type { Said } from "./timing.ts";

export type Heard = { looks: Look[]; shots: number[]; voiced: boolean[]; words: Said[] };
// A place in the picture where someone sits: the same one from one passage to the next while the
// camera doesn't move.
export type Seat = { x: number; y: number; h: number };
export type Cast = Map<string, Seat>;

// Who speaks at each look: the word being said, or the nearest one within half a second.
export function voicesAt(looks: Look[], words: Said[], voices: Voice[]): (string | null)[] {
  const of = (index: number) => voices.find(([a, b]) => index >= a && index <= b)?.[2] ?? null;
  const named = words.map((w) => ({ start: w.start, end: w.end, who: of(w.index) }));
  return looks.map(({ t }) => {
    let best: { far: number; who: string | null } = { far: 0.5, who: null };
    for (const w of named) {
      const far = Math.max(0, w.start - t, t - w.end);
      if (far < best.far) best = { far, who: w.who };
    }
    return best.who;
  });
}

const near = (a: Seat, b: Seat) => Math.abs(a.x - b.x) < Math.max(a.h, b.h) * 0.9 && Math.abs(a.y - b.y) < Math.max(a.h, b.h) * 0.8 && Math.max(a.h, b.h) / Math.min(a.h, b.h) < 1.6;
export const seatOf = (p: Person): Seat => ({ x: p.x, y: p.y, h: p.h });
export const inSeat = (people: Person[], seat: Seat | undefined): number | null => {
  if (!seat) return null;
  const i = people.findIndex((p) => near(seatOf(p), seat));
  return i < 0 ? null : i;
};

// A voice is only placed from this many looks: about a second and a half of speech.
const ENOUGH = LOOKS * 1.5;

export function castOf(heard: Heard[], voices: Voice[]): Cast {
  type Row = { seat: Seat; moves: Map<string, { sum: number; n: number }> };
  const seats: Row[] = [];
  const said = new Map<string, number>();
  for (const h of heard) {
    const who = voicesAt(h.looks, h.words, voices);
    const edges = [-Infinity, ...h.shots, Infinity];
    for (let e = 0; e + 1 < edges.length; e++) {
      const own = h.looks.flatMap((l, k) => (l.t >= edges[e] && l.t < edges[e + 1] ? [k] : []));
      if (own.length < 3) continue;
      const people = peopleOf(own.map((k) => h.looks[k]));
      // A face alone in its shot says nothing of who speaks: there is no choice to make.
      if (people.length < 2) continue;
      own.forEach((k) => who[k] && h.voiced[k] && said.set(who[k]!, (said.get(who[k]!) ?? 0) + 1));
      for (const p of people) {
        let row = seats.find((s) => near(s.seat, seatOf(p)));
        if (!row) seats.push((row = { seat: seatOf(p), moves: new Map() }));
        const move = mouths(p);
        own.forEach((k, i) => {
          const w = who[k];
          if (!w || !h.voiced[k] || !p.at[i]) return;
          const m = row.moves.get(w) ?? { sum: 0, n: 0 };
          row.moves.set(w, { sum: m.sum + move[i], n: m.n + 1 });
        });
      }
    }
  }
  const names = [...said].filter(([, n]) => n >= ENOUGH).sort((a, b) => b[1] - a[1]).map(([w]) => w);
  // How much a face moves while a voice speaks, worth more the longer it was heard (as the error
  // of a mean shrinks): two seconds of a question can't outweigh forty of the answer.
  const mean = (row: Row, w: string) => {
    const m = row.moves.get(w);
    return m && m.n >= ENOUGH ? (m.sum / m.n) * Math.sqrt(Math.min(m.n, LOOKS * 30)) : 0;
  };
  // One seat each, the arrangement where the mouths move most: with two people, each one's own
  // liveliness counts on both sides and cancels out.
  let best: { score: number; picks: (Row | null)[] } = { score: -1, picks: [] };
  const place = (i: number, free: Row[], picks: (Row | null)[], score: number) => {
    if (i === names.length) {
      if (score > best.score) best = { score, picks };
      return;
    }
    for (const row of free) place(i + 1, free.filter((r) => r !== row), [...picks, row], score + mean(row, names[i]));
    if (free.length < names.length - i) place(i + 1, free, [...picks, null], score);
  };
  // More than a handful of faces is a crowd: only the ones who move most while someone speaks.
  const main = [...seats].sort((a, b) => Math.max(...names.map((w) => mean(b, w)), 0) - Math.max(...names.map((w) => mean(a, w)), 0)).slice(0, 5);
  place(0, main, [], 0);
  const out: Cast = new Map();
  names.forEach((w, i) => best.picks[i] && mean(best.picks[i], w) > 0 && out.set(w, best.picks[i].seat));
  // A voice heard too briefly to be placed, and one seat nobody has: it is theirs.
  const rest = [...said.keys()].filter((w) => !out.has(w));
  const empty = main.filter((r) => ![...out.values()].includes(r.seat));
  if (rest.length === 1 && empty.length === 1 && out.size) out.set(rest[0], empty[0].seat);
  return out;
}
