import Link from "next/link";
import { ArrowRight, LayoutGrid, Sparkles, Trophy } from "lucide-react";
import { HeadlineBoard } from "@/components/analytics/insights";
import { Delta, IconChip, NumberTable, PageName, Panel, StatTile, TinySpark } from "@/components/analytics/figures";
import { NoStats } from "@/components/analytics/no-stats";
import { PostTile } from "@/components/analytics/posts";
import { postCards } from "@/lib/analytics/cards";
import { periods, score, series, total, within } from "@/lib/analytics/compute";
import { numbers } from "@/lib/analytics/format";
import { hasNumbers, headlines } from "@/lib/analytics/headline";
import { daysEnding, shortDay } from "@/lib/analytics/time";
import { TONE } from "@/lib/analytics/tones";
import { KIND } from "@/lib/analytics/types";
import { PageChips } from "./page-chips";
import { TIP_STYLE, seriesName, versus, type Ctx } from "./view";

// The first screen: the headline numbers of the period, each with its curve, the posts that did
// best, the three things to do first, and each page on one line.
export async function Overview({ ctx }: { ctx: Ctx }) {
  const { board, days, t } = ctx;
  const { compact, full } = numbers(t.lang);
  const { index, end, active } = board;
  const social = active.filter((a) => KIND[a.kind].social);
  const chosen = social.find((a) => a.id === ctx.page);
  const shown = chosen ? [chosen] : social;
  const ids = new Set(shown.map((a) => a.id));
  const p = periods(end, days);
  const labels = p.now.map((day) => shortDay(day, t.lang));
  const vs = versus(days, t);

  const numbersNow = headlines(index, shown, end, days, ["views", "reach", "interactions", "followers", "profile_visits", "link_clicks"], true);
  const names = Object.fromEntries(social.map((a) => [a.id, { name: seriesName(a, social, t), color: KIND[a.kind].color }]));

  const mine = board.placed.filter((x) => ids.has(x.account_id));
  const now = within(mine, p.now);
  const best = await postCards([...now].sort((a, b) => score(b) - score(a)).slice(0, 6), within(mine, daysEnding(end, 90)), new Map(social.map((a) => [a.id, a])), t);
  const before = within(mine, p.before).length;
  const web = active.filter((a) => a.kind === "website").map((a) => a.id);
  const visits = total(index, web, "sessions", end, days);
  const found = active.filter((a) => a.kind === "search").map((a) => a.id);
  const clicks = total(index, found, "clicks", end, days);

  // Three different kinds of advice, the weightiest first.
  const kinds = new Set<string>();
  const tips = board.advice.tips.filter((tip) => !kinds.has(tip.id.split(":")[0]) && !!kinds.add(tip.id.split(":")[0])).slice(0, 3);

  return (
    <div className="flex flex-col gap-5">
      {social.length > 1 && <PageChips ctx={ctx} pages={social} chosen={chosen?.id} />}

      {social.length > 0 && !hasNumbers(numbersNow) && (
        <section className="lg rounded-[26px]">
          <NoStats title={t("No stats yet", "Aucune statistique pour l'instant")}>{t("The first numbers appear here as soon as they arrive.", "Les premiers chiffres s'affichent ici dès qu'ils arrivent.")}</NoStats>
        </section>
      )}
      {hasNumbers(numbersNow) && (
        <section className="lg rounded-[26px] p-4 @min-[40rem]:p-5">
          <HeadlineBoard
            headlines={numbersNow}
            names={names}
            labels={labels}
            height={280}
            versus={vs}
            table
            describe={t(`Per day over the last ${days} days. Use the arrow keys to read each day.`, `Par jour sur les ${days} derniers jours. Utilisez les flèches pour lire chaque jour.`)}
          />
        </section>
      )}
      {!social.length && (
        <Panel title={t("Social pages", "Réseaux sociaux")}>
          <p className="py-6 text-center text-[13px] text-muted">{t("Connect Instagram, Facebook or YouTube to see this.", "Connectez Instagram, Facebook ou YouTube pour voir ceci.")}</p>
        </Panel>
      )}

      {best.length > 0 && (
        <section className="lg rounded-[26px] p-5" style={{ "--tint": TONE.yellow } as React.CSSProperties}>
          <div className="mb-4 flex items-center gap-3">
            <IconChip icon={<Trophy />} tone="yellow" size={30} />
            <h3 className="flex-1 text-[15.5px] font-semibold tracking-[-0.015em] text-ink">{t("Most viewed", "Les plus vues")}</h3>
            <Link href={ctx.link({ tab: "content" })} className="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">
              {t(`All ${now.length}`, `Toutes (${now.length})`)} <ArrowRight size={13} aria-hidden />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 @min-[32rem]:grid-cols-3 @min-[60rem]:grid-cols-6">
            {best.map((post) => (
              <PostTile key={post.id} post={post} showPage={shown.length > 1} />
            ))}
          </div>
        </section>
      )}

      <div className={web.length + found.length > 0 ? "grid gap-5 @min-[60rem]:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]" : "grid gap-5"}>
        <Panel icon={<Sparkles />} tone="accent" title={t("What to do first", "Par quoi commencer")}>
          {tips.length ? (
            <ol className={web.length + found.length > 0 ? "flex flex-col gap-2.5" : "grid gap-2.5 @min-[60rem]:grid-cols-3"}>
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
        {web.length + found.length > 0 && (
          <div className="flex flex-col gap-3 @max-[60rem]:grid @max-[60rem]:grid-cols-2 [&>*]:flex-1">
            <StatTile icon={<LayoutGrid />} tone="orange" label={t("Posts published", "Publications")} value={full(now.length)} change={before ? (now.length - before) / before : null} versus={vs} />
            {web.length > 0 && <StatTile kind="website" label={t("Website visits", "Visites du site")} value={compact(visits.now)} change={visits.change} versus={vs} spark={visits.series} />}
            {found.length > 0 && <StatTile kind="search" label={t("Clicks from Google", "Clics depuis Google")} value={compact(clicks.now)} change={clicks.change} versus={vs} spark={clicks.series} />}
          </div>
        )}
      </div>

      <Panel icon={<LayoutGrid />} tone="aqua" title={t("Your pages", "Vos pages")}>
        <NumberTable
          head={[{ label: t("Page", "Page") }, { label: t("Followers", "Abonnés") }, { label: t("Gained", "Gagnés") }, { label: t("Views or visits", "Vues ou visites") }, { label: t("Trend", "Tendance") }, { label: t("Change", "Variation"), title: vs }, { label: t("Interactions", "Interactions") }, { label: t("Posts", "Publications") }]}
          rows={active.map((a) => {
            const isSocial = KIND[a.kind].social;
            const metric = isSocial ? "views" : a.kind === "website" ? "sessions" : "clicks";
            const main = total(index, [a.id], metric, end, days);
            const [people] = isSocial ? headlines(index, [a], end, days, ["followers"], false) : [];
            const last = people?.value ?? null;
            const gained = people?.gained ?? null;
            return {
              key: a.id,
              cells: [
                <span key="n" className="flex min-w-0 items-center gap-2.5">
                  <PageName kind={a.kind} name={a.handle ?? a.name} />
                  <span className="hidden text-[12px] text-muted @min-[60rem]:inline">{t(KIND[a.kind].name)}</span>
                </span>,
                isSocial && last !== null ? <span className="font-semibold text-ink">{compact(last)}</span> : "·",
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
