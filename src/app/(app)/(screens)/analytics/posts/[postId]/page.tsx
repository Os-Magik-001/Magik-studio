import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bookmark, ChevronLeft, ExternalLink, Heart, MessageCircle, Play, Repeat2, Send } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { requireApp } from "@/lib/brand-server";
import { audienceGroups, viewersOf } from "@/lib/analytics/audience";
import { numbers } from "@/lib/analytics/format";
import { loadPost } from "@/lib/analytics/post";
import { clock, shortDay } from "@/lib/analytics/time";
import { KIND, scopeParam } from "@/lib/analytics/types";
import { getT } from "@/lib/i18n-server";
import { LinkButton, cx } from "@/components/ui";
import { PageFace } from "@/components/analytics/page-face";
import { PostPicture } from "@/components/analytics/posts";
import { RateList } from "@/components/analytics/rate-list";
import { BarTabs, Bars, Line, Onward, Tabs, Tiles, Title, TrendChart, Trends, type TileData } from "@/components/analytics/sheet";
import { WindowPage } from "@/components/desktop/window-page";
import { ExampleNote } from "../../example-note";
import { WORDS, words } from "../../words";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Post · Analytics", "Publication · Statistiques") };
}

// One post, laid out as Instagram lays out its insights: the picture and its counts, then
// Overview, Engagement and Audience. What Instagram keeps to itself (how long a reel is watched,
// where its views come from, who saw it) is never made up: Facebook's number stands in when the
// video is there too, and says so; else a line leads to Instagram.
export default async function PostPage({ params }: { params: Promise<{ postId: string }> }) {
  await requireApp("analytics");
  const viewer = await requireRole("admin", "editor", "client");
  const { postId } = await params;
  const t = await getT();
  const data = await loadPost(viewer, postId);
  if (!data) notFound();
  const { post, account, usual, growth, rates, lists, twin } = data;
  const m = post.metrics;
  const { compact, full, pct, duration, times } = numbers(t.lang);
  const back = `/analytics?${new URLSearchParams({ for: scopeParam(data.scope), tab: "content", ...(data.example ? { example: "1" } : {}) })}`;
  const reel = post.kind === "reel" || post.kind === "short";
  const video = reel || post.kind === "video";
  const instagram = account.kind === "instagram";
  const place = t(KIND[account.kind].name);
  // "this reel", "your usual reel": the post's own name in a sentence.
  const what = reel ? { one: t("This reel", "Ce reel"), usual: t("Your usual reel", "Votre reel habituel"), your: t("your reel", "votre reel") } : video ? { one: t("This video", "Cette vidéo"), usual: t("Your usual video", "Votre vidéo habituelle"), your: t("your video", "votre vidéo") } : { one: t("This post", "Cette publication"), usual: t("Your usual post", "Votre publication habituelle"), your: t("your post", "votre publication") };

  // Put on Facebook too: its numbers there beside Instagram's.
  const there = m.facebook_views ? m.facebook_views : 0;
  const across = there > 0;
  const split = (here: number, both: number | undefined) => (across && both !== undefined && both >= here ? { value: full(both), parts: [{ label: "Instagram", value: full(here) }, { label: "Facebook", value: full(both - here) }] } : { value: full(here) });
  const against = (now: number | undefined, key: Parameters<typeof usual>[0]) => {
    const u = usual(key);
    return now !== undefined && u ? (now - u) / u : null;
  };

  const counts = [
    { label: t("Likes", "J'aime"), value: m.likes, icon: <Heart /> },
    { label: t("Comments", "Commentaires"), value: m.comments, icon: <MessageCircle /> },
    { label: t("Reposts", "Republications"), value: m.reposts, icon: <Repeat2 /> },
    { label: t("Shares", "Partages"), value: m.shares, icon: <Send /> },
    { label: t("Saves", "Enregistrements"), value: m.saves, icon: <Bookmark /> },
  ].filter((c): c is typeof c & { value: number } => c.value !== undefined);

  const viewers = across ? (m.total_reach ?? m.reach) : m.reach;
  const tiles = (
    [
      m.views !== undefined && { label: t("Views", "Vues"), value: compact(m.views + there), change: against(m.views, "views") },
      viewers !== undefined && { label: t("Viewers", "Spectateurs"), value: compact(viewers), change: against(m.reach, "reach") },
      m.avg_watch_seconds !== undefined && { label: t("Average watch time", "Visionnage moyen"), value: duration(m.avg_watch_seconds), change: against(m.avg_watch_seconds, "avg_watch_seconds") },
      m.follows !== undefined && { label: t("Follows", "Abonnements"), value: full(m.follows) },
      m.interactions !== undefined && { label: t("Interactions", "Interactions"), value: compact(m.interactions), change: against(m.interactions, "interactions") },
      m.watch_minutes !== undefined && { label: t("Total watch time", "Visionnage total"), value: duration(m.watch_minutes * 60) },
    ] as (TileData | false)[]
  )
    .filter((x): x is TileData => !!x)
    .slice(0, 4);

  // The curve since it went out, by the hour or by the day.
  const hour = growth.unit === "hour";
  const step = (i: number) => (i === 0 ? t("When posted", "À la sortie") : hour ? `${i} h` : t(`Day ${i}`, `Jour ${i}`));
  const mark = (i: number) => (i === 0 ? "0" : hour ? `${i} h` : t(`${i} d`, `${i} j`));
  const middle = Math.round(growth.span / 2);
  const trends = (
    [
      ["views", t("Views", "Vues")],
      ["reach", t("Viewers", "Spectateurs")],
      ["interactions", t("Interactions", "Interactions")],
    ] as const
  )
    .filter(([key]) => m[key] !== undefined)
    .map(([key, label]) => ({ key, label, main: growth.points > (hour ? 0 : 1) ? growth[key] : growth[key].map(() => null), usual: growth.usual[key] }));

  const curve = m.curve ?? twin?.curve;
  const length = post.seconds;
  // Along the video: its seconds when its length is known, else how far through it.
  const second = (share: number) => (length ? `${Math.floor((length * share) / 60)}:${String(Math.round(length * share) % 60).padStart(2, "0")}` : pct(share, 0));

  const seen = m.follower_views !== undefined ? m : twin?.follower_views !== undefined ? twin : null;
  const seenSum = seen ? (seen.follower_views ?? 0) + (seen.other_views ?? 0) : 0;
  const pageViewers = viewersOf(lists, 28, t);
  const groups = audienceGroups(lists, t);
  const cover = (size: string) => (
    <span className={cx("on-picture relative mx-auto block overflow-hidden rounded-[10px] bg-tile", reel ? "aspect-[9/16]" : "aspect-[4/5]", size)}>
      <PostPicture src={data.picture} caption={post.caption ?? ""} kind={post.kind} seed={post.id} />
    </span>
  );

  const overview = (
    <div className="flex flex-col gap-10">
      <section>
        <Title note={across ? t("Also on Facebook", "Aussi publié sur Facebook") : undefined} words={words(t, WORDS.views, WORDS.viewers, ...(video ? [WORDS.watch] : []), ...(m.follows !== undefined ? [WORDS.follows] : []), WORDS.interactions)} foot={t("The small percentage compares it with your usual post of the same kind.", "Le petit pourcentage compare avec votre publication habituelle du même type.")}>
          {t("Summary", "Résumé")}
        </Title>
        <Tiles tiles={tiles} />
      </section>

      {trends.length > 0 && (
        <section>
          <Title note={across ? t("The curve only counts views on Instagram", "La courbe ne compte que les vues sur Instagram") : undefined} words={[{ term: what.one, text: t("Its total so far, since it went out.", "Son total, depuis sa sortie.") }, { term: what.usual, text: t("What your posts of the same kind usually have at the same age, over 90 days.", "Ce que vos publications du même type ont d'habitude au même âge, sur 90 jours.") }]}>
            {t("Views over time", "Vues au fil du temps")}
          </Title>
          <Trends
            metrics={trends}
            labels={Array.from({ length: growth.span + 1 }, (_, i) => step(i))}
            ticks={[0, middle, growth.span].map((i) => ({ at: i, label: mark(i) }))}
            names={{ main: what.one, usual: what.usual }}
            empty={growth.open ? t("Its curve starts tomorrow.", "Sa courbe commence demain.") : t("This post was out before the page was connected.", "Cette publication est sortie avant la connexion de la page.")}
            describe={t("Total so far since the post went out. Use the arrow keys to read it step by step.", "Total depuis la sortie de la publication. Utilisez les flèches pour la lire pas à pas.")}
          />
          <ul className="mt-4">
            {m.views !== undefined && <Line label={t("Views", "Vues")} {...split(m.views, across ? m.views + there : undefined)} />}
          </ul>
        </section>
      )}

      {rates.length > 0 && (
        <section>
          <Title note={reel ? t("In order of importance to reach.", "Par ordre d'importance pour la portée.") : undefined} words={words(t, ...rates.map((r) => WORDS[`rate_${r.key}` as const]))} foot={t("Higher or lower than your usual post of the same kind.", "Plus élevé ou plus bas que votre publication habituelle du même type.")}>
            {t("What impacts your views", "Ce qui influence vos vues")}
          </Title>
          <RateList rates={rates} t={t} />
        </section>
      )}

      {video && curve && (
        <section>
          <Title note={instagram ? t("Measured on Facebook, where it is posted too", "Mesuré sur Facebook, où il est aussi publié") : undefined} words={[{ term: t("How long people watched", "Durée de visionnage"), text: t("The share of viewers still watching at each moment. Where it drops, people leave.", "La part des spectateurs encore là à chaque moment. Là où ça baisse, les gens partent.") }]}>
            {t(`How long people watched ${what.your}`, `Combien de temps on a regardé ${what.your}`)}
          </Title>
          <span className="relative mx-auto block w-fit">
            {cover("w-[96px]")}
            <Play size={24} strokeWidth={2} aria-hidden className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 fill-black/20 text-[#fff]" />
          </span>
          <TrendChart share main={curve} height={150} labels={curve.map((_, i) => second(i / (curve.length - 1)))} ticks={[{ at: 0, label: second(0) }, { at: curve.length - 1, label: second(1) }]} describe={t("Share of viewers left at each moment of the video.", "Part des spectateurs encore là à chaque moment de la vidéo.")} />
        </section>
      )}

      {post.url && (
        <section>
          <Title>{instagram && reel ? t("More on Instagram", "Plus sur Instagram") : place}</Title>
          <Onward icon={<ExternalLink />} href={post.url} outside>
            {instagram && reel ? t("Sources of views and who saw it", "Sources des vues et qui l'a vu") : t(`Open on ${place}`, `Ouvrir sur ${place}`)}
          </Onward>
        </section>
      )}
    </div>
  );

  const engagement = (
    <div className="flex flex-col gap-10">
      {(m.profile_visits !== undefined || m.follows !== undefined) && (
        <section>
          <Title words={words(t, WORDS.profile_visits, WORDS.follows)}>{t("Actions after viewing", "Actions après l'avoir vue")}</Title>
          <ul>
            {m.profile_visits !== undefined && <Line label={t("Profile visits", "Visites du profil")} value={full(m.profile_visits)} />}
            {m.follows !== undefined && <Line label={t("Follows", "Abonnements")} value={full(m.follows)} />}
          </ul>
        </section>
      )}
      <section>
        <Title words={words(t, WORDS.likes, WORDS.comments, WORDS.reposts, WORDS.shares, WORDS.saves)}>{t("Interactions", "Interactions")}</Title>
        <ul>
          {m.likes !== undefined && <Line label={account.kind === "facebook" || across ? t("Likes and reactions", "J'aime et réactions") : t("Likes", "J'aime")} {...split(m.likes, m.total_likes)} />}
          {m.comments !== undefined && <Line label={t("Comments", "Commentaires")} {...split(m.comments, m.total_comments)} />}
          {m.reposts !== undefined && <Line label={t("Reposts", "Republications")} value={full(m.reposts)} />}
          {m.shares !== undefined && <Line label={t("Shares", "Partages")} value={full(m.shares)} />}
          {m.saves !== undefined && <Line label={t("Saves", "Enregistrements")} value={full(m.saves)} />}
        </ul>
        {!counts.length && <p className="text-[14px] text-muted">{t("Nothing yet.", "Rien pour l'instant.")}</p>}
      </section>
    </div>
  );

  const audience = (
    <div className="flex flex-col gap-10">
      {seenSum > 0 && (
        <section>
          <Title note={instagram ? t("Measured on Facebook, where it is posted too", "Mesuré sur Facebook, où il est aussi publié") : undefined} words={words(t, WORDS.viewers_followers)}>
            {t(`Who viewed ${what.your}`, `Qui a vu ${what.your}`)}
          </Title>
          <Bars rows={[{ label: t("Followers", "Abonnés"), share: (seen!.follower_views ?? 0) / seenSum }, { label: t("Non-followers", "Non-abonnés"), share: (seen!.other_views ?? 0) / seenSum, second: true }]} />
        </section>
      )}
      {pageViewers.length > 0 && (
        <section>
          <Title note={t(`Everything ${account.handle ?? account.name} posted, last 28 days`, `Tout ce que ${account.handle ?? account.name} a publié, 28 derniers jours`)} words={words(t, WORDS.viewers_followers)} foot={instagram ? t("Instagram doesn't share this post by post with other apps.", "Instagram ne donne pas ce chiffre publication par publication aux autres applications.") : undefined}>
            {t("Who viewed your posts", "Qui a vu vos publications")}
          </Title>
          <Bars rows={pageViewers} />
        </section>
      )}
      {groups.length > 0 && (
        <section>
          <Title note={t("The page's followers", "Les abonnés de la page")} words={words(t, WORDS.audience)}>
            {t("Audience details", "Détails de l'audience")}
          </Title>
          <BarTabs groups={groups} label={t("Audience details", "Détails de l'audience")} />
        </section>
      )}
      {seenSum <= 0 && !pageViewers.length && !groups.length && <p className="py-10 text-center text-[14.5px] text-muted">{instagram ? t("Instagram shares this from 100 followers.", "Instagram le montre à partir de 100 abonnés.") : t(`${place} doesn't share this.`, `${place} ne donne pas ces chiffres.`)}</p>}
    </div>
  );

  return (
    <WindowPage>
      <div className="sheet">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Link href={back} aria-label={t("All posts", "Toutes les publications")} title={t("All posts", "Toutes les publications")} className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-tile">
            <ChevronLeft size={26} strokeWidth={2.2} aria-hidden />
          </Link>
          <h1 className="text-[17px] font-bold tracking-[-0.02em] text-ink">{reel ? t("Reel insights", "Statistiques du reel") : video ? t("Video insights", "Statistiques de la vidéo") : t("Post insights", "Statistiques de la publication")}</h1>
          {post.url ? (
            <LinkButton href={post.url} target="_blank" rel="noreferrer" variant="ghost" aria-label={t(`Open on ${place}`, `Ouvrir sur ${place}`)} title={t(`Open on ${place}`, `Ouvrir sur ${place}`)} className="!h-11 !w-11 !px-0">
              <ExternalLink size={19} aria-hidden />
            </LinkButton>
          ) : (
            <span className="w-11" />
          )}
        </div>
        {data.example && <ExampleNote leave={`/analytics?for=${scopeParam(data.scope)}`} />}

        <div className="mx-auto grid max-w-[1080px] items-start gap-x-14 gap-y-3 @min-[54rem]:grid-cols-[300px_minmax(0,1fr)]">
          <div className="flex flex-col gap-5 @min-[54rem]:sticky @min-[54rem]:top-4">
            {cover("w-[132px] @min-[54rem]:w-[212px]")}
            {counts.length > 0 && (
              <dl className="mx-auto flex w-full max-w-[420px] justify-around">
                {counts.map((c) => (
                  <div key={c.label} title={c.label} className="flex flex-col items-center gap-2">
                    <dt>
                      <span className="sr-only">{c.label}</span>
                      <span aria-hidden className="text-ink [&>svg]:h-6 [&>svg]:w-6 [&>svg]:stroke-[1.9]">
                        {c.icon}
                      </span>
                    </dt>
                    <dd className="text-[14px] leading-none font-bold text-ink tabular-nums">{compact(c.value)}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="hidden flex-col gap-3 border-t border-line pt-5 @min-[54rem]:flex">
              <p className="flex items-center gap-2.5">
                <PageFace src={data.face} name={account.name} kind={account.kind} size={34} />
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold text-ink">{account.handle ?? account.name}</span>
                  <span className="block text-[13px] text-muted">
                    {shortDay(post.day, t.lang)}, {clock(post.hour, 0, t.lang)}
                  </span>
                </span>
              </p>
              {post.caption?.trim() && <p className="line-clamp-4 text-[14px] leading-snug whitespace-pre-line text-ink-2">{post.caption.trim()}</p>}
              <p className="text-[13.5px] font-medium text-muted empty:hidden">
                {[
                  data.lift !== null && (data.lift >= 0.85 && data.lift < 1.15 ? t("In line with your usual post", "Comme d'habitude") : t(`${times(data.lift)} your usual post`, `${times(data.lift)} votre publication habituelle`)),
                  data.lift === null && data.early && t("Just posted", "Vient de sortir"),
                  data.rank && t(`#${data.rank.at} of ${data.rank.of} in 90 days`, `${data.rank.at}${data.rank.at === 1 ? "re" : "e"} sur ${data.rank.of} en 90 jours`),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </div>
          <Tabs
            label={t("Insights", "Statistiques")}
            items={[
              { key: "overview", label: t("Overview", "Aperçu"), body: overview },
              { key: "engagement", label: t("Engagement", "Engagement"), body: engagement },
              { key: "audience", label: t("Audience", "Audience"), body: audience },
            ]}
          />
        </div>
      </div>
    </WindowPage>
  );
}
