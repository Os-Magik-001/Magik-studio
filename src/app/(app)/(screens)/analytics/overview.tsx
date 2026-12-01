import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui";
import { ChartCard, LineChart } from "@/components/analytics/charts";
import { NumberTable, PageName, Panel, StatTile } from "@/components/analytics/figures";
import { followerSeries, followersTotal, has, periods, series, total, within } from "@/lib/analytics/compute";
import { compact, full, signed } from "@/lib/analytics/format";
import { shortDay } from "@/lib/analytics/time";
import { KIND } from "@/lib/analytics/types";
import { seriesName, versus, type Ctx } from "./view";

const GROUP = { fix: { label: "Fix first", tone: "danger" }, try: { label: "Try next", tone: "accent" }, keep: { label: "Keep doing", tone: "success" } } as const;

// The first screen: the headline numbers of the period, the curve of views, the three things
// to do first, and each page on one line.
export function Overview({ ctx }: { ctx: Ctx }) {
  const { board, days } = ctx;
  const { index, end, active } = board;
  const social = active.filter((a) => KIND[a.kind].social);
  const ids = social.map((a) => a.id);
  const p = periods(end, days);
  const labels = p.now.map(shortDay);
  const vs = versus(days);

  const followers = followersTotal(index, social, end, days);
  const views = total(index, ids, "views", end, days);
  const inter = total(index, ids, "interactions", end, days);
  const posted = within(board.placed, p.now).length;
  const postedBefore = within(board.placed, p.before).length;
  const web = active.filter((a) => a.kind === "website").map((a) => a.id);
  const visits = total(index, web, "sessions", end, days);
  const found = active.filter((a) => a.kind === "search").map((a) => a.id);
  const clicks = total(index, found, "clicks", end, days);

  const lines = social.map((a) => ({ name: seriesName(a, social), color: KIND[a.kind].color, values: series(index, [a.id], "views", p.now) })).filter((s) => has(s.values));
  const news = series(index, ids, "follows", p.now);
  // Three different kinds of advice, the weightiest first.
  const kinds = new Set<string>();
  const tips = board.advice.tips.filter((t) => !kinds.has(t.id.split(":")[0]) && !!kinds.add(t.id.split(":")[0])).slice(0, 3);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 @min-[52rem]:grid-cols-3 @min-[76rem]:grid-cols-6">
        {social.length > 0 && followers.known > 0 && (
          <StatTile label="Followers" value={compact(followers.now)} change={followers.change} versus={followers.gained !== null ? `${followers.gained >= 0 ? "+" : "−"}${full(Math.abs(followers.gained))} in ${days} days` : undefined} hint={`Across ${social.length === 1 ? KIND[social[0].kind].name : `${social.length} pages`}`} spark={followers.series ?? undefined} />
        )}
        {social.length > 0 && <StatTile label="Views" value={compact(views.now)} change={views.change} versus={vs} hint="Times your posts were seen" spark={views.series} />}
        {social.length > 0 && <StatTile label="Interactions" value={compact(inter.now)} change={inter.change} versus={vs} hint="Likes, comments, shares, saves" spark={inter.series} />}
        {social.length > 0 && <StatTile label="Posts published" value={full(posted)} change={postedBefore ? (posted - postedBefore) / postedBefore : null} versus={vs} hint={`In the last ${days} days`} />}
        {web.length > 0 && <StatTile kind="website" label="Website visits" value={compact(visits.now)} change={visits.change} versus={vs} spark={visits.series} />}
        {found.length > 0 && <StatTile kind="search" label="Clicks from Google" value={compact(clicks.now)} change={clicks.change} versus={vs} spark={clicks.series} />}
      </div>

      <div className="grid gap-5 @min-[64rem]:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        {lines.length > 0 ? (
          <ChartCard
            title="Views per day"
            note={lines.length > 1 ? "How many times your posts were seen, page by page." : `How many times your posts were seen on ${lines[0].name}.`}
            table={{ head: ["Day", ...lines.map((l) => l.name)], rows: labels.map((day, i) => [day, ...lines.map((l) => (l.values[i] === null ? "·" : l.values[i]!))]) }}
          >
            <LineChart labels={labels} series={lines} height={288} describe={`Views per day over the last ${days} days. Use the arrow keys to read each day.`} />
          </ChartCard>
        ) : (
          <Panel title="Views per day">
            <p className="py-10 text-center text-[13px] text-muted">{social.length ? "The first numbers arrive within a minute of connecting a page." : "Connect Instagram, Facebook or YouTube to see how your posts are seen."}</p>
          </Panel>
        )}

        <Panel title="What to do first" note="Worked out from your own numbers.">
          {tips.length ? (
            <ol className="flex flex-col gap-4">
              {tips.map((tip) => (
                <li key={tip.id} className="flex flex-col gap-1.5">
                  <span className="flex items-center gap-2 text-[12px] text-muted">
                    <Badge tone={GROUP[tip.group].tone}>{GROUP[tip.group].label}</Badge>
                    {tip.page && <PageName kind={tip.page} />}
                  </span>
                  <p className="text-[14px] leading-snug font-semibold text-ink">{tip.title}</p>
                  <p className="text-[13px] leading-relaxed text-ink-2">{tip.action}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="py-6 text-[13px] leading-relaxed text-muted">Nothing stands out yet. Tips appear once a page has a few weeks of posts to compare.</p>
          )}
          <Link href={ctx.link({ tab: "plan" })} className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.08] px-4 text-[13.5px] font-medium text-ink hover:bg-white/[0.13]">
            The full plan <ArrowRight size={14} aria-hidden />
          </Link>
        </Panel>
      </div>

      {social.length > 0 && (followers.series || has(news)) && (
        <ChartCard
          title={followers.series ? "Followers" : "New followers per day"}
          note={followers.series ? "Everyone who follows your pages, added together." : "The curve of your total starts the day a page is connected: one point is added each day."}
          table={{ head: ["Day", followers.series ? "Followers" : "New followers"], rows: labels.map((day, i) => [day, (followers.series ? followers.series[i] : news[i]) ?? "·"]) }}
        >
          <LineChart labels={labels} series={[{ name: followers.series ? "Followers" : "New followers", color: "var(--accent)", values: followers.series ?? news }]} height={200} level={!!followers.series} describe={`${followers.series ? "Followers" : "New followers"} per day over the last ${days} days.`} />
        </ChartCard>
      )}

      <Panel title="Your pages" note={`Each page over the last ${days} days.`}>
        <NumberTable
          head={[{ label: "Page" }, { label: "Followers" }, { label: "Gained" }, { label: "Views or visits" }, { label: "Change", title: vs }, { label: "Interactions" }, { label: "Posts" }]}
          rows={active.map((a) => {
            const isSocial = KIND[a.kind].social;
            const main = total(index, [a.id], isSocial ? "views" : a.kind === "website" ? "sessions" : "clicks", end, days);
            const mine = followerSeries(index, a.id, [p.now[0], p.now.at(-1)!]);
            const now = mine[1] ?? a.followers;
            const gained = mine[0] !== null && now !== null ? now - mine[0] : null;
            return {
              key: a.id,
              cells: [
                <PageName key="n" kind={a.kind} name={`${KIND[a.kind].name} · ${a.handle ?? a.name}`} />,
                isSocial && now !== null ? compact(now) : "·",
                gained === null ? "·" : `${gained >= 0 ? "+" : "−"}${full(Math.abs(gained))}`,
                `${compact(main.now)} ${isSocial ? "views" : a.kind === "website" ? "visits" : "clicks"}`,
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
