import type { TileData, TrendLine } from "@/components/analytics/sheet";
import { coverage, periods, series, type DayIndex } from "./compute";
import { numbers } from "./format";
import { headlines, type Headline, type HeadlineKey } from "./headline";
import type { AccountRow } from "./types";
import { l, type L, type T } from "@/lib/i18n";

// The top of the statistics, for the app and the desktop alike: the grey tiles, then a curve for
// each number, this period against the one before.

const NAME: Record<HeadlineKey, L> = {
  views: l("Views", "Vues"),
  reach: l("Viewers per day", "Spectateurs / jour"),
  interactions: l("Interactions", "Interactions"),
  followers: l("Followers", "Abonnés"),
  profile_visits: l("Profile visits", "Visites du profil"),
  link_clicks: l("Link taps", "Clics sur les liens"),
};
const DRAWN: HeadlineKey[] = ["views", "reach", "interactions", "followers"];

export type Summary = { heads: Headline[]; tiles: TileData[]; trends: TrendLine[] };

export function summary(index: DayIndex, accounts: AccountRow[], end: string, days: number, keys: HeadlineKey[], t: T): Summary {
  const { compact } = numbers(t.lang);
  const ids = accounts.map((a) => a.id);
  const p = periods(end, days);
  const heads = headlines(index, accounts, end, days, keys, false);
  return {
    heads,
    tiles: heads.map((h) => ({ label: t(NAME[h.key]), value: h.value === null ? "·" : compact(h.value), change: h.change, gained: h.gained })),
    trends: heads
      .filter((h) => DRAWN.includes(h.key) && h.lines.length)
      .map((h) => {
        // Followers are a level: what matters is where it goes, not the month before.
        const before = h.key === "followers" ? [] : series(index, ids, h.key as "views", p.before);
        return {
          key: h.key,
          label: h.key === "reach" ? t("Viewers", "Spectateurs") : h.form === "net" ? t("New followers", "Nouveaux abonnés") : t(NAME[h.key]),
          main: h.lines[0].values,
          level: h.form === "level",
          ...(coverage(before) >= 0.8 ? { usual: before } : {}),
        };
      }),
  };
}
