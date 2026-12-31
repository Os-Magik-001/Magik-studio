import assert from "node:assert/strict";
import { test } from "node:test";
import { aside, closerBy, cutsIn, frameStretches, peopleOf, type Frame, type Look } from "../src/clips/framing.ts";
import { dressOf } from "../src/clips/dress.ts";
import { z } from "zod";
import { ANSWERS, faults, heardOf, passageOf, rangesOf, sentenceAt, spellingOf, secondsOf, stretches, voicesOf, withoutDoubles, wordsOf, type Brief } from "../src/clips/moments.ts";
import { linesOf, phrasesOf, tidyWords } from "../src/clips/phrases.ts";
import { near, rhythmOf } from "../src/clips/rhythm.ts";
import { onlineVideo } from "../src/clips/source.ts";
import { writtenOnce, PACES } from "../src/clips/timing.ts";
import { castOf, inSeat, voicesAt } from "../src/clips/cast.ts";
import { lookFor, titleUntil } from "../src/clips/type.ts";
import type { Talk } from "../src/clips/listen.ts";

// "Un deux trois." … said at `rate` words a second, a silence between sentences.
function said(sentences: string[], rate = 3, gap = 0.4): Talk {
  const words: Talk["words"] = [];
  const list: Talk["sentences"] = [];
  let t = 0;
  sentences.forEach((text, i) => {
    const first = words.length;
    for (const w of text.split(" ")) {
      words.push({ text: w, start: t, end: t + 1 / rate - 0.02 } as Talk["words"][number]);
      t += 1 / rate;
    }
    list.push({ id: `S${i + 1}`, text, start: words[first].start, end: words.at(-1)!.end, first, last: words.length - 1, gap } as Talk["sentences"][number]);
    t += gap;
  });
  return { words, sentences: list, duration: t, language: "fr" } as Talk;
}
const part = (from: string, to = from, more: Partial<{ first_words: string; last_words: string; drop: string[] }> = {}) => ({ from, to, first_words: "", last_words: "", drop: [], ...more });
const brief: Brief = { count: null, length: "auto", about: "", notes: "", titles: true, versions: 1 };

test("a part keeps its sentences, less those dropped, and can start and stop inside one", () => {
  const talk = said(["Donc en fait les banques nous mentent.", "Oui oui.", "Voici pourquoi je le dis, enfin bref."]);
  assert.deepEqual(rangesOf(talk, part("S1", "S3", { drop: ["S2"] })), [[0, 6], [9, 15]]);
  assert.deepEqual(rangesOf(talk, part("S1", "S1", { first_words: "les banques nous" })), [[3, 6]]);
  assert.deepEqual(rangesOf(talk, part("S3", "S3", { last_words: "je le dis" })), [[9, 13]]);
  // Words that aren't there leave the whole sentence.
  assert.deepEqual(rangesOf(talk, part("S1", "S1", { first_words: "autre chose" })), [[0, 6]]);
  assert.deepEqual(rangesOf(talk, part("S9")), []);
});

test("the rules catch what a clip must never be", () => {
  const talk = said([...Array.from({ length: 14 }, (_, i) => `Voici la phrase numéro ${i} de cette histoire vraie.`), "Et alors, combien ça coûte ?"]);
  const take = (from: string, to: string, title: string | null = null) => ({ opens_with: null, parts: [part(from, to)], title, title_accent: null });
  assert.deepEqual(faults(talk, take("S1", "S10"), brief, PACES.natural), []);
  assert.match(faults(talk, take("S1", "S2"), brief, PACES.natural)[0], /under the 18/);
  assert.match(faults(talk, take("S3", "S15"), brief, PACES.natural).join(), /stops on a question/);
  assert.match(faults(talk, take("S1", "S10", "Voici la phrase numéro"), brief, PACES.natural).join(), /repeats the first/);
  assert.ok(secondsOf(talk, wordsOf(talk, take("S1", "S10")), PACES.tight) <= secondsOf(talk, wordsOf(talk, take("S1", "S10")), PACES.natural));
});

test("the same passage found twice is one clip", () => {
  const at = (m: { first: number; last: number }): [number, number] => [m.first, m.last];
  assert.equal(withoutDoubles([{ first: 0, last: 60 }, { first: 30, last: 80 }, { first: 58, last: 110 }], at).length, 2);
});

test("a long talk is read in stretches that overlap and miss nothing", () => {
  const talk = said(Array.from({ length: 900 }, () => "Une phrase de six mots ici."), 1.2, 0.6);
  const all = stretches(talk);
  assert.ok(all.length > 1);
  assert.equal(all[0][0].id, "S1");
  assert.equal(all.at(-1)!.at(-1)!.id, "S900");
  for (let i = 1; i < all.length; i++) assert.ok(all[i][0].start < all[i - 1].at(-1)!.end);
});

test("captions never join two sentences nor end on a small word", () => {
  const talk = said(["Il faut que tu saches que la banque ne te dira jamais ça.", "Moi je te le dis."]);
  const phrases = phrasesOf(talk.words, { chars: 19, most: 34, words: 6 });
  const text = phrases.map((p) => p.words.map((w) => w.text).join(" "));
  assert.equal(text.join(" "), talk.words.map((w) => w.text).join(" "));
  assert.ok(!text.some((t) => /ça\. Moi/.test(t)), text.join(" | "));
  assert.ok(!text.some((t) => /\b(que|la|ne|te|je)$/.test(t)), text.join(" | "));
  phrases.forEach((p, i) => i && assert.ok(p.start >= phrases[i - 1].end - 1e-6));
});

test("a mark on its own goes with the word it belongs to", () => {
  const w = (text: string, i: number) => ({ text, start: i, end: i + 0.5 });
  assert.deepEqual(tidyWords(["«", "Combien", "?", "»"].map(w)).map((x) => x.text), ["«\u00a0Combien\u00a0?\u00a0»"]);
  assert.equal(linesOf(["un", "deux"].map((text) => ({ text })), (ws) => ws.length * 100, 800).length, 1);
});

test("a title is read, then leaves on the camera change that follows", () => {
  const frames = [{ start: 0, end: 30, kind: "fill" as const }];
  assert.equal(titleUntil("Ce que la banque ne dit pas", { cuts: [1, 3.4, 9], length: 30, frames }), 3.4);
  assert.ok(titleUntil("Trois mots courts", { cuts: [], length: 30, frames }) >= 2.5);
  // Around a window it covers nothing: it stays.
  assert.equal(titleUntil("Trois mots", { cuts: [3], length: 30, frames: [{ start: 0, end: 30, kind: "window" }] }), 30);
});

test("every look has its own colour, the brand's when it reads", () => {
  assert.equal(lookFor("headline", { colors: ["#0B0B0C", "#2ED3A0"] }).caption.key!.color, "#2ED3A0");
  assert.notEqual(lookFor("headline", { colors: ["#101010"] }).caption.key!.color.toUpperCase(), "#FFD640");
  assert.equal(lookFor("clean", { colors: [] }).caption.key, null);
});

// ---------------------------------------------------------------- the picture

const face = (x: number, y = 0.32, h = 0.2, m = 0.02) => ({ x: x - h * 0.4, y: y - h / 2, w: h * 0.8, h, m });
const looks = (seconds: number, faces: (k: number) => Look["faces"]): Look[] => Array.from({ length: seconds * 8 }, (_, k) => ({ t: k / 8, faces: faces(k) }));
const hd = { file: "", width: 3840, height: 2160 };

test("the frame goes to the one who speaks, and knows the one who listens", () => {
  // The left one speaks for four seconds, then the right one.
  const own = looks(8, (k) => [face(0.25, 0.32, 0.2, k < 32 ? 0.02 + (k % 2) * 0.05 : 0.02), face(0.75, 0.32, 0.2, k >= 32 ? 0.02 + (k % 2) * 0.05 : 0.02)]);
  assert.equal(peopleOf(own).length, 2);
  const s = frameStretches(hd, own, own.map(() => true), [], 0, 7.9, [{ start: 3.7, end: 4.1 }]);
  assert.equal(s.length, 2);
  assert.deepEqual(s.map((x) => x.who), [0, 1]);
  assert.ok(Math.abs(s[1].start - 4) < 0.02, `the picture leads the voice: ${s[1].start}`);
  const [f, l] = [s[0].frame, s[0].listener!];
  assert.ok(f.kind === "fill" && f.focus.x < 0.35 && l.kind === "fill" && l.focus.x > 0.65);
});

test("a whole picture of people is cut to a square around them, a slide isn't", () => {
  const own = looks(3, () => [face(0.4), face(0.6)]);
  const [s] = frameStretches(hd, own, own.map(() => true), [], 0, 2.9, [], "window");
  const dress = dressOf("clean", { colors: [], fonts: [], logoFile: null }, { label: null, language: "fr" });
  assert.ok(s.frame.kind === "window");
  assert.equal(dress.window(16 / 9, s.frame).height, 0.58);
  assert.ok(Math.abs(dress.window(16 / 9, { focus: { x: 0.5, y: 0.5 } }).height - 0.316) < 0.002);
  // Two people far apart keep the width they need.
  const wide = dress.window(16 / 9, { focus: { x: 0.5, y: 0.5 }, span: 0.8 }).height;
  assert.ok(wide > 0.316 && wide < 0.4);
});

test("shots are told apart, a hand waving isn't a cut", () => {
  const size = 64;
  const pic = (v: number) => Buffer.alloc(size, 0).map((_, i) => (i % 2 ? v : v + 40));
  const run = Buffer.concat([...Array(12).fill(pic(20)), ...Array(12).fill(pic(120))]);
  assert.deepEqual(cutsIn(run, size), [12]);
  assert.deepEqual(cutsIn(Buffer.concat(Array(24).fill(pic(60))), size), []);
});

test("the size changes at sentence starts, frankly, and never too soon", () => {
  const talk = said(Array.from({ length: 12 }, (_, i) => `Voici donc la phrase numéro ${i}.`), 3, 0.35);
  const frame: Frame = { kind: "fill", focus: { x: 0.5, y: 0.5 }, zoom: 1, eyes: { x: 0.5, y: 0.3 } };
  const piece = {};
  const beats = rhythmOf([{ start: 0, end: 27, frame, who: 0, words: talk.words, piece }], { tone: "informative", pace: "natural", fps: 30, closerBy: (f) => closerBy(hd, f) });
  assert.ok(beats.length >= 4, `${beats.length}`);
  assert.ok(beats[0].end > 1.8 && beats[0].end < 3.6, `first change at ${beats[0].end}`);
  beats.forEach((b, i) => {
    if (!i) return assert.equal(b.closer, false);
    assert.equal(b.start, beats[i - 1].end);
    assert.notEqual(b.closer, beats[i - 1].closer);
    assert.ok(b.end - b.start >= 1.2);
    // Whole frames.
    assert.ok(Math.abs(b.start * 30 - Math.round(b.start * 30)) < 1e-6);
    const next = talk.sentences.find((s) => s.start >= b.start)!;
    assert.ok(next.start - b.start <= 0.12 && next.start >= b.start - 0.02);
  });
  assert.ok(closerBy(hd, frame) > 1.3);
  // Small footage has nothing more to give: it stays still.
  assert.equal(rhythmOf([{ start: 0, end: 27, frame, who: 0, words: talk.words, piece }], { tone: "informative", pace: "natural", fps: 30, closerBy: (f) => closerBy({ file: "", width: 854, height: 480 }, f) }).length, 1);
});

test("the listener is seen now and then, never under a confession", () => {
  const talk = said(Array.from({ length: 14 }, (_, i) => `Voici donc la phrase numéro ${i}.`), 3, 0.35);
  const frame: Frame = { kind: "fill", focus: { x: 0.3, y: 0.5 }, zoom: 1.2, eyes: { x: 0.3, y: 0.3 } };
  const listener: Frame = { kind: "fill", focus: { x: 0.7, y: 0.5 }, zoom: 1.2, eyes: { x: 0.7, y: 0.3 } };
  const s = [{ start: 0, end: 32, frame, listener, who: 0, words: talk.words, piece: {} }];
  const o = { pace: "natural" as const, fps: 30, closerBy: () => 1.34 };
  const seen = rhythmOf(s, { ...o, tone: "warm" }).filter((b) => b.listening);
  assert.ok(seen.length >= 2 && seen.length <= 3, `${seen.length}`);
  for (const b of seen) assert.ok(b.end - b.start >= 1.1 && b.end - b.start <= 2.4 && near(b.frame, listener));
  assert.equal(rhythmOf(s, { ...o, tone: "serious" }).filter((b) => b.listening).length, 0);
});

test("only known video sites are opened", () => {
  assert.ok(onlineVideo("https://www.youtube.com/watch?v=abc"));
  for (const bad of ["http://youtube.com/x", "https://192.168.1.1/x", "https://youtube.com.evil.test/x", "https://u@youtube.com/x", "https://youtube.com:8080/x", "file:///etc/passwd", "x"]) assert.equal(onlineVideo(bad), null, bad);
});

test("a misspelled name is written right, and the viewer's text has clean edges", () => {
  const talk = said(["Donc chez perros et associés, on planifie,", "tout le reste suit."]);
  const parts = [part("S1", "S1", { first_words: "chez perros" })];
  const spelling = [{ heard: "perros et associés", write: "Perreault et Associés" }, { heard: "jamais dit", write: "X" }];
  assert.deepEqual(spellingOf(talk, rangesOf(talk, parts[0]), spelling), { 2: "Perreault", 3: "et", 4: "Associés," });
  assert.equal(heardOf(talk, { opens_with: null, parts, title: null, title_accent: null, spelling }), "Chez Perreault et Associés, on planifie.");
  // Fewer words than were heard, then more.
  assert.deepEqual(spellingOf(talk, [[0, 10]], [{ heard: "perros et associés,", write: "PEA" }]), { 2: "PEA", 3: "", 4: "," });
  assert.deepEqual(spellingOf(talk, [[0, 10]], [{ heard: "perros", write: "Perreault le Grand" }]), { 2: "Perreault le Grand" });
});

test("a moment whose numbers don't hold its own hook is put back where the hook is", () => {
  const talk = said(Array.from({ length: 200 }, (_, i) => `Phrase numéro ${i + 1} de cette longue conversation.`));
  const index = new Map(talk.sentences.map((x, i) => [x.id, i]));
  const at = (from: string, to: string, hook: string, payoff: string) => passageOf(talk, index, { from, to, hook, payoff });
  assert.deepEqual(at("S10", "S20", "S11", "S19"), [9, 19]);
  // The payoff just after the end: included.
  assert.deepEqual(at("S10", "S20", "S11", "S24"), [9, 23]);
  // Typed wrong, far away: its hook and payoff say where it is.
  assert.deepEqual(at("S192", "S199", "S25", "S41"), [24, 40]);
  assert.deepEqual(at("S999", "S20", "S5", "S9"), [4, 8]);
  assert.equal(at("S30", "S20", "S999", "S998"), null);
});

test("a closer frame keeps the whole head inside, however it moves", () => {
  const hd = { file: "", width: 3840, height: 2160 };
  // 9:16 in 16:9: the frame is a third of the width.
  const still: Frame = { kind: "fill", focus: { x: 0.5, y: 0.5 }, zoom: 1.1, eyes: { x: 0.5, y: 0.3 }, head: [0.43, 0.57] };
  const leans: Frame = { ...still, head: [0.4, 0.62] };
  assert.ok(closerBy(hd, still) > 1.3);
  assert.ok(closerBy(hd, leans) < 1.2);
  for (const f of [still, leans]) {
    const z = 1.1 * closerBy(hd, f);
    const wide = 0.3164 / z;
    const x = aside(hd, 0.47, z, f.kind === "fill" ? f.head : undefined);
    assert.ok(f.kind === "fill" && f.head![0] >= x - wide / 2 && f.head![1] <= x + wide / 2);
  }
});

// ---------------------------------------------------------------- answers that point wrong

test("a sentence is found by its number, however it is written, or by its words", () => {
  const talk = said(["Je pense que mes capacités représentent dix pour cent.", "Tout ça rentre dans le réseau.", "Donc ça n'explose pas.", "Tout ça rentre dans le réseau.", "Voilà."]);
  for (const s of ["S2", "s2", "2", "S2 [00:03]", "[S2]", "S2 Tout ça rentre"]) assert.equal(sentenceAt(talk, s), 1, s);
  assert.equal(sentenceAt(talk, "S9"), null);
  assert.equal(sentenceAt(talk, "Je pense que mes capacités représentent dix pour cent."), 0);
  // The start of a sentence, a sentence and the one after it, and the middle of one.
  assert.equal(sentenceAt(talk, "Je pense que mes capacités"), 0);
  assert.equal(sentenceAt(talk, "Donc ça n'explose pas. Tout ça rentre dans le réseau."), 2);
  assert.equal(sentenceAt(talk, "mes capacités représentent dix pour cent"), 0);
  // Said twice: the one that comes after the start of the passage.
  assert.equal(sentenceAt(talk, "Tout ça rentre dans le réseau."), 1);
  assert.equal(sentenceAt(talk, "Tout ça rentre dans le réseau.", 2), 3);
  assert.equal(sentenceAt(talk, "Une phrase que personne n'a dite ici."), null);
});

test("every place the model points at says it wants a number", () => {
  const holes: string[] = [];
  const walk = (node: unknown, at: string) => {
    if (!node || typeof node !== "object") return;
    for (const [k, v] of Object.entries(node)) {
      if (["from", "to", "hook", "payoff", "starts_at", "drop", "id", "moment"].includes(k) && at.endsWith("properties") && !/"pattern":"\^[SM]/.test(JSON.stringify(v))) holes.push(`${at}.${k}`);
      walk(v, `${at}.${k}`);
    }
  };
  for (const [name, schema] of Object.entries(ANSWERS)) walk(z.toJSONSchema(schema), name);
  assert.deepEqual(holes, []);
});

test("the frame goes to the voice's own face, even when the listener's mouth moves as much", () => {
  // Twenty seconds: A answers all along, but for two seconds of question from B. The listener on
  // the left nods hard between 8 and 13 s: moment by moment, his mouth wins.
  const own = looks(20, (k) => {
    const t = k / 8;
    const asks = t >= 16 && t < 18;
    const left = asks || (t >= 8 && t < 13) ? 0.02 + (k % 2) * 0.05 : 0.02;
    const right = asks ? 0.02 : 0.02 + (k % 2) * (t >= 8 && t < 13 ? 0.02 : 0.045);
    return [face(0.25, 0.32, 0.2, left), face(0.75, 0.32, 0.2, right)];
  });
  const words = Array.from({ length: 40 }, (_, i) => ({ text: "mot", start: i / 2, end: i / 2 + 0.45, index: i }));
  const voices: [number, number, string][] = [[0, 31, "A"], [32, 35, "B"], [36, 39, "A"]];
  const cast = castOf([{ looks: own, shots: [], voiced: own.map(() => true), words }], voices);
  assert.ok(cast.get("A")!.x > 0.6 && cast.get("B")!.x < 0.4, JSON.stringify([...cast]));
  const at = voicesAt(own, words, voices);
  const seen = (seated?: Parameters<typeof frameStretches>[8]) => frameStretches(hd, own, own.map(() => true), [], 0, 15, [], "auto", seated).map((s) => s.who);
  assert.ok(seen().includes(0), "without the voices, the listener is shown");
  assert.deepEqual(seen((people, k) => inSeat(people, cast.get(at[k] ?? ""))), [1]);
});

test("who says what is kept word by word, and sentences nobody was given stay open", () => {
  const talk = said(["Combien tu gagnais ?", "Trois mille dollars.", "D'accord.", "Et puis j'ai vu ma paye."]);
  assert.deepEqual(voicesOf(talk, [{ from: "S1", to: "S1", who: "A" }, { from: "S2", to: "S2", who: "B" }, { from: "S4", to: "S4", who: "B" }]), [[0, 3, "A"], [4, 6, "B"], [8, 13, "B"]]);
  assert.deepEqual(voicesOf(talk, [{ from: "S1", to: "S9", who: "A" }]), []);
});

test("a small word said twice is written once, a word repeated on purpose stays", () => {
  const said = (...t: string[]) => t.map((text, i) => ({ start: i * 0.4, end: i * 0.4 + 0.3, text }));
  const read = (...t: string[]) => writtenOnce(said(...t)).map((w) => w.text).join(" ");
  assert.equal(read("Et", "Et", "moi", "je", "connais"), "Et moi je connais");
  assert.equal(read("et,", "et", "et", "voilà"), "et voilà");
  assert.equal(read("Non,", "non,", "c'est", "très,", "très", "bon"), "Non, non, c'est très, très bon");
  assert.equal(writtenOnce(said("et", "et")).at(0)!.end, 0.7, "it stays on screen while both are heard");
});
