import { addDays, dayIn, instantAt, weekdayOf } from "../analytics/time.ts";

// The rules of trial reels that need nothing but their inputs: the hours of the automatic mode,
// what a caption may hold, where a trial stands, and which start did better.

export const HOUR = 3_600_000;
// How long Instagram shows a trial to strangers before it is decided.
export const TRIAL_HOURS = 72;
// Numbers of less than a day say nothing.
export const TELLS_AFTER = 24;
// How far ahead the automatic mode plans.
export const AHEAD_DAYS = 7;

export type Plan = { days: number[]; post_time: string };

// The hours a plan falls on over the next days, in the account's own time zone, soonest first.
export function hoursOf(plan: Plan, zone: string, now: number, days = AHEAD_DAYS): string[] {
  const [hour, minute] = plan.post_time.split(":").map(Number);
  const first = dayIn(now, zone);
  return Array.from({ length: days + 1 }, (_, i) => addDays(first, i))
    .filter((day) => plan.days.includes(weekdayOf(day)))
    .map((day) => instantAt(day, hour, minute, zone))
    .filter((at) => Date.parse(at) > now + 15 * 60_000 && Date.parse(at) <= now + days * 24 * HOUR);
}

// ---------------------------------------------------------------- captions

export const CAPTION_MAX = 2200;
const count = (text: string, re: RegExp) => text.match(re)?.length ?? 0;
export const captionFits = (text: string) => text.length <= CAPTION_MAX && count(text, /(^|[^\p{L}\p{N}_])#[\p{L}\p{N}_]+/gu) <= 30 && count(text, /(^|[^\p{L}\p{N}_.])@[\p{L}\p{N}_.]+/gu) <= 20;

type Beat = { on_screen?: string; voice?: string };
const said = (voice: string) => voice.replace(/^[\p{Lu}][\p{L}' -]{0,24}\s?:\s*/u, "");
const clean = (text: string) => text.replace(/["“”«»]/g, "").replace(/\s+/g, " ").trim();

// A first caption, from the script's opening line: people change it, or leave it.
export function captionFrom(beats: Beat[], title: string): string {
  for (const beat of beats.slice(0, 3)) {
    for (const line of [beat.on_screen, said(beat.voice ?? "")]) {
      const text = clean(line ?? "");
      if (text.length >= 12 && text.length <= 200) return text;
    }
  }
  return clean(title);
}

// ---------------------------------------------------------------- where it stands

export type Stage = "planned" | "sending" | "running" | "done" | "failed" | "skipped";
export function stageOf(t: { status: string; posted_at: string | null; shared_at: string | null }, now: number): Stage {
  if (t.status !== "posted") return t.status as Stage;
  return !t.shared_at && t.posted_at && now - Date.parse(t.posted_at) < TRIAL_HOURS * HOUR ? "running" : "done";
}

// When the numbers are read again: every three hours while it is a trial, once a day for a month.
export function numbersDue(postedAt: string, readAt: string | null, now: number): boolean {
  const age = now - Date.parse(postedAt);
  const since = readAt ? now - Date.parse(readAt) : Infinity;
  if (age < HOUR || age > 31 * 24 * HOUR) return false;
  return since >= (age < (TRIAL_HOURS + 4) * HOUR ? 2.8 : 23) * HOUR;
}

// ---------------------------------------------------------------- comparing

export type Point = { h: number; v: number };
export const asHistory = (raw: unknown): Point[] =>
  Array.isArray(raw) ? (raw as Point[]).filter((p) => p && typeof p.h === "number" && typeof p.v === "number").sort((a, b) => a.h - b.h) : [];

// One more reading. Two within half an hour count as one, and a long life stays short to store.
export function grown(history: Point[], h: number, v: number): Point[] {
  const at = Math.round(h * 10) / 10;
  return [...history.filter((p) => at - p.h >= 0.5), { h: at, v }].slice(-90);
}

// The views a reel had at that age, on the line between the readings around it.
export function viewsAt(history: Point[], h: number): number {
  let before: Point = { h: 0, v: 0 };
  for (const p of history) {
    if (p.h >= h) return p.h === before.h ? p.v : Math.round(before.v + ((p.v - before.v) * (h - before.h)) / (p.h - before.h));
    before = p;
  }
  return before.v;
}

// Which one did better: at the same age, once each has had a day, and only when the gap is clear.
export type Verdict = { state: "early"; hours: number } | { state: "close"; hours: number } | { state: "winner"; id: string; hours: number; times: number };
export function compare(tried: { id: string; history: Point[] }[]): Verdict | null {
  if (tried.length < 2) return null;
  const hours = Math.min(...tried.map((t) => t.history.at(-1)?.h ?? 0));
  if (hours < TELLS_AFTER) return { state: "early", hours };
  const ranked = tried.map((t) => ({ id: t.id, v: viewsAt(t.history, hours) })).sort((a, b) => b.v - a.v);
  const times = ranked[1].v ? ranked[0].v / ranked[1].v : ranked[0].v ? 99 : 1;
  // A handful of views is luck.
  return times >= 1.2 && ranked[0].v >= 50 ? { state: "winner", id: ranked[0].id, hours, times } : { state: "close", hours };
}
