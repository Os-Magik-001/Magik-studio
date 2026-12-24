// The client's word on a shoot: the questions asked after it, when they are asked, and what the
// studio's managers read. Pure: shared by the pop-up, the server and the ratings page.

import { l, type L } from "../i18n.ts";

export const ARRIVALS = ["on_time", "late", "very_late"] as const;
export type Arrival = (typeof ARRIVALS)[number];
export const isArrival = (v: unknown): v is Arrival => (ARRIVALS as readonly unknown[]).includes(v);

export const ARRIVAL_LABEL: Record<Arrival, L> = {
  on_time: l("On time", "À l'heure"),
  late: l("A little late", "Un peu en retard"),
  very_late: l("Very late", "Très en retard"),
};

// What gets stars, in the order it is asked.
export const STARS = ["attitude", "direction", "preparation", "overall"] as const;
export type StarKey = (typeof STARS)[number];

export const STAR_LABEL: Record<StarKey, L> = {
  attitude: l("Attitude", "Attitude"),
  direction: l("At ease on camera", "À l'aise à la caméra"),
  preparation: l("Preparation", "Préparation"),
  overall: l("Overall", "En tout"),
};

// What a number of stars means, said under them.
export const STAR_WORD: L[] = [l("Very poor", "Très décevant"), l("Poor", "Décevant"), l("OK", "Correct"), l("Very good", "Très bien"), l("Excellent", "Excellent")];

export const isStar = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// A shoot with no end planned takes two hours; its rating is asked for two weeks.
export const endOf = (startsAt: string, endsAt: string | null) => (endsAt ? Date.parse(endsAt) : Date.parse(startsAt) + 2 * HOUR);
export const ASK_FOR = 14 * DAY;
// "Later" brings the question back the next time they come, not the same day.
export const LATER = 20 * HOUR;

export type ToRate = { videographerId: string; name: string; startsAt: string; endsAt: number; titles: string[] };

export const shootKey = (s: { videographerId: string; startsAt: string }) => `${s.videographerId}|${Date.parse(s.startsAt)}`;

// The shoots to ask about: over (or over within a day: the open page waits for the end), not
// answered yet, no older than two weeks. The videos filmed at the same time with the same
// videographer are one shoot. The latest shoot first.
export function shootsToRate(
  shoots: { startsAt: string; endsAt: string | null; videographerId: string | null; name: string; title: string }[],
  answered: { videographerId: string; startsAt: string }[],
  now: number,
): ToRate[] {
  const known = new Set(answered.map(shootKey));
  const groups = new Map<string, ToRate>();
  for (const s of shoots) {
    if (!s.videographerId) continue;
    const key = shootKey({ videographerId: s.videographerId, startsAt: s.startsAt });
    const end = endOf(s.startsAt, s.endsAt);
    if (known.has(key) || end < now - ASK_FOR || end > now + DAY) continue;
    const group = groups.get(key);
    if (group) {
      group.titles.push(s.title);
      group.endsAt = Math.max(group.endsAt, end);
    } else groups.set(key, { videographerId: s.videographerId, name: s.name, startsAt: s.startsAt, endsAt: end, titles: [s.title] });
  }
  return [...groups.values()].sort((a, b) => b.endsAt - a.endsAt);
}

export type Rating = {
  held: boolean;
  arrival: Arrival | null;
  attitude: number | null;
  direction: number | null;
  preparation: number | null;
  overall: number | null;
};

export type Summary = { count: number; overall: number; onTime: number; stars: Record<StarKey, number> };

// A videographer's averages, over the shoots that took place.
export function summarize(ratings: Rating[]): Summary | null {
  const held = ratings.filter((r) => r.held && r.overall !== null);
  if (!held.length) return null;
  const mean = (key: StarKey) => held.reduce((n, r) => n + (r[key] ?? 0), 0) / held.length;
  return {
    count: held.length,
    overall: mean("overall"),
    onTime: held.filter((r) => r.arrival === "on_time").length / held.length,
    stars: { attitude: mean("attitude"), direction: mean("direction"), preparation: mean("preparation"), overall: mean("overall") },
  };
}

// "4,8" in French, "4.8" in English; a whole number stays whole.
export const starNumber = (n: number, fr: boolean) => n.toLocaleString(fr ? "fr-CA" : "en-CA", { maximumFractionDigits: 1 });

// What the managers read when a client answers.
export function ratingNotice(fr: boolean, facts: { client: string; videographer: string; when: string; rating: Rating; comment: string | null }): { title: string; body: string } {
  const { client, videographer, when, rating, comment } = facts;
  if (!rating.held) {
    return fr
      ? { title: `Tournage non fait, selon ${client}`, body: `Avec ${videographer}, ${when}.` }
      : { title: `${client} says the shoot didn't happen`, body: `With ${videographer}, ${when}.` };
  }
  const arrival = rating.arrival ? ARRIVAL_LABEL[rating.arrival][fr ? "fr" : "en"] : "";
  return {
    title: fr ? `${client} a noté ${videographer} : ${rating.overall}/5` : `${client} rated ${videographer}: ${rating.overall}/5`,
    body: `${arrival}. ${when}.${comment ? ` «\u00a0${comment}\u00a0»` : ""}`.slice(0, 500),
  };
}
