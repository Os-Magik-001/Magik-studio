import Link from "next/link";
import { ArrowRight, Eye, Heart, LayoutGrid, Sparkles, UserPlus, Users } from "lucide-react";
import { Columns, ChartCard, LineChart } from "@/components/analytics/charts";
import { Delta, IconChip, NumberTable, PageName, Panel, StatTile, TinySpark } from "@/components/analytics/figures";
import { TONE } from "@/lib/analytics/tones";
import { followerSeries, followersTotal, has, periods, series, total, within } from "@/lib/analytics/compute";
import { numbers } from "@/lib/analytics/format";
import { shortDay } from "@/lib/analytics/time";
import { KIND } from "@/lib/analytics/types";
import { TIP_STYLE, seriesName, versus, type Ctx } from "./view";

// Followers gained and lost: a cool and a warm pole, told apart by place too (above or below
// the line); checked for colour-blind reading on the windows' glass.
const GAINED = TONE.aqua;
const LOST = TONE.red;

// The first screen: the headline numbers of the period, the curve of views, the three things
// to do first, and each page on one line.
export function Overview({ ctx }: { ctx: Ctx }) {
  const { board, days, t } = ctx;
  const { compact, full } = numbers(t.lang);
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
            icon={<Users />}
            tone="violet"
            label={t("Followers", "Abonnés")}
            value={compact(followers.now)}
            change={followers.change}
            versus={followers.gained !== null ? t(`${followers.gained >= 0 ? "+" : "−"}${full(Math.abs(followers.gained))} in ${days} days`, `${followers.gained >= 0 ? "+" : "−"}${full(Math.abs(followers.gained))} en ${days} jours`) : undefined}
            hint={social.length === 1 ? t(`Across ${t(KIND[social[0].kind].name)}`, `Sur ${t(KIND[social[0].kind].name)}`) : t(`Across ${social.length} pages`, `Sur ${social.length} pages`)}
            spark={followers.series ?? undefined}
          />
        )}
        {social.length > 0 && <StatTile icon={<Eye />} tone="blue" label={t("Views", "Vues")} value={compact(views.now)} change={views.change} versus={vs} spark={views.series} />}
        {social.length > 0 && <StatTile icon={<Heart />} tone="pink" label={t("Interactions", "Interactions")} value={compact(inter.now)} change={inter.change} versus={vs} hint={t("Likes, comments, shares, saves", "J'aime, commentaires, partages, enregistrements")} spark={inter.series} />}
        {social.length > 0 && <StatTile icon={<LayoutGrid />} tone="orange" label={t("Posts published", "Publications")} value={full(posted)} change={postedBefore ? (posted - postedBefore) / postedBefore : null} versus={vs} />}
        {web.length > 0 && <StatTile kind="website" label={t("Website visits", "Visites du site")} value={compact(visits.now)} change={visits.change} versus={vs} spark={visits.series} />}
        {found.length > 0 && <StatTile kind="search" label={t("Clicks from Google", "Clics depuis Google")} value={compact(clicks.now)} change={clicks.change} versus={vs} spark={clicks.series} />}
      </div>

      <div className="grid gap-5 @min-[64rem]:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        {lines.length > 0 ? (
          <ChartCard
            icon={<Eye />}
            tone="blue"
            title={t("Views per day", "Vues par jour")}
            table={{ head: [t("Day", "Jour"), ...lines.map((line) => line.name)], rows: labels.map((day, i) => [day, ...lines.map((line) => (line.values[i] === null ? "·" : line.values[i]!))]) }}
          >
            <LineChart labels={labels} series={lines} height={288} describe={t(`Views per day over the last ${days} days. Use the arrow keys to read each day.`, `Vues par jour sur les ${days} derniers jours. Utilisez les flèches pour lire chaque jour.`)} />
          </ChartCard>
        ) : (
          <Panel icon={<Eye />} tone="blue" title={t("Views per day", "Vues par jour")}>
            <p className="py-10 text-center text-[13px] text-muted">{social.length ? t("Your numbers arrive in about a minute.", "Vos chiffres arrivent dans une minute environ.") : t("Connect Instagram, Facebook or YouTube to see this.", "Connectez Instagram, Facebook ou YouTube pour voir ceci.")}</p>
          </Panel>
        )}

        <Panel icon={<Sparkles />} tone="accent" title={t("What to do first", "Par quoi commencer")}>
          {tips.length ? (
            <ol className="flex flex-col gap-2.5">
              {tips.map((tip) => {
                const look = TIP_STYLE[tip.group];
                return (
                  <li key={tip.id} className="lg-row flex gap-3 rounded-[18px] p-3.5">
                    <IconChip icon={<look.icon />} tone={TONE[look.tone]} size={30} />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] font-semibold tracking-[0.02em] text-ink-2 uppercase">
                        {t(look.label)}
                        {tip.page && (
                          <span className="font-medium tracking-normal text-muted normal-case">
                            <PageName kind={tip.page} />
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-[14px] leading-snug font-semibold text-ink">{tip.title}</p>
                      <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{tip.action}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="py-6 text-[13px] text-muted">{t("Tips appear after a few weeks of posts.", "Les conseils arrivent après quelques semaines de publications.")}</p>
          )}
          <Link href={ctx.link({ tab: "plan" })} className="glass-tint mt-4 inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-semibold text-accent-ink">
            {t("The full plan", "Le plan complet")} <ArrowRight size={14} aria-hidden />
          </Link>
        </Panel>
      </div>

      {social.length > 0 && (followers.series || has(news)) && (
        <ChartCard
          icon={<UserPlus />}
          tone="violet"
          title={followers.series ? t("Followers", "Abonnés") : t("Followers gained and lost per day", "Abonnés gagnés et perdus par jour")}
          note={followers.series ? undefined : t("Your total's curve starts the day a page is connected.", "La courbe de votre total commence le jour où une page est connectée.")}
          table={{ head: [t("Day", "Jour"), followersLabel], rows: labels.map((day, i) => [day, (followers.series ? followers.series[i] : news[i]) ?? "·"]) }}
        >
          {followers.series ? (
            <LineChart labels={labels} series={[{ name: followersLabel, color: TONE.violet, values: followers.series }]} height={200} level describe={t(`${followersLabel} per day over the last ${days} days.`, `${followersLabel} par jour sur les ${days} derniers jours.`)} />
          ) : (
            <Columns
              labels={labels}
              values={news.map((v) => v ?? 0)}
              faint={news.map((v) => v === null)}
              color={GAINED}
              down={LOST}
              height={210}
              legend={[
                { name: t("Gained", "Gagnés"), color: GAINED },
                { name: t("Lost", "Perdus"), color: LOST },
              ]}
              describe={t(`Followers gained and lost per day over the last ${days} days.`, `Abonnés gagnés et perdus par jour sur les ${days} derniers jours.`)}
            />
          )}
        </ChartCard>
      )}

      <Panel icon={<LayoutGrid />} tone="aqua" title={t("Your pages", "Vos pages")}>
        <NumberTable
          head={[{ label: t("Page", "Page") }, { label: t("Followers", "Abonnés") }, { label: t("Gained", "Gagnés") }, { label: t("Views or visits", "Vues ou visites") }, { label: t("Trend", "Tendance") }, { label: t("Change", "Variation"), title: vs }, { label: t("Interactions", "Interactions") }, { label: t("Posts", "Publications") }]}
          rows={active.map((a) => {
            const isSocial = KIND[a.kind].social;
            const main = total(index, [a.id], isSocial ? "views" : a.kind === "website" ? "sessions" : "clicks", end, days);
            const mine = followerSeries(index, a.id, [p.now[0], p.now.at(-1)!]);
            const now = mine[1] ?? a.followers;
            const gained = mine[0] !== null && now !== null ? now - mine[0] : null;
            const metric = isSocial ? "views" : a.kind === "website" ? "sessions" : "clicks";
            return {
              key: a.id,
              cells: [
                <span key="n" className="flex min-w-0 items-center gap-2.5">
                  <PageName kind={a.kind} name={a.handle ?? a.name} />
                  <span className="hidden text-[12px] text-muted @min-[60rem]:inline">{t(KIND[a.kind].name)}</span>
                </span>,
                isSocial && now !== null ? <span className="font-semibold text-ink">{compact(now)}</span> : "·",
                gained === null ? "·" : `${gained >= 0 ? "+" : "−"}${full(Math.abs(gained))}`,
                `${compact(main.now)} ${isSocial ? t("views", "vues") : a.kind === "website" ? t("visits", "visites") : t("clicks", "clics")}`,
                <TinySpark key="s" values={series(index, [a.id], metric, p.now)} color={KIND[a.kind].color} />,
                main.change === null ? "·" : <Delta key="d" change={main.change} />,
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
