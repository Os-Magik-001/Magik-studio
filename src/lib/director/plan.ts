// The shot list: three beats of three shots, picked from the scenes for the places the person
// can film in. The same seed gives the same list, so a plan doesn't change when it is opened
// again; swapping a shot asks for another scene that fits the same beat.

import { SCENES, STORIES } from "./scenes.ts";
import type { Mood, Plan, Scene, Shot, Story } from "./types.ts";

const PER_BEAT = 3;

// A small seeded generator: the same text always gives the same sequence.
function random(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function shuffled<T>(list: T[], next: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const storyById = (id: string): Story => STORIES.find((s) => s.id === id) ?? STORIES[0];

// The scenes that could fill a beat, best first: the right mood in the places picked, then any
// scene in those places, then the right mood anywhere.
function candidates(mood: Mood, places: string[], taken: Set<string>, order: Scene[]): Scene[] {
  const free = order.filter((s) => !taken.has(s.id));
  const here = free.filter((s) => places.includes(s.place));
  return [...here.filter((s) => s.moods.includes(mood)), ...here.filter((s) => !s.moods.includes(mood)), ...free.filter((s) => !places.includes(s.place) && s.moods.includes(mood))];
}

export function makePlan(storyId: string, places: string[], seed: string): Plan {
  const story = storyById(storyId);
  const known = [...new Set(SCENES.map((s) => s.place))];
  const chosen = places.filter((p) => known.includes(p));
  const where = chosen.length ? chosen : known.slice(0, 3);
  const order = shuffled(SCENES, random(seed));
  const taken = new Set<string>();
  const perPlace = new Map<string, number>();
  const shots: Shot[] = [];
  for (const beat of story.beats) {
    for (let n = 0; n < PER_BEAT; n++) {
      const options = candidates(beat.mood, where, taken, order);
      // Each beat opens on a face, and the places take turns.
      const fits = options.filter((s) => s.moods.includes(beat.mood) && where.includes(s.place));
      const ranked = (fits.length ? fits : options).slice().sort((a, b) => (n === 0 ? Number(b.subject === "face") - Number(a.subject === "face") : 0) || (perPlace.get(a.place) ?? 0) - (perPlace.get(b.place) ?? 0));
      const scene = ranked[0];
      if (!scene) break;
      taken.add(scene.id);
      perPlace.set(scene.place, (perPlace.get(scene.place) ?? 0) + 1);
      shots.push({ ...scene, beat: beat.id });
    }
  }
  return { story, places: where, shots };
}

// Another scene for one shot of a plan: same beat, not already in the plan.
// A script's shots are the script's: they aren't swapped for library scenes.
export function swapShot(plan: Plan, shotId: string, seed: string): Plan {
  if (plan.source === "script") return plan;
  const index = plan.shots.findIndex((s) => s.id === shotId);
  const beat = plan.story.beats.find((b) => b.id === plan.shots[index]?.beat);
  if (index < 0 || !beat) return plan;
  const taken = new Set(plan.shots.map((s) => s.id));
  const options = candidates(beat.mood, plan.places, taken, shuffled(SCENES, random(`${seed}:${shotId}:${plan.shots.length}`)));
  const same = options.find((s) => s.place === plan.shots[index].place && s.moods.includes(beat.mood));
  const scene = same ?? options[0];
  if (!scene) return plan;
  return { ...plan, shots: plan.shots.map((s, i) => (i === index ? { ...scene, beat: beat.id } : s)) };
}

// A clip's file name for the editor: where it sits in the story, where it was shot, what it
// reads as. "03-struggle-kitchen-heavy.mp4"
export function clipName(plan: Plan, shotId: string, extension = "mp4"): string {
  const index = plan.shots.findIndex((s) => s.id === shotId);
  const shot = plan.shots[index];
  if (!shot) return `clip.${extension}`;
  // Accents dropped ("Boulangerie Café" -> "boulangerie-cafe"), and short enough for a file name.
  const word = (text: string) =>
    text
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 32)
      .replace(/^-+|-+$/g, "");
  return `${String(index + 1).padStart(2, "0")}-${word(shot.beat)}-${word(shot.place)}-${word(shot.feeling)}.${extension}`;
}
