// Turning stored days and posts into what the screens show: totals for a period and the one
// before, daily series, and how each format and time slot does. Pure: the server computes, the
// charts draw.

import { l } from "@/lib/i18n";
import { addDays, daysEnding, partsIn } from "./time";
import type { AccountRow, DayMetrics, DayRow, MetricKey, PostKind, PostRow } from "./types";

export type DayIndex = Map<string, Map<string, DayMetrics>>;

// account id -> day -> numbers.
export function indexDays(rows: DayRow[]): DayIndex {
  const index: DayIndex = new Map();
  for (const row of rows) {
    let days = index.get(row.account_id);
    if (!days) index.set(row.account_id, (days = new Map()));
    days.set(row.day, row.metrics ?? {});
  }
  return index;
}

// A number for each day, summed over the pages given. Null: no page had it that day (a missing
// day isn't a zero).
export function series(index: DayIndex, accountIds: string[], metric: MetricKey, days: string[]): (number | null)[] {
  return days.map((day) => {
    let sum: number | null = null;
    for (const id of accountIds) {
      const v = index.get(id)?.get(day)?.[metric];
      if (typeof v === "number") sum = (sum ?? 0) + v;
    }
    return sum;
  });
}

// The same, without the last days that some of the pages don't have yet: their numbers come a day
// or two late, and a sum of the others alone would read as a fall.
export function settledSeries(index: DayIndex, accountIds: string[], metric: MetricKey, days: string[]): (number | null)[] {
  const values = series(index, accountIds, metric, days);
  const there = (id: string, day: string) => typeof index.get(id)?.get(day)?.[metric] === "number";
  const counted = accountIds.filter((id) => days.some((day) => there(id, day)));
  for (let i = days.length - 1; i >= Math.max(0, days.length - LATE_DAYS); i--) {
    if (counted.every((id) => there(id, days[i]))) break;
    values[i] = null;
  }
  return values;
}
const LATE_DAYS = 4;

export const sumOf = (values: (number | null)[]) => values.reduce<number>((t, v) => t + (v ?? 0), 0);
export const has = (values: (number | null)[]) => values.some((v) => v !== null);
// The share of days that have a number.
export const coverage = (values: (number | null)[]) => (values.length ? values.filter((v) => v !== null).length / values.length : 0);

// Followers of one page, day by day: the last count known on or before each day.
export function followerSeries(index: DayIndex, accountId: string, days: string[]): (number | null)[] {
  const mine = index.get(accountId);
  if (!mine) return days.map(() => null);
  const known = [...mine].filter(([, m]) => typeof m.followers === "number").sort(([a], [b]) => a.localeCompare(b));
  let k = 0;
  let last: number | null = null;
  return days.map((day) => {
    while (k < known.length && known[k][0] <= day) last = known[k++][1].followers!;
    return last;
  });
}

// The periods a screen compares: the last `n` full days and the `n` before them.
export function periods(end: string, n: number) {
  const now = daysEnding(end, n);
  const before = daysEnding(addDays(end, -n), n);
  return { now, before };
}

// Change between two totals, as a fraction (0.12 = up 12%). Null when there is nothing to
// compare with.
export function change(now: number, before: number | null) {
  if (before === null || before <= 0) return null;
  return (now - before) / before;
}

export type Total = { now: number; before: number | null; change: number | null; series: (number | null)[] };

// A metric over the period for some pages. `before` is only given when the earlier period is
// mostly there: half a period compared with a full one would look like growth.
export function total(index: DayIndex, accountIds: string[], metric: MetricKey, endDay: string, n: number): Total {
  // Several pages: each over its own last days, since one's numbers can come later than another's.
  if (accountIds.length > 1) {
    const each = accountIds.map((id) => total(index, [id], metric, endDay, n)).filter((x) => has(x.series));
    if (each.length !== 1) {
      const now = each.reduce((sum, x) => sum + x.now, 0);
      const before = each.length && each.every((x) => x.before !== null) ? each.reduce((sum, x) => sum + x.before!, 0) : null;
      return { now, before, change: change(now, before), series: settledSeries(index, accountIds, metric, periods(endDay, n).now) };
    }
    return each[0];
  }
  // Some numbers arrive two or three days late (Google Search, Instagram): the period then ends
  // on the last day that has them, so a late day never reads as a drop.
  let end = endDay;
  for (let back = 0; back <= LATE_DAYS; back++) {
    const day = addDays(endDay, -back);
    if (accountIds.some((id) => typeof index.get(id)?.get(day)?.[metric] === "number")) {
      end = day;
      break;
    }
  }
  const p = periods(end, n);
  const now = series(index, accountIds, metric, p.now);
  const earlier = series(index, accountIds, metric, p.before);
  const before = coverage(earlier) >= 0.8 && coverage(now) >= 0.5 ? sumOf(earlier) : null;
  return { now: sumOf(now), before, change: change(sumOf(now), before), series: now };
}

// Followers at the end of the period and at its start, over several pages.
export function followersTotal(index: DayIndex, accounts: AccountRow[], end: string, n: number) {
  const days = daysEnding(end, n + 1);
  let now = 0;
  let start = 0;
  let known = 0;
  let comparable = true;
  const line = days.slice(1).map(() => 0);
  let lined = 0;
  for (const a of accounts) {
    const s = followerSeries(index, a.id, days);
    const last = s.at(-1) ?? a.followers;
    if (last == null) continue;
    known++;
    now += last;
    if (s[0] == null) comparable = false;
    else start += s[0];
    // The curve only holds pages whose history covers the period.
    if (s.slice(1).every((v) => v !== null)) {
      s.slice(1).forEach((v, i) => (line[i] += v!));
      lined++;
    }
  }
  return { now, gained: comparable && known ? now - start : null, change: comparable && known ? change(now, start) : null, known, series: lined === known && known ? line : null };
}

// ---------------------------------------------------------------- posts

// The number a post is judged by: views where the platform counts them, else reach, else
// interactions.
export const score = (p: PostRow) => p.metrics.views ?? p.metrics.reach ?? p.metrics.interactions ?? 0;
export const engagement = (p: PostRow) => {
  const base = p.metrics.views ?? p.metrics.reach ?? 0;
  return base > 0 ? (p.metrics.interactions ?? 0) / base : null;
};

export function median(values: number[]) {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
export const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

export type Placed = PostRow & { day: string; weekday: number; hour: number };

// Posts with the day, weekday and hour they went out, in the page's own time.
export function place(posts: PostRow[], zones: Map<string, string>): Placed[] {
  return posts.map((p) => {
    const at = partsIn(p.posted_at, zones.get(p.account_id) ?? "UTC");
    return { ...p, day: at.day, weekday: at.weekday, hour: at.hour };
  });
}

export const within = (posts: Placed[], days: string[]) => {
  const from = days[0];
  const to = days.at(-1)!;
  return posts.filter((p) => p.day >= from && p.day <= to);
};

export type FormatStat = { kind: PostKind; count: number; views: number; interactions: number; saves: number; rate: number | null };

// How each format does: the typical (median) views of a post, so one viral post doesn't decide.
export function formats(posts: Placed[]): FormatStat[] {
  const groups = new Map<PostKind, Placed[]>();
  for (const p of posts) groups.set(p.kind, [...(groups.get(p.kind) ?? []), p]);
  return [...groups]
    .map(([kind, list]) => {
      const rates = list.map(engagement).filter((r): r is number => r !== null);
      return { kind, count: list.length, views: median(list.map(score)), interactions: median(list.map((p) => p.metrics.interactions ?? 0)), saves: mean(list.map((p) => p.metrics.saves ?? 0)), rate: rates.length ? median(rates) : null };
    })
    .sort((a, b) => b.views - a.views);
}

// The parts of the day a post can go out in.
export const DAYPARTS = [
  { key: "morning", label: l("Morning", "Matin"), when: l("in the morning", "le matin"), range: l("6 to 11 am", "de 6 h à 11 h"), from: 6, to: 11, at: 8 },
  { key: "midday", label: l("Midday", "Midi"), when: l("at midday", "le midi"), range: l("11 am to 2 pm", "de 11 h à 14 h"), from: 11, to: 14, at: 12 },
  { key: "afternoon", label: l("Afternoon", "Après-midi"), when: l("in the afternoon", "l'après-midi"), range: l("2 to 5 pm", "de 14 h à 17 h"), from: 14, to: 17, at: 15 },
  { key: "evening", label: l("Evening", "Soir"), when: l("in the evening", "le soir"), range: l("5 to 9 pm", "de 17 h à 21 h"), from: 17, to: 21, at: 18 },
  { key: "night", label: l("Night", "Nuit"), when: l("at night", "la nuit"), range: l("after 9 pm", "après 21 h"), from: 21, to: 30, at: 21 },
] as const;
export type Daypart = (typeof DAYPARTS)[number];
export const daypartOf = (hour: number): Daypart => DAYPARTS.find((d) => (hour < 6 ? d.key === "night" : hour >= d.from && hour < d.to)) ?? DAYPARTS[4];

export type SlotStat = { count: number; lift: number };

// How posts do by weekday and by part of the day, against the page's usual post (1 = usual).
export function timing(posts: Placed[]) {
  const usual = median(posts.map(score)) || 1;
  const stat = (list: Placed[]): SlotStat => ({ count: list.length, lift: list.length ? median(list.map(score)) / usual : 0 });
  const weekdays = Array.from({ length: 7 }, (_, w) => stat(posts.filter((p) => p.weekday === w)));
  const dayparts = DAYPARTS.map((d) => ({ part: d, ...stat(posts.filter((p) => daypartOf(p.hour).key === d.key)) }));
  // Weekday by part of the day, for the grid: how many posts and how they did.
  const grid = Array.from({ length: 7 }, (_, w) => DAYPARTS.map((d) => stat(posts.filter((p) => p.weekday === w && daypartOf(p.hour).key === d.key))));
  return { usual, weekdays, dayparts, grid };
}

// Posts per week over the weeks ending on `end`, oldest first.
export function perWeek(posts: Placed[], end: string, weeks: number) {
  return Array.from({ length: weeks }, (_, i) => {
    const to = addDays(end, -7 * (weeks - 1 - i));
    const from = addDays(to, -6);
    const list = posts.filter((p) => p.day >= from && p.day <= to);
    return { from, to, count: list.length, views: list.reduce((t, p) => t + score(p), 0) };
  });
}
