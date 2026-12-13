import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui";
import { ChartCard, LineChart } from "@/components/analytics/charts";
import { NumberTable, PageName, Panel, StatTile } from "@/components/analytics/figures";
import { followerSeries, followersTotal, has, periods, series, total, within } from "@/lib/analytics/compute";
import { numbers } from "@/lib/analytics/format";
import { shortDay } from "@/lib/analytics/time";
import { KIND } from "@/lib/analytics/types";
import { l } from "@/lib/i18n";
import { seriesName, versus, type Ctx } from "./view";

const GROUP = { fix: { label: l("Fix first", "À corriger"), tone: "danger" }, try: { label: l("Try next", "À essayer"), tone: "accent" }, keep: { label: l("Keep doing", "À garder"), tone: "success" } } as const;

// The first screen: the headline numbers of the period, the curve of views, the three things
// to do first, and each page on one line.
export function Overview({ ctx }: { ctx: Ctx }) {
  const { board, days, t } = ctx;
  const { compact, full, signed } = numbers(t.lang);
  const { index, end, active } = board;
  const social = active.filter((a) => KIND[a.kind].social);
  const ids = social.map((a) => a.id);
  const p = periods(end, days);
  const labels = p.now.map((day) => shortDay(day, t.lang));
  const vs = versus(days, t);

  const followers = followersTotal(index, social, end, days);
  const views = total(index, ids, "views", end, days);
  const inter = total(index, ids, "interactions", end, days);
  const posted = within(board.placed, p.now).length;
  const postedBefore = within(board.placed, p.before).length;
  const web = active.filter((a) => a.kind === "website").map((a) => a.id);
  const visits = total(index, web, "sessions", end, days);
  const found = active.filter((a) => a.kind === "search").map((a) => a.id);
  const clicks = total(index, found, "clicks", end, days);

  const lines = social.map((a) => ({ name: seriesName(a, social, t), color: KIND[a.kind].color, values: series(index, [a.id], "views", p.now) })).filter((s) => has(s.values));
  const news = series(index, ids, "follows", p.now);
  // Three different kinds of advice, the weightiest first.
  const kinds = new Set<string>();
  const tips = board.advice.tips.filter((tip) => !kinds.has(tip.id.split(":")[0]) && !!kinds.add(tip.id.split(":")[0])).slice(0, 3);
  const followersLabel = followers.series ? t("Followers", "Abonnés") : t("New followers", "Nouveaux abonnés");

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 @min-[52rem]:grid-cols-3 @min-[76rem]:grid-cols-6">
        {social.length > 0 && followers.known > 0 && (
          <StatTile
            label={t("Followers", "Abonnés")}
            value={compact(followers.now)}
            change={followers.change}
            versus={followers.gained !== null ? t(`${followers.gained >= 0 ? "+" : "−"}${full(Math.abs(followers.gained))} in ${days} days`, `${followers.gained >= 0 ? "+" : "−"}${full(Math.abs(followers.gained))} en ${days} jours`) : undefined}
            hint={social.length === 1 ? t(`Across ${t(KIND[social[0].kind].name)}`, `Sur ${t(KIND[social[0].kind].name)}`) : t(`Across ${social.length} pages`, `Sur ${social.length} pages`)}
            spark={followers.series ?? undefined}
          />
        )}
        {social.length > 0 && <StatTile label={t("Views", "Vues")} value={compact(views.now)} change={views.change} versus={vs} spark={views.series} />}
        {social.length > 0 && <StatTile label={t("Interactions", "Interactions")} value={compact(inter.now)} change={inter.change} versus={vs} hint={t("Likes, comments, shares, saves", "J'aime, commentaires, partages, enregistrements")} spark={inter.series} />}
        {social.length > 0 && <StatTile label={t("Posts published", "Publications")} value={full(posted)} change={postedBefore ? (posted - postedBefore) / postedBefore : null} versus={vs} />}
        {web.length > 0 && <StatTile kind="website" label={t("Website visits", "Visites du site")} value={compact(visits.now)} change={visits.change} versus={vs} spark={visits.series} />}
        {found.length > 0 && <StatTile kind="search" label={t("Clicks from Google", "Clics depuis Google")} value={compact(clicks.now)} change={clicks.change} versus={vs} spark={clicks.series} />}
      </div>

      <div className="grid gap-5 @min-[64rem]:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        {lines.length > 0 ? (
          <ChartCard
            title={t("Views per day", "Vues par jour")}
            table={{ head: [t("Day", "Jour"), ...lines.map((line) => line.name)], rows: labels.map((day, i) => [day, ...lines.map((line) => (line.values[i] === null ? "·" : line.values[i]!))]) }}
          >
            <LineChart labels={labels} series={lines} height={288} describe={t(`Views per day over the last ${days} days. Use the arrow keys to read each day.`, `Vues par jour sur les ${days} derniers jours. Utilisez les flèches pour lire chaque jour.`)} />
          </ChartCard>
        ) : (
          <Panel title={t("Views per day", "Vues par jour")}>
            <p className="py-10 text-center text-[13px] text-muted">{social.length ? t("Your numbers arrive in about a minute.", "Vos chiffres arrivent dans une minute environ.") : t("Connect Instagram, Facebook or YouTube to see this.", "Connectez Instagram, Facebook ou YouTube pour voir ceci.")}</p>
          </Panel>
        )}

        <Panel title={t("What to do first", "Par quoi commencer")}>
          {tips.length ? (
            <ol className="flex flex-col gap-4">
              {tips.map((tip) => (
                <li key={tip.id} className="flex flex-col gap-1.5">
                  <span className="flex items-center gap-2 text-[12px] text-muted">
                    <Badge tone={GROUP[tip.group].tone}>{t(GROUP[tip.group].label)}</Badge>
                    {tip.page && <PageName kind={tip.page} />}
                  </span>
                  <p className="text-[14px] leading-snug font-semibold text-ink">{tip.title}</p>
                  <p className="text-[13px] leading-relaxed text-ink-2">{tip.action}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="py-6 text-[13px] text-muted">{t("Tips appear after a few weeks of posts.", "Les conseils arrivent après quelques semaines de publications.")}</p>
          )}
          <Link href={ctx.link({ tab: "plan" })} className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.08] px-4 text-[13.5px] font-medium text-ink hover:bg-white/[0.13]">
            {t("The full plan", "Le plan complet")} <ArrowRight size={14} aria-hidden />
          </Link>
        </Panel>
      </div>

      {social.length > 0 && (followers.series || has(news)) && (
        <ChartCard
          title={followers.series ? t("Followers", "Abonnés") : t("New followers per day", "Nouveaux abonnés par jour")}
          note={followers.series ? undefined : t("Your total's curve starts the day a page is connected.", "La courbe de votre total commence le jour où une page est connectée.")}
          table={{ head: [t("Day", "Jour"), followersLabel], rows: labels.map((day, i) => [day, (followers.series ? followers.series[i] : news[i]) ?? "·"]) }}
        >
          <LineChart labels={labels} series={[{ name: followersLabel, color: "var(--accent)", values: followers.series ?? news }]} height={200} level={!!followers.series} describe={t(`${followersLabel} per day over the last ${days} days.`, `${followersLabel} par jour sur les ${days} derniers jours.`)} />
        </ChartCard>
      )}

      <Panel title={t("Your pages", "Vos pages")}>
        <NumberTable
          head={[{ label: t("Page", "Page") }, { label: t("Followers", "Abonnés") }, { label: t("Gained", "Gagnés") }, { label: t("Views or visits", "Vues ou visites") }, { label: t("Change", "Variation"), title: vs }, { label: t("Interactions", "Interactions") }, { label: t("Posts", "Publications") }]}
          rows={active.map((a) => {
            const isSocial = KIND[a.kind].social;
            const main = total(index, [a.id], isSocial ? "views" : a.kind === "website" ? "sessions" : "clicks", end, days);
            const mine = followerSeries(index, a.id, [p.now[0], p.now.at(-1)!]);
            const now = mine[1] ?? a.followers;
            const gained = mine[0] !== null && now !== null ? now - mine[0] : null;
            return {
              key: a.id,
              cells: [
                <PageName key="n" kind={a.kind} name={`${t(KIND[a.kind].name)} · ${a.handle ?? a.name}`} />,
                isSocial && now !== null ? compact(now) : "·",
                gained === null ? "·" : `${gained >= 0 ? "+" : "−"}${full(Math.abs(gained))}`,
                `${compact(main.now)} ${isSocial ? t("views", "vues") : a.kind === "website" ? t("visits", "visites") : t("clicks", "clics")}`,
                main.change === null ? "·" : signed(main.change),
                isSocial ? compact(total(index, [a.id], "interactions", end, days).now) : "·",
                isSocial ? full(within(board.placed.filter((x) => x.account_id === a.id), p.now).length) : "·",
              ],
            };
          })}
        />
      </Panel>
    </div>
  );
}
