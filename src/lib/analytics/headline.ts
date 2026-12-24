// The headline numbers of a set of social pages over a period, with their curves: what Analytics'
// Overview and the studio's desktop both open on.

import { l, type L } from "@/lib/i18n";
import { coverage, followersTotal, has, periods, series, settledSeries, sumOf, total, type DayIndex } from "./compute";
import type { Tone } from "./tones";
import type { AccountRow, MetricKey } from "./types";

export type HeadlineKey = "views" | "reach" | "interactions" | "followers" | "profile_visits" | "link_clicks";

export const HEADLINE: Record<HeadlineKey, { label: L; tone: Tone; hint?: L }> = {
  views: { label: l("Views", "Vues"), tone: "blue" },
  // Reach counts people once a day: adding the days up would count the same person again.
  reach: { label: l("Reach per day", "Portée / jour"), tone: "violet", hint: l("People who saw the pages on a usual day", "Personnes qui ont vu les pages un jour habituel") },
  interactions: { label: l("Interactions", "Interactions"), tone: "pink", hint: l("Likes, comments, shares, saves", "J'aime, commentaires, partages, enregistrements") },
  followers: { label: l("Followers", "Abonnés"), tone: "aqua" },
  profile_visits: { label: l("Profile visits", "Visites du profil"), tone: "orange" },
  link_clicks: { label: l("Link taps", "Clics sur les liens"), tone: "yellow" },
};

export type Headline = {
  key: HeadlineKey;
  value: number | null;
  change: number | null;
  // Followers only: how many came (or left) over the period.
  gained: number | null;
  form: "line" | "level" | "net";
  // A curve per page, or one for all of them (`page` null).
  lines: { page: string | null; values: (number | null)[] }[];
};

// Whether there is anything to show: pages just connected, or ones that never gave a number, have none.
export const hasNumbers = (list: Headline[]) => list.some((h) => h.value !== null || h.gained !== null || h.lines.some((line) => has(line.values)));

// `apart`: a curve per page; else one for all. Numbers no page gives are left out.
export function headlines(index: DayIndex, accounts: AccountRow[], end: string, days: number, keys: HeadlineKey[], apart: boolean): Headline[] {
  const ids = accounts.map((a) => a.id);
  const now = periods(end, days).now;
  const flow = (metric: MetricKey) =>
    (apart && accounts.length > 1 ? accounts.map((a) => ({ page: a.id as string | null, values: series(index, [a.id], metric, now) })) : [{ page: null, values: settledSeries(index, ids, metric, now) }]).filter((s) => has(s.values));
  return keys.flatMap((key): Headline[] => {
    if (key === "followers") {
      const f = followersTotal(index, accounts, end, days);
      if (!f.known) return [];
      const net = series(index, ids, "follows", now);
      const gained = f.gained ?? (coverage(net) >= 0.5 ? sumOf(net) : null);
      const form = f.series ? "level" : "net";
      return [{ key, value: f.now, change: null, gained, form, lines: [{ page: null, values: f.series ?? net }] }];
    }
    const sum = total(index, ids, key, end, days);
    const lines = flow(key);
    if (!lines.length) return key === "views" ? [{ key, value: null, change: null, gained: null, form: "line", lines }] : [];
    const counted = sum.series.filter((v) => v !== null).length;
    return [{ key, value: key === "reach" ? (counted ? sumOf(sum.series) / counted : null) : sum.now, change: sum.change, gained: null, form: "line", lines }];
  });
}
