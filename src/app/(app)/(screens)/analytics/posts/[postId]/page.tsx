import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bookmark, ChevronLeft, Clock, ExternalLink, Eye, FastForward, Heart, Info, MessageCircle, Repeat2, Send, Timer, Trophy, UserPlus, Users } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { requireApp } from "@/lib/brand-server";
import { numbers } from "@/lib/analytics/format";
import { loadPost } from "@/lib/analytics/post";
import { clock, shortDay } from "@/lib/analytics/time";
import { TONE, type Tone } from "@/lib/analytics/tones";
import { KIND, POST_KIND, scopeParam } from "@/lib/analytics/types";
import { getT } from "@/lib/i18n-server";
import { LinkButton, cx } from "@/components/ui";
import { Delta, IconChip, Panel, SplitBar } from "@/components/analytics/figures";
import { MetricBoard, type BoardMetric } from "@/components/analytics/insights";
import { PageFace } from "@/components/analytics/page-face";
import { PostKindIcon, PostPicture } from "@/components/analytics/posts";
import { WindowPage } from "@/components/desktop/window-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Post · Analytics", "Publication · Statistiques") };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// One post, the way Instagram shows its insights: the video, its reactions, each number with the
// curve since it went out, and all of it against the page's usual post.
export default async function PostPage({ params }: { params: Promise<{ postId: string }> }) {
  await requireApp("analytics");
  const viewer = await requireRole("admin", "editor", "client");
  const { postId } = await params;
  const t = await getT();
  const data = UUID.test(postId) ? await loadPost(viewer, postId) : null;
  if (!data) notFound();
  const { post, account, usual, growth } = data;
  const m = post.metrics;
  const { compact, full, pct, duration, times } = numbers(t.lang);
  const kind = POST_KIND[post.kind];
  const back = `/analytics?${new URLSearchParams({ for: scopeParam(data.scope), tab: "content" })}`;
  const tall = post.kind === "reel" || post.kind === "short";

  const against = (now: number | undefined, key: Parameters<typeof usual>[0]) => {
    const u = usual(key);
    return now !== undefined && u ? (now - u) / u : null;
  };
  const line = (name: string, key: "views" | "reach" | "interactions", tone: Tone): BoardMetric["series"] => {
    const mark = { name: t("Usual post", "Publication habituelle"), color: "#8d8d95", values: growth.usual[key], quiet: true };
    if (growth.points < 2) return [];
    return [{ name, color: TONE[tone], values: growth[key] }, ...(mark.values.some((v) => v !== null) ? [mark] : [])];
  };
  const board: BoardMetric[] = (
    [
      { key: "views", label: t("Views", "Vues"), icon: <Eye />, tone: "blue" },
      { key: "reach", label: t("Reach", "Portée"), icon: <Users />, tone: "violet" },
      { key: "interactions", label: t("Interactions", "Interactions"), icon: <Heart />, tone: "pink" },
    ] as const
  )
    .filter((x) => m[x.key] !== undefined)
    .map((x) => ({ ...x, value: m[x.key]!, change: against(m[x.key], x.key), form: "line", series: line(x.label, x.key, x.tone) }));

  const reactions = [
    { label: t("Likes", "J'aime"), value: m.likes, icon: <Heart />, color: TONE.pink },
    { label: t("Comments", "Commentaires"), value: m.comments, icon: <MessageCircle />, color: TONE.blue },
    { label: t("Shares", "Partages"), value: m.shares, icon: <Send />, color: TONE.orange },
    { label: t("Saves", "Enregistrements"), value: m.saves, icon: <Bookmark />, color: TONE.violet },
    { label: t("Reposts", "Republications"), value: m.reposts, icon: <Repeat2 />, color: TONE.aqua },
  ].filter((r): r is typeof r & { value: number } => r.value !== undefined);

  const rate = m.interactions !== undefined && (m.views ?? m.reach) ? m.interactions / (m.views ?? m.reach)! : null;
  const facts = [
    { on: m.avg_watch_seconds !== undefined, icon: <Timer />, tone: "blue", label: t("Watched on average", "Visionnage moyen"), value: () => duration(m.avg_watch_seconds!), change: against(m.avg_watch_seconds, "avg_watch_seconds") },
    { on: m.skip_rate !== undefined, icon: <FastForward />, tone: "orange", label: t("Left within 3 s", "Partis avant 3 s"), value: () => pct(m.skip_rate!), change: against(m.skip_rate, "skip_rate"), lower: true },
    { on: m.retention !== undefined, icon: <Clock />, tone: "aqua", label: t("Share watched", "Part regardée"), value: () => pct(m.retention!), change: against(m.retention, "retention") },
    { on: m.watch_minutes !== undefined, icon: <Clock />, tone: "violet", label: t("Total watch time", "Visionnage total"), value: () => duration(m.watch_minutes! * 60), change: against(m.watch_minutes, "watch_minutes") },
    { on: m.follows !== undefined, icon: <UserPlus />, tone: "green", label: t("New followers", "Nouveaux abonnés"), value: () => full(m.follows!), change: null },
    { on: rate !== null, icon: <Heart />, tone: "pink", label: t("Reactions per 100 views", "Réactions pour 100 vues"), value: () => numbers(t.lang).decimal(rate! * 100), change: null },
  ].filter((f) => f.on);

  const compared = (
    [
      ["views", t("Views", "Vues"), compact],
      ["reach", t("Reach", "Portée"), compact],
      ["likes", t("Likes", "J'aime"), compact],
      ["comments", t("Comments", "Commentaires"), compact],
      ["shares", t("Shares", "Partages"), compact],
      ["saves", t("Saves", "Enregistrements"), compact],
      ["avg_watch_seconds", t("Watched on average", "Visionnage moyen"), duration],
    ] as const
  ).flatMap(([key, label, write]) => {
    const u = usual(key);
    const now = m[key];
    return now === undefined || !u ? [] : [{ key, label, now, usual: u, write }];
  });

  return (
    <WindowPage>
      <div className="relative isolate">
        <div aria-hidden className="lg-aurora" />
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link href={back} className="lg-row inline-flex h-9 items-center gap-1.5 rounded-full pr-4 pl-2.5 text-[13.5px] font-medium text-ink-2 hover:bg-white/[0.1] hover:text-ink">
            <ChevronLeft size={16} aria-hidden /> {t("All posts", "Toutes les publications")}
          </Link>
          {post.url && (
            <LinkButton href={post.url} target="_blank" rel="noreferrer" variant="secondary">
              {t("Open on", "Ouvrir sur")} {t(KIND[account.kind].name)} <ExternalLink size={14} aria-hidden />
            </LinkButton>
          )}
        </div>

        {account.sample && (
          <p className="mb-5 flex items-center gap-2.5 rounded-[16px] bg-info-soft px-4 py-3 text-[13px] text-ink">
            <Info size={16} aria-hidden className="shrink-0 text-info" /> {t("Example numbers, not real.", "Chiffres d'exemple, pas réels.")}
          </p>
        )}

        <div className="grid items-start gap-5 @min-[54rem]:grid-cols-[280px_minmax(0,1fr)] @min-[72rem]:grid-cols-[320px_minmax(0,1fr)]">
          <div className="flex flex-col gap-4 @min-[54rem]:sticky @min-[54rem]:top-0">
            <div className={cx("relative mx-auto w-full max-w-[200px] overflow-hidden rounded-[24px] bg-white/[0.06] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)] @min-[54rem]:max-w-none", tall ? "aspect-[9/16]" : "aspect-[4/5]")}>
              <PostPicture src={data.picture} caption={post.caption ?? ""} kind={post.kind} seed={post.id} />
              <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[24px] shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.25),inset_0_1px_0_rgba(255,255,255,0.2)]" />
              <span className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[12px] font-semibold text-white backdrop-blur-md">
                <PostKindIcon kind={post.kind} size={13} /> {t(kind.one)}
              </span>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-5">
            <header>
              <div className="flex items-center gap-3">
                <PageFace src={data.face} name={account.name} kind={account.kind} size={44} />
                <div className="min-w-0">
                  <p className="truncate text-[14.5px] font-semibold text-ink">{account.handle ?? account.name}</p>
                  <p className="text-[13px] text-muted">
                    {shortDay(post.day, t.lang)}, {clock(post.hour, 0, t.lang)}
                  </p>
                </div>
              </div>
              <h1 className="mt-4 line-clamp-4 max-w-[70ch] text-[19px] leading-[1.35] font-semibold tracking-[-0.015em] whitespace-pre-line text-ink">{post.caption?.trim() || t(kind.one)}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-2 empty:hidden">
                {data.lift !== null && (
                  <span className={cx("inline-flex h-7 items-center rounded-full px-3 text-[13px] font-semibold tabular-nums", data.lift >= 1.15 ? "bg-success-soft text-success" : data.lift < 0.85 ? "bg-danger-soft text-danger" : "bg-white/[0.08] text-ink-2")}>
                    {data.lift >= 0.85 && data.lift < 1.15 ? t("In line with your usual post", "Comme d'habitude") : t(`${times(data.lift)} your usual post`, `${times(data.lift)} votre publication habituelle`)}
                  </span>
                )}
                {data.lift === null && data.early && <span className="inline-flex h-7 items-center rounded-full bg-white/[0.08] px-3 text-[13px] font-medium text-ink-2">{t("Just posted", "Vient de sortir")}</span>}
                {data.rank && (
                  <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white/[0.08] px-3 text-[13px] font-medium text-ink-2 tabular-nums">
                    <Trophy size={13} aria-hidden />
                    {t(`#${data.rank.at} of ${data.rank.of} in 90 days`, `${data.rank.at}${data.rank.at === 1 ? "re" : "e"} sur ${data.rank.of} en 90 jours`)}
                  </span>
                )}
              </div>
            </header>

            {reactions.length > 0 && (
              <dl className="lg grid grid-cols-3 gap-y-4 rounded-[24px] px-2 py-4 @min-[32rem]:flex @min-[32rem]:justify-around">
                {reactions.map((r) => (
                  <div key={r.label} className="flex flex-col items-center gap-1.5 px-2 text-center">
                    <span aria-hidden className="text-ink [&>svg]:h-[22px] [&>svg]:w-[22px] [&>svg]:stroke-[1.9]">
                      {r.icon}
                    </span>
                    <dd className="font-display text-[19px] leading-none font-semibold text-ink tabular-nums">{compact(r.value)}</dd>
                    <dt className="order-last text-[12px] text-muted">{r.label}</dt>
                  </div>
                ))}
              </dl>
            )}

            {board.length > 0 && (
              <section className="lg rounded-[26px] p-4 @min-[40rem]:p-5">
                <MetricBoard
                  metrics={board}
                  labels={growth.views.map((_, i) => (i + growth.first === 0 ? t("Day posted", "Jour de sortie") : t(`Day ${i + growth.first}`, `Jour ${i + growth.first}`)))}
                  height={growth.points > 1 ? 230 : 64}
                  empty={growth.open ? t("Its curve starts tomorrow.", "Sa courbe commence demain.") : null}
                  versus={growth.points < 2 ? undefined : t("Since it was posted", "Depuis la publication")}
                  table={growth.points > 1}
                  describe={t("Total so far, day by day since the post went out. Use the arrow keys to read each day.", "Total cumulé, jour par jour depuis la publication. Utilisez les flèches pour lire chaque jour.")}
                />
              </section>
            )}

            {facts.length > 0 && (
              <div className={cx("grid grid-cols-2 gap-3", facts.length % 3 === 0 ? "@min-[40rem]:grid-cols-3" : facts.length === 5 ? "@min-[72rem]:grid-cols-5" : "@min-[64rem]:grid-cols-4")}>
                {facts.map((f) => (
                  <Fact key={f.label} icon={f.icon} tone={f.tone as Tone} label={f.label} value={f.value()}>
                    {f.change !== null && <Delta change={f.change} lowerIsBetter={f.lower} />}
                  </Fact>
                ))}
              </div>
            )}

            <div className={cx("grid gap-5", compared.length > 0 && "@min-[64rem]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]")}>
              {compared.length > 0 && (
                <Panel icon={<Trophy />} tone="yellow" title={data.early ? t(`Against your usual ${t(kind.one).toLowerCase()} at the same age`, "Face à vos publications au même âge") : t(`Against your usual ${t(kind.one).toLowerCase()}`, "Face à vos publications habituelles")}>
                  <ul className="flex flex-col gap-3.5">
                    {compared.map((c) => (
                      <Versus key={c.key} label={c.label} now={c.now} usual={c.usual} write={c.write} word={t("usual", "habituel")} />
                    ))}
                  </ul>
                </Panel>
              )}
              {reactions.some((r) => r.value > 0) && (
                <Panel icon={<Heart />} tone="pink" title={t("Interactions", "Interactions")}>
                  <SplitBar parts={reactions.map((r) => ({ label: r.label, value: r.value, color: r.color }))} />
                </Panel>
              )}
            </div>
          </div>
        </div>
      </div>
    </WindowPage>
  );
}

function Fact({ icon, tone, label, value, children }: { icon: ReactNode; tone: Tone; label: string; value: string; children?: ReactNode }) {
  return (
    <div className="lg flex min-w-0 flex-col rounded-[22px] p-4" style={{ "--tint": TONE[tone] } as CSSProperties}>
      <div className="flex items-center gap-2.5">
        <IconChip icon={icon} tone={tone} size={28} />
        <p className="min-w-0 text-[12.5px] leading-tight font-medium text-ink-2">{label}</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <p className="font-display text-[25px] leading-none font-semibold tracking-[-0.02em] text-ink tabular-nums">{value}</p>
        {children}
      </div>
    </div>
  );
}

// This post's number as a bar, with a mark where the usual post stands.
function Versus({ label, now, usual, write, word }: { label: string; now: number; usual: number; write: (n: number) => string; word: string }) {
  const top = Math.max(now, usual) || 1;
  const above = now >= usual;
  return (
    <li>
      <p className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="text-ink-2">{label}</span>
        <span className="tabular-nums">
          <span className="font-semibold text-ink">{write(now)}</span> <span className="text-muted">· {word} {write(usual)}</span>
        </span>
      </p>
      <span aria-hidden className="relative mt-2 block h-[8px] rounded-full bg-white/[0.06] shadow-[inset_0_1px_1px_rgba(0,0,0,0.3)]">
        <span className={cx("block h-full rounded-full", above ? "bg-accent" : "bg-white/40")} style={{ width: `${Math.max(1.5, (now / top) * 100)}%`, backgroundImage: "linear-gradient(180deg, rgba(255,255,255,0.35), rgba(255,255,255,0) 60%)" }} />
        <span className="absolute -top-[3px] h-[14px] w-[2px] -translate-x-1/2 rounded-full bg-white shadow-[0_0_0_2px_#26262a]" style={{ left: `${Math.min(99.5, (usual / top) * 100)}%` }} />
      </span>
    </li>
  );
}
