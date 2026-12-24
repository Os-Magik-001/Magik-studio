import Link from "next/link";
import { RateList } from "@/components/analytics/rate-list";
import { Delta, IconChip, NumberTable, PageName, TinySpark } from "@/components/analytics/figures";
import { NoStats } from "@/components/analytics/no-stats";
import { PostTile } from "@/components/analytics/posts";
import { Bars, Line, Onward, Tiles, Title, Trends } from "@/components/analytics/sheet";
import { surfacesOf, viewersOf } from "@/lib/analytics/audience";
import { postCards } from "@/lib/analytics/cards";
import { periods, score, series, total, within } from "@/lib/analytics/compute";
import { numbers } from "@/lib/analytics/format";
import { hasNumbers, headlines } from "@/lib/analytics/headline";
import { RATES, rateOver } from "@/lib/analytics/rates";
import { summary } from "@/lib/analytics/summary";
import { daysEnding, shortDay } from "@/lib/analytics/time";
import { TONE } from "@/lib/analytics/tones";
import { KIND } from "@/lib/analytics/types";
import { PageChips } from "./page-chips";
import { TIP_STYLE, seriesName, versus, type Ctx } from "./view";
import { WORDS, words } from "./words";

// Enough posts for their rates to say something.
const FEW = 3;

// The first screen: the period's numbers, its curve against the period before, what decides the
// views, the posts that did best, and what to do first.
export async function Overview({ ctx }: { ctx: Ctx }) {
  const { board, days, t } = ctx;
  const { compact, full } = numbers(t.lang);
  const { index, end, active } = board;
  const social = active.filter((a) => KIND[a.kind].social);
  const chosen = social.find((a) => a.id === ctx.page);
  const shown = chosen ? [chosen] : social;
  const ids = shown.map((a) => a.id);
  const p = periods(end, days);
  const vs = versus(days, t);

  const { heads, tiles, trends } = summary(index, shown, end, days, ["views", "reach", "interactions", "followers", "profile_visits", "link_clicks"], t);
  const views = heads.find((h) => h.key === "views");

  const mine = board.placed.filter((x) => ids.includes(x.account_id));
  const now = within(mine, p.now);
  const was = within(mine, p.before);
  const best = await postCards([...now].sort((a, b) => score(b) - score(a)).slice(0, 6), within(mine, daysEnding(end, 90)), new Map(social.map((a) => [a.id, a])), t);
  const rates = now.length >= FEW ? RATES.flatMap((key) => {
    const value = rateOver(now.map((x) => x.metrics), key);
    return value === null ? [] : [{ key, value, usual: was.length >= FEW ? rateOver(was.map((x) => x.metrics), key) : null }];
  }) : [];

  // Instagram says who saw its posts, and on what.
  const insta = shown.find((a) => a.kind === "instagram");
  const lists = insta && board.numbers.lists[insta.id];
  const viewers = viewersOf(lists, days, t);
  const surfaces = surfacesOf(lists, days, t);
  const onInsta = shown.length > 1 ? "Instagram" : undefined;

  const web = active.filter((a) => a.kind === "website").map((a) => a.id);
  const visits = total(index, web, "sessions", end, days);
  const found = active.filter((a) => a.kind === "search").map((a) => a.id);
  const clicks = total(index, found, "clicks", end, days);

  // Three different kinds of advice, the weightiest first.
  const kinds = new Set<string>();
  const tips = board.advice.tips.filter((tip) => !kinds.has(tip.id.split(":")[0]) && !!kinds.add(tip.id.split(":")[0])).slice(0, 3);

  const middle = Math.floor((days - 1) / 2);
  const labels = p.now.map((day) => shortDay(day, t.lang));

  return (
    <div className="flex flex-col gap-12">
      {social.length > 1 && <PageChips ctx={ctx} pages={social} chosen={chosen?.id} />}

      {social.length > 0 && !hasNumbers(heads) && <NoStats title={t("No stats yet", "Aucune statistique pour l'instant")}>{t("The first numbers appear here as soon as they arrive.", "Les premiers chiffres s'affichent ici dès qu'ils arrivent.")}</NoStats>}
      {!social.length && <p className="py-6 text-center text-[14.5px] text-muted">{t("Connect Instagram, Facebook or YouTube to see this.", "Connectez Instagram, Facebook ou YouTube pour voir ceci.")}</p>}

      {hasNumbers(heads) && (
        <div className="grid items-start gap-x-16 gap-y-12 @min-[60rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-12">
            <section>
              <Title note={vs} words={words(t, WORDS.views, WORDS.viewers_day, WORDS.interactions, WORDS.followers, WORDS.profile_visits, WORDS.link_clicks)}>
                {t("Summary", "Résumé")}
              </Title>
              <Tiles tiles={tiles} className={tiles.length % 3 === 0 ? "@min-[40rem]:grid-cols-3" : tiles.length === 4 ? "@min-[40rem]:grid-cols-4" : undefined} />
            </section>
            {trends.length > 0 && (
              <section>
                <Title words={[{ term: t("This period", "Cette période"), text: t(`Each of the last ${days} days.`, `Chacun des ${days} derniers jours.`) }, { term: t("The period before", "La période d'avant"), text: t(`The ${days} days before, day against day.`, `Les ${days} jours d'avant, jour contre jour.`) }]}>{t("Views over time", "Vues au fil du temps")}</Title>
                <Trends
                  metrics={trends}
                  labels={labels}
                  ticks={[0, middle, days - 1].map((i) => ({ at: i, label: labels[i] }))}
                  names={{ main: t("This period", "Cette période"), usual: t("The period before", "La période d'avant"), before: true }}
                  height={240}
                  empty={t("The curve appears in a few days.", "La courbe apparaît dans quelques jours.")}
                  describe={t(`Per day over the last ${days} days. Use the arrow keys to read each day.`, `Par jour sur les ${days} derniers jours. Utilisez les flèches pour lire chaque jour.`)}
                />
                {views?.value != null && (
                  <ul className="mt-4">
                    <Line label={t("Views", "Vues")} value={full(views.value)} parts={shown.length > 1 ? shown.map((a) => ({ label: seriesName(a, social, t), value: full(total(index, [a.id], "views", end, days).now) })) : undefined} />
                    <Line label={t("Posts published", "Publications")} value={full(now.length)} />
                    {web.length > 0 && <Line label={t("Website visits", "Visites du site")} value={compact(visits.now)} href={ctx.link({ tab: "website" })} />}
                    {found.length > 0 && <Line label={t("Clicks from Google", "Clics depuis Google")} value={compact(clicks.now)} href={ctx.link({ tab: "website" })} />}
                  </ul>
                )}
              </section>
            )}
            {viewers.length > 0 && (
              <section>
                <Title note={onInsta} words={words(t, WORDS.viewers_followers)}>
                  {t("Who viewed your posts", "Qui a vu vos publications")}
                </Title>
                <Bars rows={viewers} />
              </section>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-12">
            {rates.length > 0 && (
              <section>
                <Title note={t(`Your ${now.length} posts of the period`, `Vos ${now.length} publications de la période`)} words={words(t, ...rates.map((r) => WORDS[`rate_${r.key}` as const]))} foot={t("Higher or lower than the period before.", "Plus élevé ou plus bas que la période d'avant.")}>
                  {t("What impacts your views", "Ce qui influence vos vues")}
                </Title>
                <RateList rates={rates} t={t} />
              </section>
            )}
            {surfaces.length > 0 && (
              <section>
                <Title note={onInsta} words={words(t, WORDS.surfaces)}>
                  {t("Where your views come from", "D'où viennent vos vues")}
                </Title>
                <Bars rows={surfaces} />
              </section>
            )}
          </div>
        </div>
      )}

      {best.length > 0 && (
        <section>
          <Title
            aside={
              <Link href={ctx.link({ tab: "content" })} className="text-[14.5px] font-semibold text-accent hover:underline">
                {t(`See all ${now.length}`, `Tout voir (${now.length})`)}
              </Link>
            }
          >
            {t("Most viewed", "Les plus vues")}
          </Title>
          <div className="grid grid-cols-2 gap-3 @min-[32rem]:grid-cols-3 @min-[60rem]:grid-cols-6">
            {best.map((post) => (
              <PostTile key={post.id} post={post} showPage={shown.length > 1} />
            ))}
          </div>
        </section>
      )}

      <section>
        <Title>{t("What to do first", "Par quoi commencer")}</Title>
        {tips.length ? (
          <ol className="grid gap-x-12 gap-y-6 @min-[60rem]:grid-cols-3">
            {tips.map((tip) => {
              const look = TIP_STYLE[tip.group];
              return (
                <li key={tip.id} className="flex gap-3.5">
                  <IconChip icon={<look.icon />} tone={TONE[look.tone]} size={44} />
                  <div className="min-w-0">
                    <p className="text-[15.5px] leading-snug font-semibold text-ink">{tip.title}</p>
                    <p className="mt-1 text-[14px] leading-snug text-muted">{tip.action}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-[14px] text-muted">{t("Tips appear after a few weeks of posts.", "Les conseils arrivent après quelques semaines de publications.")}</p>
        )}
        <div className="mt-5 max-w-[420px]">
          <Onward href={ctx.link({ tab: "plan" })}>{t("The full plan", "Le plan complet")}</Onward>
        </div>
      </section>

      <section>
        <Title>{t("Your pages", "Vos pages")}</Title>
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
                <TinySpark key="s" values={series(index, [a.id], metric, p.now)} color="var(--line)" />,
                main.change === null ? "·" : <Delta key="d" change={main.change} />,
                isSocial ? compact(total(index, [a.id], "interactions", end, days).now) : "·",
                isSocial ? full(within(board.placed.filter((x) => x.account_id === a.id), p.now).length) : "·",
              ],
            };
          })}
        />
      </section>
    </div>
  );
}
