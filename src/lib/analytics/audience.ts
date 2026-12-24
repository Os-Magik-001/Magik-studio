import type { T } from "@/lib/i18n";
import { SURFACES, VIEWERS, type AgeRow, type LabelRow, type Period } from "./types";

// A page's lists (who follows it, who saw its posts and on what) as shares, ready to draw.

type Lists = Record<string, unknown[]> | undefined;
export type Share = { label: string; share: number; second?: boolean };

const rowsOf = <R,>(lists: Lists, key: string) => (lists?.[key] ?? []) as R[];

function shares(rows: LabelRow[], names: Record<string, { en: string; fr: string }>, t: T): Share[] {
  const sum = rows.reduce((s, r) => s + r.value, 0);
  return sum > 0 ? rows.filter((r) => names[r.label]).map((r) => ({ label: t(names[r.label]), share: r.value / sum })) : [];
}

// Followers and the others among the people reached over a period.
export function viewersOf(lists: Lists, days: Period, t: T): Share[] {
  const found = shares(rowsOf<LabelRow>(lists, `viewers:${days}`), VIEWERS, t);
  const mine = t(VIEWERS.followers);
  return found.sort((a, b) => Number(b.label === mine) - Number(a.label === mine)).map((r) => ({ ...r, second: r.label !== mine }));
}

// What the views of a period were made on: reels, posts, stories...
export const surfacesOf = (lists: Lists, days: Period, t: T): Share[] => shares(rowsOf<LabelRow>(lists, `surfaces:${days}`), SURFACES, t);

// The followers by age, country, city and gender. `of`: the page's followers, when its lists only
// name the largest places.
export function audienceGroups(lists: Lists, t: T, of?: number | null): { key: string; label: string; rows: Share[] }[] {
  const ages = rowsOf<AgeRow>(lists, "ages");
  const everyone = ages.reduce((s, r) => s + r.women + r.men + r.other, 0);
  const places = (key: string) => {
    const rows = rowsOf<LabelRow>(lists, key);
    const sum = rows.reduce((s, r) => s + r.value, 0);
    const base = Math.max(of ?? 0, sum);
    return base > 0 ? rows.slice(0, 7).map((r) => ({ label: r.label, share: r.value / base })) : [];
  };
  const women = ages.reduce((s, r) => s + r.women, 0);
  const men = ages.reduce((s, r) => s + r.men, 0);
  const other = everyone - women - men;
  return [
    { key: "age", label: t("Age", "Âge"), rows: everyone > 0 ? ages.map((r) => ({ label: r.label, share: (r.women + r.men + r.other) / everyone })) : [] },
    { key: "country", label: t("Country", "Pays"), rows: places("countries") },
    { key: "city", label: t("City", "Ville"), rows: places("cities") },
    {
      key: "gender",
      label: t("Gender", "Genre"),
      rows:
        everyone > 0
          ? [
              { label: t("Women", "Femmes"), share: women / everyone, second: true },
              { label: t("Men", "Hommes"), share: men / everyone },
              ...(other / everyone >= 0.005 ? [{ label: t("Not said", "Non précisé"), share: other / everyone }] : []),
            ].sort((a, b) => b.share - a.share)
          : [],
    },
  ].filter((g) => g.rows.length);
}
