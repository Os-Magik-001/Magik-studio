// The prompter near the lens follows the voice, phrase by phrase, the way a teleprompter operator
// scrolls with the talent: while the microphone hears speech, the words go by at a speaking pace;
// a pause near the end of a phrase moves on to the next one. Nothing is sent anywhere: it only
// listens to how loud the room is. Pure, so it can be tested.

export type Phrases = { words: string[]; ends: number[] };

// The line cut into phrases at its punctuation, eight words at most each.
export function phrasesOf(text: string, max = 8): Phrases {
  const words: string[] = [];
  const ends: number[] = [];
  let count = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    // A slash between beats of a script ("… exercices. / La plupart …") ends a phrase.
    if (word === "/" || word === "|" || word === "//") {
      if (count) ends.push(words.length);
      count = 0;
      continue;
    }
    words.push(word);
    count++;
    if (/[.,!?;:…]["»”)]?$/.test(word) || count >= max) {
      ends.push(words.length);
      count = 0;
    }
  }
  if (words.length && ends[ends.length - 1] !== words.length) ends.push(words.length);
  return { words, ends };
}

// Where the voice is: `at` words said (a fraction: part of a word), how long it has been quiet,
// and how long it has kept talking past the end of a phrase (some people never pause at a comma).
export type Follow = { at: number; quiet: number; over: number };
export const START: Follow = { at: 0, quiet: 0, over: 0 };

export const phraseAt = (p: Phrases, at: number) => {
  const i = p.ends.findIndex((end) => end > at + 1e-6);
  return i < 0 ? p.ends.length : i;
};

export function follow(state: Follow, speaking: boolean, dt: number, p: Phrases, rate = 2.6): Follow {
  let { at, quiet, over } = state;
  const i = phraseAt(p, at);
  if (i >= p.ends.length) return { at: p.words.length, quiet, over };
  const start = i === 0 ? 0 : p.ends[i - 1];
  const end = p.ends[i];
  if (speaking) {
    quiet = 0;
    const next = at + dt * rate;
    if (next >= end) {
      over += dt;
      // Still talking well past the phrase's end: they ran on into the next one.
      if (over > 1.2) {
        at = next;
        over = 0;
      } else at = end - 0.001;
    } else at = next;
  } else {
    quiet += dt;
    if (quiet >= 0.35 && at - start >= (end - start) * 0.5) {
      at = end;
      over = 0;
    }
  }
  return { at: Math.min(at, p.words.length), quiet, over };
}
