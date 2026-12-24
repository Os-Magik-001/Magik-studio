import { Badge } from "@/components/ui";
import { NumberTable, PageName, Panel } from "@/components/analytics/figures";
import { Bars, Tiles, Title, Trends, type TileData } from "@/components/analytics/sheet";
import { change, periods, series, total } from "@/lib/analytics/compute";
import { numbers } from "@/lib/analytics/format";
import { shortDay } from "@/lib/analytics/time";
import { KIND, type AccountRow, type LabelRow, type PageRow, type QueryRow, type SourceRow } from "@/lib/analytics/types";
import { l, type L } from "@/lib/i18n";
import { versus, type Ctx } from "./view";

type Totals = { sessions: number; users: number; new_users: number; pageviews: number; engaged_sessions: number; conversions: number; seconds: number };

// Where visits come from, in plain words.
const CHANNEL: Record<string, L> = {
  "Organic Search": l("Google and other searches", "Recherche Google et autres"),
  "Organic Social": l("Social media", "Réseaux sociaux"),
  Direct: l("Typed the address", "Adresse tapée"),
  Referral: l("Links on other sites", "Liens sur d'autres sites"),
  Email: l("Emails", "Courriels"),
  "Paid Social": l("Ads on social media", "Publicités sur les réseaux"),
  "Paid Search": l("Ads on Google", "Publicités sur Google"),
  "Organic Video": l("Videos", "Vidéos"),
};
const DEVICE_NAME: Record<string, L> = { mobile: l("Mobile", "Mobile"), desktop: l("Desktop", "Ordinateur"), tablet: l("Tablet", "Tablette") };
// The first, middle and last day of a chart.
const ticksOf = (labels: string[]) => [0, Math.floor((labels.length - 1) / 2), labels.length - 1].map((at) => ({ at, label: labels[at] }));
const titled = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);

// The website (Google Analytics) and how the site shows in Google Search (Search Console).
export function Website({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const sites = ctx.board.active.filter((a) => a.kind === "website");
  const searches = ctx.board.active.filter((a) => a.kind === "search");
  if (!sites.length && !searches.length) {
    return (
      <Panel title={t("Website", "Site web")}>
        <p className="py-8 text-center text-[13px] text-muted">{t("Connect Google to see this.", "Connectez Google pour voir ceci.")}</p>
      </Panel>
    );
  }
  return (
    <div className="flex flex-col gap-16">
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
      <h2 className="flex items-center gap-2 text-[18px] font-bold tracking-[-0.02em] text-ink">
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
  const named = ranked.slice(0, 5);
  const rest = ranked.slice(5).reduce((s, [, v]) => s + v, 0);
  const sources = (lists[`sources:${days}`] ?? []) as SourceRow[];
  const pages = (lists[`pages:${days}`] ?? []) as PageRow[];
  const devices = (lists[`devices:${days}`] ?? []) as LabelRow[];
  const countries = (lists[`countries:${days}`] ?? []) as LabelRow[];
  const labels = p.now.map((day) => shortDay(day, t.lang));
  const deviceName = (label: string) => {
    const known = DEVICE_NAME[label.toLowerCase()];
    return known ? t(known) : titled(label);
  };

  const tiles: TileData[] = [
    { label: t("Visits", "Visites"), value: compact(now.sessions), change: was ? change(now.sessions, was.sessions) : visits.change },
    { label: t("Visitors", "Visiteurs"), value: compact(now.users), change: was ? change(now.users, was.users) : null },
    { label: t("Visits that stayed", "Visites engagées"), value: now.sessions ? pct(rate(now), 0) : "·", change: was ? change(rate(now), rate(was)) : null },
    { label: t("Key actions", "Actions clés"), value: full(now.conversions), change: was ? change(now.conversions, was.conversions) : null },
    ...(now.sessions && now.seconds ? [{ label: t("Time per visit", "Temps par visite"), value: duration(now.seconds / now.sessions), change: was && was.seconds ? change(now.seconds / now.sessions, was.seconds / was.sessions) : null }] : []),
  ];
  // Shares of all the visits, the largest first.
  const shares = (rows: { label: string; value: number }[]) => {
    const all = rows.reduce((s, r) => s + r.value, 0);
    return all > 0 ? rows.map((r) => ({ label: r.label, share: r.value / all })) : [];
  };

  return (
    <section className="flex flex-col gap-12">
      <Heading a={a} name={t(KIND[a.kind].name)} />
      <section>
        <Title note={vs} words={[{ term: t("Visits that stayed", "Visites engagées"), text: t("Visits longer than 10 seconds, or with two pages or a key action.", "Les visites de plus de 10 secondes, ou avec deux pages ou une action clé.") }, { term: t("Key actions", "Actions clés"), text: t("Bookings, forms: what Google Analytics counts as a success.", "Réservations, formulaires : ce que Google Analytics compte comme un succès.") }]}>
          {t("Summary", "Résumé")}
        </Title>
        <Tiles tiles={tiles} className="@min-[40rem]:grid-cols-3 @min-[76rem]:grid-cols-5" />
      </section>

      <div className="grid gap-x-16 gap-y-12 @min-[64rem]:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section>
          <Title>{t("Visits over time", "Visites au fil du temps")}</Title>
          <Trends metrics={[{ key: "sessions", label: t("Visits", "Visites"), main: series(index, [a.id], "sessions", p.now), usual: series(index, [a.id], "sessions", p.before) }]} labels={labels} ticks={ticksOf(labels)} names={{ main: t("This period", "Cette période"), usual: t("The period before", "La période d'avant"), before: true }} height={230} empty={t("The curve appears in a few days.", "La courbe apparaît dans quelques jours.")} describe={t(`Website visits per day over the last ${days} days.`, `Visites du site par jour sur les ${days} derniers jours.`)} />
        </section>
        <Panel title={t("Where visits come from", "D'où viennent les visites")}>
          <Bars rows={shares([...named.map(([label, value]) => ({ label: CHANNEL[label] ? t(CHANNEL[label]) : label, value })), ...(rest > 0 ? [{ label: t("Other", "Autre"), value: rest }] : [])])} />
        </Panel>
      </div>

      <div className="grid gap-x-16 gap-y-12 @min-[64rem]:grid-cols-2">
        <Panel title={t("Top sources", "Sources principales")}>
          <NumberTable
            head={[{ label: t("Source", "Source") }, { label: t("Visits", "Visites") }, { label: t("Visitors", "Visiteurs") }, { label: t("Key actions", "Actions clés") }, { label: t("Rate", "Taux"), title: t("Key actions per 100 visits", "Actions clés pour 100 visites") }]}
            rows={sources.slice(0, 10).map((s) => ({ key: s.label, cells: [s.label, full(s.sessions), full(s.users), full(s.conversions), s.sessions ? pct(s.conversions / s.sessions, 1) : "·"] }))}
          />
        </Panel>
        <Panel title={t("Most viewed pages", "Pages les plus vues")}>
          <NumberTable
            head={[{ label: t("Page", "Page") }, { label: t("Views", "Vues") }, { label: t("Visitors", "Visiteurs") }, { label: t("Time", "Temps"), title: t("Time on the page per visitor", "Temps sur la page par visiteur") }]}
            rows={pages.slice(0, 10).map((r) => ({ key: r.label, cells: [r.label, full(r.views), full(r.users), r.users ? duration(r.seconds / r.users) : "·"] }))}
          />
        </Panel>
      </div>

      <div className="grid gap-x-16 gap-y-12 @min-[64rem]:grid-cols-2">
        <Panel title={t("Phone or computer", "Téléphone ou ordinateur")}>
          <Bars rows={shares(devices.map((d) => ({ label: deviceName(d.label), value: d.value })))} />
        </Panel>
        <Panel title={t("Countries", "Pays")}>
          <Bars rows={shares(countries).slice(0, 6)} />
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

  return (
    <section className="flex flex-col gap-12">
      <Heading a={a} name={t(KIND[a.kind].name)} note={t("Google's numbers arrive 2 to 3 days late.", "Les chiffres de Google arrivent avec 2 à 3 jours de retard.")} />
      <section>
        <Title note={vs} words={[{ term: t("Times shown", "Impressions"), text: t("How often your site appeared in Google's results.", "Le nombre de fois où votre site est apparu dans les résultats de Google.") }, { term: t("Average position", "Position moyenne"), text: t("Your usual place in the results: 1 is the top.", "Votre place habituelle dans les résultats : 1 est en haut.") }]}>
          {t("Summary", "Résumé")}
        </Title>
        <Tiles
          className="@min-[40rem]:grid-cols-4"
          tiles={[
            { label: t("Clicks from Google", "Clics depuis Google"), value: compact(clicks.now), change: clicks.change },
            { label: t("Times shown", "Impressions"), value: compact(shown.now), change: shown.change },
            { label: t("Click rate", "Taux de clics"), value: shown.now ? pct(clicks.now / shown.now, 1) : "·", change: shown.before && clicks.before !== null ? change(clicks.now / Math.max(1, shown.now), clicks.before / shown.before) : null },
            { label: t("Average position", "Position moyenne"), value: place ? decimal(place) : "·", change: place && placeBefore ? change(place, placeBefore) : null, lowerIsBetter: true },
          ]}
        />
      </section>
      <div className="grid gap-x-16 gap-y-12 @min-[64rem]:grid-cols-2">
        <section>
          <Title>{t("Clicks over time", "Clics au fil du temps")}</Title>
          <Trends metrics={[{ key: "clicks", label: t("Clicks", "Clics"), main: series(index, [a.id], "clicks", p.now), usual: series(index, [a.id], "clicks", p.before) }]} labels={labels} ticks={ticksOf(labels)} names={{ main: t("This period", "Cette période"), usual: t("The period before", "La période d'avant"), before: true }} height={200} empty={t("The curve appears in a few days.", "La courbe apparaît dans quelques jours.")} describe={t(`Clicks from Google per day over the last ${days} days.`, `Clics depuis Google par jour sur les ${days} derniers jours.`)} />
        </section>
        <section>
          <Title>{t("Times shown over time", "Impressions au fil du temps")}</Title>
          <Trends metrics={[{ key: "impressions", label: t("Times shown", "Impressions"), main: series(index, [a.id], "impressions", p.now), usual: series(index, [a.id], "impressions", p.before) }]} labels={labels} ticks={ticksOf(labels)} names={{ main: t("This period", "Cette période"), usual: t("The period before", "La période d'avant"), before: true }} height={200} empty={t("The curve appears in a few days.", "La courbe apparaît dans quelques jours.")} describe={t(`Times your site was shown in Google per day over the last ${days} days.`, `Impressions de votre site dans Google par jour sur les ${days} derniers jours.`)} />
        </section>
      </div>
      <div className="grid gap-x-16 gap-y-12 @min-[84rem]:grid-cols-2">
        <Panel title={t("What people search", "Ce que les gens cherchent")} note={t("Marked: searched a lot, and you sit too low. Answer it with a video and a page.", "Marqué : très cherché, et vous êtes trop bas. Répondez-y avec une vidéo et une page.")}>
          <NumberTable head={head(t("Search", "Recherche"))} rows={queries.slice(0, 15).map((q) => row(q, q.label, open(q)))} />
        </Panel>
        <Panel title={t("Pages found on Google", "Pages trouvées sur Google")}>
          <NumberTable head={head(t("Page", "Page"))} rows={pages.slice(0, 10).map((q) => row(q, path(q.label)))} />
        </Panel>
      </div>
    </section>
  );
}
