import Link from "next/link";
import { cx } from "@/components/ui";
import { ChartCard, Columns, HeatGrid, PostsTable, type PostLine } from "@/components/analytics/charts";
import { BarList, Panel, StatTile } from "@/components/analytics/figures";
import { DAYPARTS, engagement, formats, median, perWeek, periods, score, timing, within } from "@/lib/analytics/compute";
import { compact, duration, excerpt, full, pct } from "@/lib/analytics/format";
import { WEEKDAYS, WEEKDAYS_SHORT, clock, daysEnding, shortDay, zoneName } from "@/lib/analytics/time";
import { KIND, POST_KIND, type OnlineRow } from "@/lib/analytics/types";
import { seriesName, versus, type Ctx } from "./view";

// Monday first, as a working week reads.
const WEEK = [1, 2, 3, 4, 5, 6, 0];

// What was published and how each post did: by format, by week, by day and hour, then post by
// post.
export function Content({ ctx, pageId }: { ctx: Ctx; pageId?: string }) {
  const { board, days } = ctx;
  const social = board.active.filter((a) => KIND[a.kind].social);
  const chosen = social.find((a) => a.id === pageId);
  const shown = chosen ? [chosen] : social;
  const ids = new Set(shown.map((a) => a.id));
  const all = board.placed.filter((p) => ids.has(p.account_id));
  const p = periods(board.end, days);
  const now = within(all, p.now);
  const before = within(all, p.before);
  const p90 = within(all, daysEnding(board.end, 90));
  const where = chosen ? KIND[chosen.kind].name : "your pages";

  if (!social.length) return <Panel title="Content">{<p className="py-8 text-center text-[13px] text-muted">Connect Instagram, Facebook or YouTube to see how each post does.</p>}</Panel>;

  const byFormat = formats(now);
  const rates = now.map(engagement).filter((r): r is number => r !== null);
  const watched = now.filter((x) => typeof x.metrics.avg_watch_seconds === "number").map((x) => x.metrics.avg_watch_seconds!);
  const weeks = perWeek(all, board.end, 12);
  const t = timing(p90);
  const best = WEEK.map((w) => t.weekdays[w]);
  const bestDay = best.reduce((top, s, i) => (s.count >= 2 && s.lift > (best[top]?.count >= 2 ? best[top].lift : 0) ? i : top), 0);
  const insta = shown.find((a) => a.kind === "instagram" && Array.isArray(board.numbers.lists[a.id]?.online));
  const online = insta ? (board.numbers.lists[insta.id].online as OnlineRow[]) : [];
  const byAccount = new Map(social.map((a) => [a.id, a]));

  const lines: PostLine[] = now.map((x) => {
    const a = byAccount.get(x.account_id)!;
    return {
      id: x.id,
      caption: excerpt(x.caption, 90),
      url: x.url,
      thumb: x.thumbnail_url,
      format: POST_KIND[x.kind].one,
      page: KIND[a.kind].name,
      color: KIND[a.kind].color,
      when: `${shortDay(x.day)}, ${clock(x.hour)}`,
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
        <nav aria-label="Page" className="flex flex-wrap gap-2">
          {[{ id: undefined as string | undefined, label: "All pages", color: null as string | null }, ...social.map((a) => ({ id: a.id as string | undefined, label: seriesName(a, social), color: KIND[a.kind].color as string | null }))].map((c) => (
            <Link
              key={c.id ?? "all"}
              href={ctx.link({ p: c.id })}
              aria-current={(chosen?.id ?? undefined) === c.id ? "page" : undefined}
              className={cx("inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium", (chosen?.id ?? undefined) === c.id ? "bg-white/[0.16] text-ink" : "bg-white/[0.06] text-ink-2 hover:bg-white/[0.11]")}
            >
              {c.color && <span aria-hidden className="h-[7px] w-[7px] rounded-full" style={{ background: c.color }} />}
              {c.label}
            </Link>
          ))}
        </nav>
      )}

      <div className="grid grid-cols-2 gap-3 @min-[60rem]:grid-cols-4">
        <StatTile label="Posts published" value={full(now.length)} change={before.length ? (now.length - before.length) / before.length : null} versus={versus(days)} hint={`In the last ${days} days`} />
        <StatTile label="Views of a typical post" value={now.length ? compact(median(now.map(score))) : "·"} change={before.length && now.length ? (median(now.map(score)) - median(before.map(score))) / Math.max(1, median(before.map(score))) : null} versus={versus(days)} hint="Half your posts do better, half do less" />
        <StatTile label="Reactions per 100 views" value={rates.length ? pct(median(rates), 1) : "·"} hint="Likes, comments, shares and saves" />
        {watched.length ? <StatTile label="Watched on average" value={duration(median(watched))} hint="Per view of a short video" /> : <StatTile label="Best format" value={byFormat[0] ? POST_KIND[byFormat[0].kind].many : "·"} hint={byFormat[0] ? `${compact(byFormat[0].views)} views for a typical one` : undefined} />}
      </div>

      <div className="grid gap-5 @min-[64rem]:grid-cols-2">
        <Panel title="What each format brings" note={`Views of a typical post, by format, on ${where} (last ${days} days).`}>
          <BarList rows={byFormat.map((f) => ({ label: POST_KIND[f.kind].many, value: f.views, note: `${f.count} post${f.count === 1 ? "" : "s"}` }))} empty="No post in this period." />
        </Panel>
        <ChartCard title="Posts per week" note="The last 12 weeks. A steady rhythm matters more than a big week." table={{ head: ["Week of", "Posts", "Views"], rows: weeks.map((w) => [shortDay(w.from), w.count, w.views]) }}>
          <Columns labels={weeks.map((w) => shortDay(w.from))} values={weeks.map((w) => w.count)} notes={weeks.map((w) => `${compact(w.views)} views on these posts`)} height={200} describe="Posts published each week over the last 12 weeks." />
        </ChartCard>
      </div>

      <div className="grid gap-5 @min-[64rem]:grid-cols-2">
        <ChartCard
          title="Your best days"
          note={`Views of a typical post by the day it went out (last 90 days, ${p90.length} posts). A day with a single post is shown faint: one post isn't a pattern.`}
          table={{ head: ["Day", "Typical views", "Posts"], rows: WEEK.map((w, i) => [WEEKDAYS[w], Math.round(best[i].lift * t.usual), best[i].count]) }}
        >
          {p90.length >= 4 ? (
            <Columns labels={WEEK.map((w) => WEEKDAYS_SHORT[w])} values={best.map((s) => Math.round(s.lift * t.usual))} notes={best.map((s) => `${s.count} post${s.count === 1 ? "" : "s"}`)} strong={best[bestDay].count >= 2 ? bestDay : undefined} faint={best.map((s) => s.count < 2)} height={200} describe="Views of a typical post for each day of the week." />
          ) : (
            <p className="py-10 text-center text-[13px] text-muted">A few more posts are needed to tell the days apart.</p>
          )}
        </ChartCard>
        <ChartCard
          title="Your best times"
          note={`Brighter: posts that went out then did better. In ${zoneName(board.zone)}, last 90 days.`}
          table={{ head: ["Day", ...DAYPARTS.map((d) => d.label)], rows: WEEK.map((w) => [WEEKDAYS[w], ...t.grid[w].map((c) => (c.count ? `${compact(Math.round(c.lift * t.usual))} (${c.count})` : "·"))]) }}
        >
          <HeatGrid
            columns={DAYPARTS.map((d) => d.label)}
            rows={WEEK.map((w) => ({
              label: WEEKDAYS_SHORT[w],
              cells: t.grid[w].map((c, k) => ({
                value: c.count ? Math.round(c.lift * t.usual) : null,
                tip: c.count ? `${WEEKDAYS[w]} ${DAYPARTS[k].label.toLowerCase()} (${DAYPARTS[k].range}): ${c.count} post${c.count === 1 ? "" : "s"}, typically ${compact(Math.round(c.lift * t.usual))} views` : `${WEEKDAYS[w]} ${DAYPARTS[k].label.toLowerCase()}: no post yet`,
              })),
            }))}
            describe="Views of a typical post by day of the week and part of the day."
            less="Fewer views"
            more="More views"
          />
        </ChartCard>
      </div>

      {online.length === 7 && (
        <ChartCard
          title="When your followers are online"
          note={`On Instagram, hour by hour, in ${zoneName(board.zone)}. Post a little before the brightest hours.`}
          table={{ head: ["Hour", ...WEEK.map((w) => WEEKDAYS_SHORT[w])], rows: Array.from({ length: 24 }, (_, h) => [clock(h), ...WEEK.map((w) => online.find((r) => r.weekday === w)?.hours[h] ?? 0)]) }}
        >
          <HeatGrid
            columns={Array.from({ length: 24 }, (_, h) => (h % 3 === 0 ? clock(h).replace(" am", "a").replace(" pm", "p") : ""))}
            rows={WEEK.map((w) => {
              const hours = online.find((r) => r.weekday === w)?.hours ?? [];
              return { label: WEEKDAYS_SHORT[w], cells: Array.from({ length: 24 }, (_, h) => ({ value: hours[h] ?? null, tip: `${WEEKDAYS[w]} ${clock(h)}: about ${full(hours[h] ?? 0)} followers online` })) };
            })}
            describe="Followers online by day of the week and hour."
            less="Fewer online"
            more="More online"
          />
        </ChartCard>
      )}

      <Panel title="Every post" note={`Published in the last ${days} days. Click a column to sort by it.`}>
        {lines.length ? <PostsTable posts={lines} showPage={shown.length > 1} /> : <p className="py-8 text-center text-[13px] text-muted">No post in this period.</p>}
      </Panel>
    </div>
  );
}
