// The report's sentences and figures, in the person's language. Shared by the report and its
// panel on the desktop.

import { localeOf, type Lang, type T } from "@/lib/i18n";
import { numbers } from "@/lib/analytics/format";
import type { HeadlineKey } from "@/lib/analytics/headline";
import { shortDay } from "@/lib/analytics/time";
import type { Report } from "./data";
import type { Goal } from "./goals";
import { monthWord, shiftMonth } from "./month";

export function money(value: number | null, currency: string | null, lang: Lang) {
  if (value === null) return "–";
  try {
    return new Intl.NumberFormat(localeOf(lang), { style: "currency", currency: currency || "CAD", currencyDisplay: "narrowSymbol", maximumFractionDigits: value >= 100 ? 0 : 2 }).format(value);
  } catch {
    return value.toFixed(2);
  }
}

export function wait(minutes: number, t: T) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  if (m < 48 * 60) return `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`;
  return t(`${Math.round(m / 1440)} days`, `${Math.round(m / 1440)} jours`);
}

// "Dec 1 to 22, against the same days of November."
export function spanLine(r: Report, t: T) {
  const { month } = r;
  const before = monthWord(month.before.key, t.lang);
  const of = t.lang === "fr" && /^[aeiouyéèêâî]/i.test(before) ? `d'${before}` : `de ${before}`;
  if (month.running) return t(`${shortDay(month.from, "en")} to ${Number(month.to.slice(8))}, against the same days of ${before}`, `Du 1er au ${Number(month.to.slice(8))}, comparé aux mêmes jours ${of}`);
  return t(`The whole month, against ${before}`, `Le mois complet, comparé à ${before}`);
}

// What went up and what went down, in one line. Small moves (under 5%) aren't said.
export function verdict(r: Report, t: T): { up: string[]; down: string[] } {
  const up: string[] = [];
  const down: string[] = [];
  const say = (change: number | null | undefined, name: string, good = true) => {
    if (change == null || Math.abs(change) < 0.05) return;
    (change > 0 === good ? up : down).push(name);
  };
  say(r.leads?.change, t("leads", "leads"));
  say(r.ads?.perLeadChange, t("cost per lead", "coût par lead"), false);
  const of = (key: HeadlineKey) => r.headlines.find((h) => h.key === key);
  say(of("views")?.change, t("views", "vues"));
  say(of("interactions")?.change, t("interactions", "interactions"));
  const f = of("followers")?.gained;
  if (f) (f > 0 ? up : down).push(t("followers", "abonnés"));
  return { up, down };
}

// `unit`, `at` and `next` say what each figure is ("13 leads in December, at this pace"): a
// number beside a month alone reads as a date.
export type GoalCard = { id: Goal["kind"]; label: string; unit: string; from: string; at: string; to: string; next: string; how: string };
export function goalCards(r: Report, t: T): GoalCard[] {
  const { full } = numbers(t.lang);
  const month = t(`in ${monthWord(r.month.key, "en")}`, `en ${monthWord(r.month.key, "fr")}`);
  const next = t(`in ${nextMonthWord(r, "en")}`, `en ${nextMonthWord(r, "fr")}`);
  const at = r.month.running ? t(`${month}, at this pace`, `${month}, à ce rythme`) : month;
  return r.goals.map((g) => {
    if (g.kind === "leads") return { id: g.kind, label: t("Leads", "Leads"), unit: "leads", from: full(g.now), at, to: full(g.goal), next, how: t(`Same budget, half of it on “${g.ad}”, your cheapest ad per lead.`, `Même budget, dont la moitié sur « ${g.ad} », votre pub la moins chère par lead.`) };
    if (g.kind === "call") return { id: g.kind, label: t("First call", "Premier appel"), unit: "", from: wait(g.now, t), at: month, to: `${g.goal} min`, next, how: t("Call each new lead as soon as the banner shows.", "Appelez chaque nouveau lead dès que la bannière s'affiche.") };
    return { id: g.kind, label: r.postsOn ? t(`${r.postsOn} posts`, `Publications ${r.postsOn}`) : t("Posts", "Publications"), unit: t("posts", "publications"), from: full(g.now), at, to: full(g.goal), next, how: t(`${g.week} a week, on your best days.`, `${g.week} par semaine, vos meilleurs jours.`) };
  });
}

export const nextMonthWord = (r: Report, lang: Lang) => monthWord(shiftMonth(r.month.key, 1), lang);
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
