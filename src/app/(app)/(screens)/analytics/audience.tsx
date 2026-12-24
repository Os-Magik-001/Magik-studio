import { BarTabs, Bars, Tiles, Title, type TileData } from "@/components/analytics/sheet";
import { audienceGroups, surfacesOf, viewersOf } from "@/lib/analytics/audience";
import { numbers } from "@/lib/analytics/format";
import { headlines } from "@/lib/analytics/headline";
import { KIND } from "@/lib/analytics/types";
import { PageChips } from "./page-chips";
import type { Ctx } from "./view";
import { WORDS, words } from "./words";

const LISTS = ["ages", "cities", "countries", "viewers:7", "viewers:28", "viewers:90"];

// Who sees a page's posts, and who follows it.
export function Audience({ ctx }: { ctx: Ctx }) {
  const { board, days, t } = ctx;
  const { compact, full } = numbers(t.lang);
  const social = board.active.filter((a) => KIND[a.kind].social);
  const lists = board.numbers.lists;
  const told = social.filter((a) => LISTS.some((k) => (lists[a.id]?.[k] ?? []).length));
  const page = told.find((a) => a.id === ctx.page) ?? told[0];
  if (!page) {
    return <p className="py-10 text-center text-[14.5px] text-muted">{social.length ? t("Nothing yet. Instagram shares this from 100 followers.", "Rien pour l'instant. Instagram le montre à partir de 100 abonnés.") : t("Connect Instagram or YouTube to see this.", "Connectez Instagram ou YouTube pour voir ceci.")}</p>;
  }
  const viewers = viewersOf(lists[page.id], days, t);
  const surfaces = surfacesOf(lists[page.id], days, t);
  // Instagram names its largest places only: shares are out of all its followers.
  const groups = audienceGroups(lists[page.id], t, page.kind === "instagram" ? page.followers : null);
  const [people] = headlines(board.index, [page], board.end, days, ["followers"], false);
  const tiles: TileData[] = people?.value != null ? [{ label: t(KIND[page.kind].audience), value: compact(people.value) }, ...(people.gained != null ? [{ label: t(`Won in ${days} days`, `Gagnés en ${days} jours`), value: `${people.gained >= 0 ? "+" : "−"}${full(Math.abs(people.gained))}` }] : [])].map((x) => ({ ...x, label: x.label[0].toUpperCase() + x.label.slice(1) })) : [];
  const last = t(`Last ${days} days`, `${days} derniers jours`);
  return (
    <div className="flex flex-col gap-10">
      {told.length > 1 && <PageChips ctx={ctx} pages={told} chosen={page.id} all={false} />}
      <div className="grid items-start gap-x-16 gap-y-12 @min-[54rem]:grid-cols-2">
        <div className="flex flex-col gap-12">
          {tiles.length > 0 && (
            <section>
              <Title words={words(t, WORDS.followers)}>{t("Followers", "Abonnés")}</Title>
              <Tiles tiles={tiles} />
            </section>
          )}
          {viewers.length > 0 && (
            <section>
              <Title note={last} words={words(t, WORDS.viewers_followers)}>
                {t("Who viewed your posts", "Qui a vu vos publications")}
              </Title>
              <Bars rows={viewers} />
            </section>
          )}
          {surfaces.length > 0 && (
            <section>
              <Title note={last} words={words(t, WORDS.surfaces)}>
                {t("Where your views come from", "D'où viennent vos vues")}
              </Title>
              <Bars rows={surfaces} />
            </section>
          )}
        </div>
        {groups.length > 0 && (
          <section>
            <Title words={words(t, WORDS.audience)}>{t("Audience details", "Détails de l'audience")}</Title>
            <BarTabs key={page.id} groups={groups} label={t("Audience details", "Détails de l'audience")} />
          </section>
        )}
      </div>
    </div>
  );
}
