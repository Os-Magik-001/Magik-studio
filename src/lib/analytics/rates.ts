import { median } from "./compute";
import type { PostMetrics } from "./types";

// What a post's reach depends on, in the order Instagram gives for its reels: how many leave at
// once, then each reaction out of the people who saw it.
export const RATES = ["skip_rate", "shares", "likes", "saves", "reposts", "comments"] as const;
export type RateKey = (typeof RATES)[number];

const seen = (m: PostMetrics) => m.reach ?? m.views;

export function rateOf(m: PostMetrics, key: RateKey): number | null {
  if (key === "skip_rate") return m.skip_rate ?? null;
  const base = seen(m);
  return m[key] !== undefined && base ? m[key]! / base : null;
}

// The same over several posts: all their reactions out of all the people who saw them.
export function rateOver(posts: PostMetrics[], key: RateKey): number | null {
  if (key === "skip_rate") {
    const known = posts.flatMap((m) => (m.skip_rate === undefined ? [] : [m.skip_rate]));
    return known.length ? median(known) : null;
  }
  const counted = posts.filter((m) => m[key] !== undefined && seen(m));
  const base = counted.reduce((s, m) => s + seen(m)!, 0);
  return base > 0 ? counted.reduce((s, m) => s + m[key]!, 0) / base : null;
}

export type Standing3 = "higher" | "lower" | "usual";
// Where a rate stands against the usual one; and whether that is the good way (leaving at once is
// the one that should be low).
export function against(key: RateKey, value: number, usual: number | null): { state: Standing3 | null; good: boolean } {
  if (usual === null) return { state: null, good: false };
  const far = usual === 0 ? (value > 0 ? 1 : 0) : (value - usual) / usual;
  const state = Math.abs(far) < 0.08 ? "usual" : far > 0 ? "higher" : "lower";
  return { state, good: state === (key === "skip_rate" ? "lower" : "higher") };
}
