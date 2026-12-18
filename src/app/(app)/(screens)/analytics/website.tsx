import { Badge } from "@/components/ui";
import { ChartCard, LineChart } from "@/components/analytics/charts";
import { Clock, FileText, Flag, Globe, Hourglass, MousePointerClick, Navigation, Search as SearchIcon, Smartphone, Target, Trophy, Users, Eye } from "lucide-react";
import { BarList, NumberTable, PageName, Panel, SplitBar, StatTile } from "@/components/analytics/figures";
import { change, periods, series, total } from "@/lib/analytics/compute";
import { numbers } from "@/lib/analytics/format";
import { shortDay } from "@/lib/analytics/time";
import { KIND, type AccountRow, type LabelRow, type PageRow, type QueryRow, type SourceRow } from "@/lib/analytics/types";
import { l, type L } from "@/lib/i18n";
import { versus, type Ctx } from "./view";

type Totals = { sessions: number; users: number; new_users: number; pageviews: number; engaged_sessions: number; conversions: number; seconds: number };

// Where visits come from, each source keeping its colour whatever its rank.
const CHANNEL: Record<string, string> = {
  "Organic Search": "#3987e5",
  "Organic Social": "#d95926",
  Direct: "#199e70",
  Referral: "#c98500",
  Email: "#d55181",
  "Paid Social": "#0ca30c",
  "Paid Search": "#9085e9",
  "Organic Video": "#e66767",
};
const DEVICE: Record<string, string> = { mobile: "#3987e5", desktop: "#d95926", tablet: "#199e70" };
const DEVICE_NAME: Record<string, L> = { mobile: l("Mobile", "Mobile"), desktop: l("Desktop", "Ordinateur"), tablet: l("Tablet", "Tablette") };
const GREY = "rgba(255,255,255,0.3)";
const titled = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);

// The website (Google Analytics) and how the site shows in Google Search (Search Console).
export function Website({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const sites = ctx.board.active.filter((a) => a.kind === "website");
  const searches = ctx.board.active.filter((a) => a.kind === "search");
  if (!sites.length && !searches.length) {
    return (
      <Panel icon={<Globe />} tone="aqua" title={t("Website", "Site web")}>
        <p className="py-8 text-center text-[13px] text-muted">{t("Connect Google to see this.", "Connectez Google pour voir ceci.")}</p>
      </Panel>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      {sites.map((a) => (
        <Site key={a.id} ctx={ctx} a={a} />
      ))}
      {searches.map((a) => (
        <Search key={a.id} ctx={ctx} a={a} />
      ))}
    </div>
  );
}

function Heading({ a, note, name }: { a: AccountRow; note?: string; name: string }) {
  return (
    <div>
      <h2 className="flex items-center gap-2 text-[16px] font-semibold text-ink">
        <PageName kind={a.kind} name={`${name} · ${a.name}`} />
      </h2>
      {note && <p className="mt-0.5 text-[12.5px] text-muted">{note}</p>}
    </div>
  );
}

function Site({ ctx, a }: { ctx: Ctx; a: AccountRow }) {
  const { board, days, t } = ctx;
  const { compact, duration, full, pct } = numbers(t.lang);
  const { index, end } = board;
  const lists = board.numbers.lists[a.id] ?? {};
  const p = periods(end, days);
  const vs = versus(days, t);
  const visits = total(index, [a.id], "sessions", end, days);
  const totals = (lists[`totals:${days}`]?.[0] ?? null) as (Totals & { before?: Totals }) | null;
  const now: Totals = totals ?? { sessions: visits.now, users: total(index, [a.id], "users", end, days).now, new_users: 0, pageviews: total(index, [a.id], "pageviews", end, days).now, engaged_sessions: total(index, [a.id], "engaged_sessions", end, days).now, conversions: total(index, [a.id], "conversions", end, days).now, seconds: 0 };
  const was = totals?.before && totals.before.sessions > 0 ? totals.before : null;
  const rate = (x: Totals) => (x.sessions ? x.engaged_sessions / x.sessions : 0);

  const sums: Record<string, number> = {};
  for (const day of p.now) for (const [name, n] of Object.entries(index.get(a.id)?.get(day)?.channels ?? {})) sums[name] = (sums[name] ?? 0) + n;
  const ranked = Object.entries(sums).sort(([, x], [, y]) => y - x);
  const named = ranked.filter(([name]) => CHANNEL[name]).slice(0, 6);
  const rest = ranked.filter(([name]) => !named.some(([n]) => n === name)).reduce((s, [, v]) => s + v, 0);
  const sources = (lists[`sources:${days}`] ?? []) as SourceRow[];
  const pages = (lists[`pages:${days}`] ?? []) as PageRow[];
  const devices = (lists[`devices:${days}`] ?? []) as LabelRow[];
  const countries = (lists[`countries:${days}`] ?? []) as LabelRow[];
  const labels = p.now.map((day) => shortDay(day, t.lang));
  const deviceName = (label: string) => {
    const known = DEVICE_NAME[label.toLowerCase()];
    return known ? t(known) : titled(label);
  };

  return (
    <section className="flex flex-col gap-5">
      <Heading a={a} name={t(KIND[a.kind].name)} />
      <div className="grid grid-cols-2 gap-3 @min-[52rem]:grid-cols-3 @min-[76rem]:grid-cols-5">
        <StatTile icon={<Globe />} tone="aqua" label={t("Visits", "Visites")} value={compact(now.sessions)} change={was ? change(now.sessions, was.sessions) : visits.change} versus={vs} spark={visits.series} />
        <StatTile icon={<Users />} tone="violet" label={t("Visitors", "Visiteurs")} value={compact(now.users)} change={was ? change(now.users, was.users) : null} versus={vs} />
        <StatTile icon={<Hourglass />} tone="blue" label={t("Visits that stayed", "Visites engagées")} value={now.sessions ? pct(rate(now), 0) : "·"} change={was ? change(rate(now), rate(was)) : null} versus={vs} />
        <StatTile icon={<Target />} tone="pink" label={t("Key actions", "Actions clés")} value={full(now.conversions)} change={was ? change(now.conversions, was.conversions) : null} versus={vs} hint={t("Bookings, forms", "Réservations, formulaires")} />
        <StatTile icon={<Clock />} tone="orange" label={t("Time per visit", "Temps par visite")} value={now.sessions && now.seconds ? duration(now.seconds / now.sessions) : "·"} change={was && was.seconds && now.seconds ? change(now.seconds / now.sessions, was.seconds / was.sessions) : null} versus={vs} />
      </div>

      <div className="grid gap-5 @min-[64rem]:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <ChartCard icon={<Globe />} tone="aqua" title={t("Visits per day", "Visites par jour")} table={{ head: [t("Day", "Jour"), t("Visits", "Visites")], rows: labels.map((day, i) => [day, visits.series[i] ?? "·"]) }}>
          <LineChart labels={labels} series={[{ name: t("Visits", "Visites"), color: KIND.website.color, values: series(index, [a.id], "sessions", p.now) }]} describe={t(`Website visits per day over the last ${days} days.`, `Visites du site par jour sur les ${days} derniers jours.`)} />
        </ChartCard>
        <Panel icon={<Navigation />} tone="blue" title={t("Where visits come from", "D'où viennent les visites")}>
          <SplitBar parts={[...named.map(([label, value]) => ({ label, value, color: CHANNEL[label] })), ...(rest > 0 ? [{ label: t("Other", "Autre"), value: rest, color: GREY }] : [])]} />
        </Panel>
      </div>

      <div className="grid gap-5 @min-[64rem]:grid-cols-2">
        <Panel icon={<MousePointerClick />} tone="violet" title={t("Top sources", "Sources principales")}>
          <NumberTable
            head={[{ label: t("Source", "Source") }, { label: t("Visits", "Visites") }, { label: t("Visitors", "Visiteurs") }, { label: t("Key actions", "Actions clés") }, { label: t("Rate", "Taux"), title: t("Key actions per 100 visits", "Actions clés pour 100 visites") }]}
            rows={sources.slice(0, 10).map((s) => ({ key: s.label, cells: [s.label, full(s.sessions), full(s.users), full(s.conversions), s.sessions ? pct(s.conversions / s.sessions, 1) : "·"] }))}
          />
        </Panel>
        <Panel icon={<FileText />} tone="orange" title={t("Most viewed pages", "Pages les plus vues")}>
          <NumberTable
            head={[{ label: t("Page", "Page") }, { label: t("Views", "Vues") }, { label: t("Visitors", "Visiteurs") }, { label: t("Time", "Temps"), title: t("Time on the page per visitor", "Temps sur la page par visiteur") }]}
            rows={pages.slice(0, 10).map((r) => ({ key: r.label, cells: [r.label, full(r.views), full(r.users), r.users ? duration(r.seconds / r.users) : "·"] }))}
          />
        </Panel>
      </div>

      <div className="grid gap-5 @min-[64rem]:grid-cols-2">
        <Panel icon={<Smartphone />} tone="pink" title={t("Phone or computer", "Téléphone ou ordinateur")}>
          <SplitBar parts={devices.map((d) => ({ label: deviceName(d.label), value: d.value, color: DEVICE[d.label.toLowerCase()] ?? GREY }))} />
        </Panel>
        <Panel icon={<Flag />} tone="aqua" title={t("Countries", "Pays")}>
          <BarList rows={countries.slice(0, 6).map((c) => ({ label: c.label, value: c.value }))} color={KIND.website.color} />
        </Panel>
      </div>
    </section>
  );
}

function Search({ ctx, a }: { ctx: Ctx; a: AccountRow }) {
  const { board, days, t } = ctx;
  const { compact, decimal, full, pct } = numbers(t.lang);
  const { index, end } = board;
  const lists = board.numbers.lists[a.id] ?? {};
  const p = periods(end, days);
  const vs = versus(days, t);
  const clicks = total(index, [a.id], "clicks", end, days);
  const shown = total(index, [a.id], "impressions", end, days);
  // The average position of a period: each day's, weighted by how often the site was shown.
  const position = (dayList: string[]) => {
    let weight = 0;
    let sum = 0;
    for (const day of dayList) {
      const m = index.get(a.id)?.get(day);
      if (m?.position && m.impressions) {
        weight += m.impressions;
        sum += m.position * m.impressions;
      }
    }
    return weight ? sum / weight : null;
  };
  const place = position(p.now);
  const placeBefore = position(p.before);
  const queries = (lists[`queries:${days}`] ?? []) as QueryRow[];
  const pages = (lists[`search_pages:${days}`] ?? []) as QueryRow[];
  const all = queries.reduce((s, q) => s + q.impressions, 0);
  // Searched a lot, found on the first two pages, rarely clicked: worth a video and a page.
  const open = (q: QueryRow) => q.impressions >= Math.max(40, all * 0.02) && q.position >= 4.5 && q.position <= 20 && q.clicks / Math.max(1, q.impressions) < 0.03;
  const labels = p.now.map((day) => shortDay(day, t.lang));
  const path = (url: string) => {
    try {
      return new URL(url).pathname || "/";
    } catch {
      return url;
    }
  };
  const row = (q: QueryRow, label: string, mark?: boolean) => ({
    key: q.label,
    mark: mark ? <Badge tone="accent">{t("Worth a video", "Mérite une vidéo")}</Badge> : undefined,
    cells: [label, full(q.clicks), full(q.impressions), q.impressions ? pct(q.clicks / q.impressions, 1) : "·", q.position ? decimal(q.position) : "·"],
  });
  const head = (first: string) => [{ label: first }, { label: t("Clicks", "Clics") }, { label: t("Shown", "Impressions"), title: t("Times your site appeared in the results", "Fois où votre site est apparu dans les résultats") }, { label: t("Click rate", "Taux de clics") }, { label: t("Position", "Position"), title: t("Average place in the results: 1 is the top", "Place moyenne dans les résultats : 1 est en haut") }];
  const shownLabel = t("Times shown", "Impressions");

  return (
    <section className="flex flex-col gap-5">
      <Heading a={a} name={t(KIND[a.kind].name)} note={t("Google's numbers arrive 2 to 3 days late.", "Les chiffres de Google arrivent avec 2 à 3 jours de retard.")} />
      <div className="grid grid-cols-2 gap-3 @min-[60rem]:grid-cols-4">
        <StatTile kind="search" label={t("Clicks from Google", "Clics depuis Google")} value={compact(clicks.now)} change={clicks.change} versus={vs} spark={clicks.series} />
        <StatTile icon={<Eye />} tone="blue" label={shownLabel} value={compact(shown.now)} change={shown.change} versus={vs} spark={shown.series} />
        <StatTile icon={<MousePointerClick />} tone="pink" label={t("Click rate", "Taux de clics")} value={shown.now ? pct(clicks.now / shown.now, 1) : "·"} change={shown.before && clicks.before !== null ? change(clicks.now / Math.max(1, shown.now), clicks.before / shown.before) : null} versus={vs} />
        <StatTile icon={<Trophy />} tone="violet" label={t("Average position", "Position moyenne")} value={place ? decimal(place) : "·"} change={place && placeBefore ? change(place, placeBefore) : null} lowerIsBetter versus={vs} hint={t("1 is the top", "1 est en haut")} />
      </div>
      <div className="grid gap-5 @min-[64rem]:grid-cols-2">
        <ChartCard icon={<MousePointerClick />} tone="yellow" title={t("Clicks per day", "Clics par jour")} table={{ head: [t("Day", "Jour"), t("Clicks", "Clics")], rows: labels.map((day, i) => [day, series(index, [a.id], "clicks", p.now)[i] ?? "·"]) }}>
          <LineChart labels={labels} series={[{ name: t("Clicks", "Clics"), color: KIND.search.color, values: series(index, [a.id], "clicks", p.now) }]} height={200} describe={t(`Clicks from Google per day over the last ${days} days.`, `Clics depuis Google par jour sur les ${days} derniers jours.`)} />
        </ChartCard>
        <ChartCard icon={<Eye />} tone="yellow" title={t("Times shown per day", "Impressions par jour")} table={{ head: [t("Day", "Jour"), shownLabel], rows: labels.map((day, i) => [day, series(index, [a.id], "impressions", p.now)[i] ?? "·"]) }}>
          <LineChart labels={labels} series={[{ name: shownLabel, color: KIND.search.color, values: series(index, [a.id], "impressions", p.now) }]} height={200} describe={t(`Times your site was shown in Google per day over the last ${days} days.`, `Impressions de votre site dans Google par jour sur les ${days} derniers jours.`)} />
        </ChartCard>
      </div>
      <div className="grid gap-5 @min-[64rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel icon={<SearchIcon />} tone="yellow" title={t("What people search", "Ce que les gens cherchent")} note={t("Marked: searched a lot, and you sit too low. Answer it with a video and a page.", "Marqué : très cherché, et vous êtes trop bas. Répondez-y avec une vidéo et une page.")}>
          <NumberTable head={head(t("Search", "Recherche"))} rows={queries.slice(0, 15).map((q) => row(q, q.label, open(q)))} />
        </Panel>
        <Panel icon={<FileText />} tone="yellow" title={t("Pages found on Google", "Pages trouvées sur Google")}>
          <NumberTable head={head(t("Page", "Page"))} rows={pages.slice(0, 10).map((q) => row(q, path(q.label)))} />
        </Panel>
      </div>
    </section>
  );
}
