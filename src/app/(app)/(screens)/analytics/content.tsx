import Link from "next/link";
import { cx } from "@/components/ui";
import { ChartCard, Columns, HeatGrid, PostsTable, type PostLine } from "@/components/analytics/charts";
import { CalendarDays, Clock, Eye, Flame, LayoutGrid, MessageCircleHeart, PlayCircle, Shapes, Trophy, Wifi } from "lucide-react";
import { BarList, PageGlyph, Panel, StatTile } from "@/components/analytics/figures";
import { DAYPARTS, engagement, formats, median, perWeek, periods, score, timing, within } from "@/lib/analytics/compute";
import { excerpt, numbers } from "@/lib/analytics/format";
import { clock, daysEnding, shortDay, weekdayName, weekdayShort, zoneName } from "@/lib/analytics/time";
import { KIND, POST_KIND, type Kind, type OnlineRow } from "@/lib/analytics/types";
import { l, plural } from "@/lib/i18n";
import { seriesName, versus, type Ctx } from "./view";

// Monday first, as a working week reads.
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const POST = l("post", "publication");
const POSTS = l("posts", "publications");

// What was published and how each post did: by format, by week, by day and hour, then post by
// post.
export function Content({ ctx, pageId }: { ctx: Ctx; pageId?: string }) {
  const { board, days, t } = ctx;
  const { compact, duration, full, pct } = numbers(t.lang);
  const lang = t.lang;
  const fr = lang === "fr";
  const posts = (n: number) => `${n} ${plural(lang, n, POST, POSTS)}`;
  const social = board.active.filter((a) => KIND[a.kind].social);
  const chosen = social.find((a) => a.id === pageId);
  const shown = chosen ? [chosen] : social;
  const ids = new Set(shown.map((a) => a.id));
  const all = board.placed.filter((p) => ids.has(p.account_id));
  const p = periods(board.end, days);
  const now = within(all, p.now);
  const before = within(all, p.before);
  const p90 = within(all, daysEnding(board.end, 90));

  if (!social.length) return <Panel title={t("Content", "Contenu")}>{<p className="py-8 text-center text-[13px] text-muted">{t("Connect Instagram, Facebook or YouTube to see this.", "Connectez Instagram, Facebook ou YouTube pour voir ceci.")}</p>}</Panel>;

  const byFormat = formats(now);
  const rates = now.map(engagement).filter((r): r is number => r !== null);
  const watched = now.filter((x) => typeof x.metrics.avg_watch_seconds === "number").map((x) => x.metrics.avg_watch_seconds!);
  const weeks = perWeek(all, board.end, 12);
  const tm = timing(p90);
  const best = WEEK.map((w) => tm.weekdays[w]);
  const bestDay = best.reduce((top, s, i) => (s.count >= 2 && s.lift > (best[top]?.count >= 2 ? best[top].lift : 0) ? i : top), 0);
  const insta = shown.find((a) => a.kind === "instagram" && Array.isArray(board.numbers.lists[a.id]?.online));
  const online = insta ? (board.numbers.lists[insta.id].online as OnlineRow[]) : [];
  const byAccount = new Map(social.map((a) => [a.id, a]));
  const zone = zoneName(board.zone, lang);
  // An hour as a column label: "3a", "6p" / "3 h", "18 h".
  const hourLabel = (h: number) => (fr ? clock(h, 0, lang) : clock(h).replace(" am", "a").replace(" pm", "p"));

  const lines: PostLine[] = now.map((x) => {
    const a = byAccount.get(x.account_id)!;
    return {
      id: x.id,
      caption: excerpt(x.caption, 90),
      url: x.url,
      thumb: x.thumbnail_url,
      format: t(POST_KIND[x.kind].one),
      page: t(KIND[a.kind].name),
      color: KIND[a.kind].color,
      when: `${shortDay(x.day, lang)}, ${clock(x.hour, 0, lang)}`,
      posted: Date.parse(x.posted_at),
      views: x.metrics.views ?? null,
      reach: x.metrics.reach ?? null,
      likes: x.metrics.likes ?? null,
      comments: x.metrics.comments ?? null,
      shares: x.metrics.shares ?? null,
      saves: x.metrics.saves ?? null,
      rate: engagement(x),
      watch: x.metrics.avg_watch_seconds ?? null,
    };
  });

  return (
    <div className="flex flex-col gap-5">
      {social.length > 1 && (
        <nav aria-label={t("Page", "Page")} className="flex flex-wrap gap-2">
          {[{ id: undefined as string | undefined, label: t("All pages", "Toutes les pages"), kind: null as Kind | null }, ...social.map((a) => ({ id: a.id as string | undefined, label: seriesName(a, social, t), kind: a.kind as Kind | null }))].map((c) => (
            <Link
              key={c.id ?? "all"}
              href={ctx.link({ p: c.id })}
              aria-current={(chosen?.id ?? undefined) === c.id ? "page" : undefined}
              className={cx("inline-flex h-9 items-center gap-2 rounded-full text-[13px] font-medium transition-colors", c.kind ? "pr-4 pl-1.5" : "px-4", (chosen?.id ?? undefined) === c.id ? "bg-white/[0.17] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.2),inset_0_0_0_0.5px_rgba(255,255,255,0.18)]" : "lg-row text-ink-2 hover:bg-white/[0.09]")}
            >
              {c.kind && <PageGlyph kind={c.kind} size={24} />}
              {c.label}
            </Link>
          ))}
        </nav>
      )}

      <div className="grid grid-cols-2 gap-3 @min-[60rem]:grid-cols-4">
        <StatTile icon={<LayoutGrid />} tone="orange" label={t("Posts published", "Publications")} value={full(now.length)} change={before.length ? (now.length - before.length) / before.length : null} versus={versus(days, t)} />
        <StatTile icon={<Eye />} tone="blue" label={t("Typical views per post", "Vues habituelles par publication")} value={now.length ? compact(median(now.map(score))) : "·"} change={before.length && now.length ? (median(now.map(score)) - median(before.map(score))) / Math.max(1, median(before.map(score))) : null} versus={versus(days, t)} />
        <StatTile icon={<MessageCircleHeart />} tone="pink" label={t("Reactions per 100 views", "Réactions pour 100 vues")} value={rates.length ? pct(median(rates), 1) : "·"} hint={t("Likes, comments, shares, saves", "J'aime, commentaires, partages, enregistrements")} />
        {watched.length ? <StatTile icon={<PlayCircle />} tone="violet" label={t("Watched on average", "Visionnage moyen")} value={duration(median(watched))} hint={t("Short videos", "Vidéos courtes")} /> : <StatTile icon={<Trophy />} tone="yellow" label={t("Best format", "Meilleur format")} value={byFormat[0] ? t(POST_KIND[byFormat[0].kind].many) : "·"} hint={byFormat[0] ? t(`${compact(byFormat[0].views)} views each`, `${compact(byFormat[0].views)} vues par publication`) : undefined} />}
      </div>

      <div className="grid gap-5 @min-[64rem]:grid-cols-2">
        <Panel icon={<Shapes />} tone="aqua" title={t("What each format brings", "Ce que rapporte chaque format")} note={t("Typical views per post.", "Vues habituelles par publication.")}>
          <BarList rows={byFormat.map((f) => ({ label: t(POST_KIND[f.kind].many), value: f.views, note: posts(f.count) }))} empty={t("No post in this period.", "Aucune publication sur cette période.")} />
        </Panel>
        <ChartCard icon={<CalendarDays />} tone="orange" title={t("Posts per week", "Publications par semaine")} note={t("Last 12 weeks.", "12 dernières semaines.")} table={{ head: [t("Week of", "Semaine du"), t("Posts", "Publications"), t("Views", "Vues")], rows: weeks.map((w) => [shortDay(w.from, lang), w.count, w.views]) }}>
          <Columns labels={weeks.map((w) => shortDay(w.from, lang))} values={weeks.map((w) => w.count)} notes={weeks.map((w) => t(`${compact(w.views)} views on these posts`, `${compact(w.views)} vues sur ces publications`))} height={200} describe={t("Posts published each week over the last 12 weeks.", "Publications par semaine sur les 12 dernières semaines.")} />
        </ChartCard>
      </div>

      <div className="grid gap-5 @min-[64rem]:grid-cols-2">
        <ChartCard
          icon={<Flame />}
          tone="red"
          title={t("Your best days", "Vos meilleurs jours")}
          note={t("Typical views, last 90 days. Faint: only one post.", "Vues habituelles, 90 derniers jours. Pâle : une seule publication.")}
          table={{ head: [t("Day", "Jour"), t("Typical views", "Vues habituelles"), t("Posts", "Publications")], rows: WEEK.map((w, i) => [weekdayName(w, lang), Math.round(best[i].lift * tm.usual), best[i].count]) }}
        >
          {p90.length >= 4 ? (
            <Columns labels={WEEK.map((w) => weekdayShort(w, lang))} values={best.map((s) => Math.round(s.lift * tm.usual))} notes={best.map((s) => posts(s.count))} strong={best[bestDay].count >= 2 ? bestDay : undefined} faint={best.map((s) => s.count < 2)} height={200} describe={t("Views of a typical post for each day of the week.", "Vues d'une publication habituelle pour chaque jour de la semaine.")} />
          ) : (
            <p className="py-10 text-center text-[13px] text-muted">{t("Needs a few more posts.", "Il faut quelques publications de plus.")}</p>
          )}
        </ChartCard>
        <ChartCard
          icon={<Clock />}
          tone="violet"
          title={t("Your best times", "Vos meilleures heures")}
          note={t(`Brighter is better. ${zone}.`, `Plus clair, c'est mieux. ${zone}.`)}
          table={{ head: [t("Day", "Jour"), ...DAYPARTS.map((d) => t(d.label))], rows: WEEK.map((w) => [weekdayName(w, lang), ...tm.grid[w].map((c) => (c.count ? `${compact(Math.round(c.lift * tm.usual))} (${c.count})` : "·"))]) }}
        >
          <HeatGrid
            columns={DAYPARTS.map((d) => t(d.label))}
            rows={WEEK.map((w) => ({
              label: weekdayShort(w, lang),
              cells: tm.grid[w].map((c, k) => {
                const slot = `${weekdayName(w, lang)} ${t(DAYPARTS[k].label).toLowerCase()}`;
                return {
                  value: c.count ? Math.round(c.lift * tm.usual) : null,
                  tip: c.count
                    ? t(`${slot} (${DAYPARTS[k].range.en}): ${posts(c.count)}, typically ${compact(Math.round(c.lift * tm.usual))} views`, `${slot} (${DAYPARTS[k].range.fr}) : ${posts(c.count)}, en général ${compact(Math.round(c.lift * tm.usual))} vues`)
                    : t(`${slot}: no post yet`, `${slot} : aucune publication`),
                };
              }),
            }))}
            describe={t("Views of a typical post by day of the week and part of the day.", "Vues d'une publication habituelle par jour de la semaine et moment de la journée.")}
            less={t("Fewer views", "Moins de vues")}
            more={t("More views", "Plus de vues")}
          />
        </ChartCard>
      </div>

      {online.length === 7 && (
        <ChartCard
          icon={<Wifi />}
          tone="pink"
          title={t("When your followers are online", "Quand vos abonnés sont en ligne")}
          note={`Instagram. ${zone}.`}
          table={{ head: [t("Hour", "Heure"), ...WEEK.map((w) => weekdayShort(w, lang))], rows: Array.from({ length: 24 }, (_, h) => [clock(h, 0, lang), ...WEEK.map((w) => online.find((r) => r.weekday === w)?.hours[h] ?? 0)]) }}
        >
          <HeatGrid
            columns={Array.from({ length: 24 }, (_, h) => (h % 3 === 0 ? hourLabel(h) : ""))}
            rows={WEEK.map((w) => {
              const hours = online.find((r) => r.weekday === w)?.hours ?? [];
              return { label: weekdayShort(w, lang), cells: Array.from({ length: 24 }, (_, h) => ({ value: hours[h] ?? null, tip: t(`${weekdayName(w, lang)} ${clock(h)}: about ${full(hours[h] ?? 0)} followers online`, `${weekdayName(w, lang)} ${clock(h, 0, lang)} : environ ${full(hours[h] ?? 0)} abonnés en ligne`) })) };
            })}
            describe={t("Followers online by day of the week and hour.", "Abonnés en ligne par jour de la semaine et par heure.")}
            less={t("Fewer online", "Moins en ligne")}
            more={t("More online", "Plus en ligne")}
          />
        </ChartCard>
      )}

      <Panel icon={<LayoutGrid />} tone="blue" title={t("Every post", "Toutes les publications")}>
        {lines.length ? <PostsTable posts={lines} showPage={shown.length > 1} /> : <p className="py-8 text-center text-[13px] text-muted">{t("No post in this period.", "Aucune publication sur cette période.")}</p>}
      </Panel>
    </div>
  );
}
