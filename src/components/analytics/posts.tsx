"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Bookmark, ChevronDown, ChevronUp, Eye, Heart, Images, Image as ImageIcon, LayoutGrid, Link2, List, MessageCircle, Play, Radio, Send, Type } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { PageGlyph } from "@/components/analytics/figures";
import type { PostCard } from "@/lib/analytics/cards";
import { numbers } from "@/lib/analytics/format";
import { POST_KIND, type PostKind } from "@/lib/analytics/types";
import { l, type L } from "@/lib/i18n";

// Posts as Instagram shows them: a wall of pictures, each with its number on it, and each opening
// its own page of numbers. The same posts can be read as a table.

export const postHref = (id: string) => `/analytics/posts/${id}`;

const isVideo = (kind: PostKind) => kind === "reel" || kind === "video" || kind === "short" || kind === "live";

export function PostKindIcon({ kind, size = 14 }: { kind: PostKind; size?: number }) {
  if (kind === "reel" || kind === "short")
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinejoin="round" aria-hidden>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <path d="M3 8.6h18M8.6 3l3 5.6M14.6 3l3 5.6" />
        <path d="M10.2 12.2v5l4.3-2.5-4.3-2.5Z" fill="currentColor" stroke="none" />
      </svg>
    );
  const Icon = kind === "carousel" ? Images : kind === "image" ? ImageIcon : kind === "text" ? Type : kind === "link" ? Link2 : kind === "live" ? Radio : Play;
  return <Icon size={size} strokeWidth={2.1} aria-hidden />;
}

// For a post without a picture (the example, a text post): a cover drawn from its own words.
const ART: [string, string, string][] = [
  ["#1a1033", "#7b4dff", "#ff4f8b"],
  ["#07232b", "#0fa3a3", "#2f6bff"],
  ["#2a0d12", "#ff5a3c", "#ffb02e"],
  ["#0d1b36", "#3a7bff", "#8ad0ff"],
  ["#23102b", "#d43f9c", "#ff8f5a"],
  ["#0c2418", "#1fae6b", "#c8d94a"],
  ["#1c1a17", "#b98a45", "#f0d9a8"],
  ["#101014", "#5a5f73", "#c3cbe0"],
];
const pick = (seed: string) => {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(h, 31) + seed.charCodeAt(i)) >>> 0;
  return ART[h % ART.length];
};

export function PostPicture({ src, caption, kind, seed, words = true, className }: { src: string | null; caption: string; kind: PostKind; seed: string; words?: boolean; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const t = useT();
  const [deep, one, two] = pick(caption || seed);
  if (src && failed !== src)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        // A picture that failed before the page came to life never says so: it is looked at here.
        ref={(el) => {
          if (el?.complete && el.naturalWidth === 0) setFailed(src);
        }}
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className={cx("h-full w-full object-cover", className)}
        onError={() => setFailed(src)}
      />
    );
  return (
    <span
      aria-hidden
      className={cx("on-picture @container flex h-full w-full flex-col overflow-hidden text-white", words ? "p-[9%]" : "items-center justify-center", className)}
      style={{ backgroundColor: deep, backgroundImage: `radial-gradient(95% 62% at 12% 4%, ${one}, transparent 70%), radial-gradient(85% 58% at 104% 98%, ${two}, transparent 68%)` }}
    >
      {words ? (
        <span className="mt-[16%] line-clamp-5 font-display text-[clamp(8px,12.5cqw,30px)] leading-[1.06] font-bold tracking-[-0.03em] text-balance drop-shadow-[0_1px_6px_rgba(0,0,0,0.35)]">{caption || t(POST_KIND[kind].one)}</span>
      ) : (
        <PostKindIcon kind={kind} size={15} />
      )}
    </span>
  );
}

// "2.4x" its page's usual post: said when it did clearly better.
export function Lift({ value, className }: { value: number | null; className?: string }) {
  const t = useT();
  const { times } = numbers(t.lang);
  if (value === null || value < 1.3) return null;
  return (
    <span title={t("Against a usual post of this kind", "Par rapport à une publication habituelle de ce type")} className={cx("rounded-full bg-success-soft px-1.5 py-px text-[11px] font-semibold text-success tabular-nums", className)}>
      {times(value)}
    </span>
  );
}

type Metric = "views" | "reach" | "interactions" | "likes" | "comments" | "shares" | "saves" | "follows" | "rate" | "watch";
type SortKey = Metric | "posted";

const METRIC: Record<Metric, { label: L; title?: L }> = {
  views: { label: l("Views", "Vues") },
  reach: { label: l("Reach", "Portée"), title: l("People who saw it at least once", "Personnes qui l'ont vue au moins une fois") },
  interactions: { label: l("Interactions", "Interactions") },
  likes: { label: l("Likes", "J'aime") },
  comments: { label: l("Comments", "Commentaires") },
  shares: { label: l("Shares", "Partages") },
  saves: { label: l("Saves", "Enregistrements") },
  follows: { label: l("Follows", "Abonnements"), title: l("People who followed from this post", "Personnes qui se sont abonnées depuis cette publication") },
  rate: { label: l("Reactions", "Réactions"), title: l("Likes, comments, shares and saves, per 100 views", "J'aime, commentaires, partages et enregistrements, pour 100 vues") },
  watch: { label: l("Watched", "Visionnage"), title: l("How long people watch on average", "Durée moyenne de visionnage") },
};
const METRICS = Object.keys(METRIC) as Metric[];

function useShow() {
  const t = useT();
  const { compact, duration, pct } = numbers(t.lang);
  return (key: Metric, v: number) => (key === "rate" ? pct(v, 1) : key === "watch" ? duration(v) : compact(v));
}

const MARK: Partial<Record<Metric, ReactNode>> = {
  views: <Eye size={13} strokeWidth={2.4} aria-hidden />,
  likes: <Heart size={13} strokeWidth={2.4} aria-hidden />,
  comments: <MessageCircle size={13} strokeWidth={2.4} aria-hidden />,
  shares: <Send size={13} strokeWidth={2.4} aria-hidden />,
  saves: <Bookmark size={13} strokeWidth={2.4} aria-hidden />,
};

// One post: its picture with a number on it. The pointer over it shows the reactions.
// `small`: for the desktop, without the line under it.
export function PostTile({ post, metric = "views", showPage, small }: { post: PostCard; metric?: Metric; showPage?: boolean; small?: boolean }) {
  const t = useT();
  const show = useShow();
  const value = post[metric] ?? null;
  const reactions = (["likes", "comments", "shares", "saves"] as const).filter((k) => post[k] !== null);
  const kind = t(POST_KIND[post.kind].one);
  const round = small ? "rounded-[13px]" : "rounded-[16px]";
  return (
    <Link
      href={postHref(post.id)}
      aria-label={`${kind}, ${post.when}: ${post.caption || kind}${value === null ? "" : `, ${show(metric, value)} ${t(METRIC[metric].label).toLowerCase()}`}`}
      className={cx("group block min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent", round)}
    >
      <span className={cx("on-picture relative block aspect-[3/4] overflow-hidden bg-white/[0.06] shadow-[0_12px_28px_-18px_rgba(0,0,0,0.9)]", round)}>
        <span className="absolute inset-0 transition-transform duration-500 ease-out group-hover:scale-[1.045]">
          <PostPicture src={post.picture} caption={post.caption} kind={post.kind} seed={post.id} />
        </span>
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-[44%] bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
        <span aria-hidden className={cx("pointer-events-none absolute inset-0 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.22),inset_0_1px_0_rgba(255,255,255,0.18)]", round)} />
        <span className={cx("absolute text-white", small ? "top-1.5 right-1.5" : "top-2 right-2", "drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)]")}>
          <PostKindIcon kind={post.kind} size={small ? 14 : 16} />
        </span>
        {showPage && (
          <span className={cx("absolute", small ? "top-1.5 left-1.5" : "top-2 left-2")}>
            <PageGlyph kind={post.page} size={small ? 16 : 18} />
          </span>
        )}
        {value !== null && (
          <span className={cx("absolute flex items-center gap-1 font-semibold", small ? "bottom-1.5 left-2 text-[12.5px]" : "bottom-2 left-2.5 text-[13.5px]", "text-white tabular-nums drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)] transition-opacity duration-200 group-hover:opacity-0")}>
            {metric === "views" && isVideo(post.kind) ? <Play size={12} fill="currentColor" aria-hidden /> : MARK[metric]}
            {show(metric, value)}
          </span>
        )}
        {reactions.length > 0 && (
          <span aria-hidden className="absolute inset-0 flex flex-col justify-end gap-1 bg-black/45 p-2.5 text-[12.5px] font-semibold text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            {reactions.map((k) => (
              <span key={k} className="flex items-center gap-1.5 tabular-nums">
                {MARK[k]} {show(k, post[k]!)}
              </span>
            ))}
          </span>
        )}
      </span>
      {!small && (
        <span className="mt-1.5 flex h-[18px] items-center justify-between gap-1 px-0.5 text-[12px] text-muted">
          <span className="truncate">{post.day}</span>
          <Lift value={post.lift} />
        </span>
      )}
    </Link>
  );
}

const pill = (on: boolean) =>
  cx(
    "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium whitespace-nowrap transition-colors",
    on ? "bg-white/[0.17] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.2),inset_0_0_0_0.5px_rgba(255,255,255,0.18)]" : "lg-row text-ink-2 hover:bg-white/[0.09]",
  );

// Every post of the period: by format, by any number, as a wall or as a table. `best`: opens on
// the most viewed instead of the newest.
export function PostWall({ posts, showPage, best, first: few = 18 }: { posts: PostCard[]; showPage: boolean; best?: boolean; first?: number }) {
  const t = useT();
  const [format, setFormat] = useState<PostKind | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; down: boolean }>({ key: best && posts.some((p) => p.views !== null) ? "views" : "posted", down: true });
  const [table, setTable] = useState(false);
  const [all, setAll] = useState(false);
  const formats = (Object.keys(POST_KIND) as PostKind[]).filter((k) => posts.some((p) => p.kind === k));
  const metrics = METRICS.filter((k) => posts.some((p) => p[k] !== null));
  const chosen = format && formats.includes(format) ? format : null;
  const shown = posts
    .filter((p) => !chosen || p.kind === chosen)
    .sort((a, b) => {
      const d = (a[sort.key] ?? -1) - (b[sort.key] ?? -1) || a.posted - b.posted;
      return sort.down ? -d : d;
    });
  const first = table ? 10 : few;
  const some = all ? shown : shown.slice(0, first);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {formats.length > 1 && (
          <div role="group" aria-label={t("Format", "Format")} className="flex max-w-full gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button type="button" aria-pressed={!chosen} onClick={() => setFormat(null)} className={pill(!chosen)}>
              {t("All", "Tout")} <span className="text-muted tabular-nums">{posts.length}</span>
            </button>
            {formats.map((k) => (
              <button key={k} type="button" aria-pressed={chosen === k} onClick={() => setFormat(k)} className={pill(chosen === k)}>
                <PostKindIcon kind={k} /> {t(POST_KIND[k].many)} <span className="text-muted tabular-nums">{posts.filter((p) => p.kind === k).length}</span>
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex items-center gap-2">
          <label className="lg-row relative flex h-8 items-center rounded-full text-[13px] text-ink-2 hover:bg-white/[0.09]">
            <span className="sr-only">{t("Sort by", "Trier par")}</span>
            <select value={sort.key} onChange={(e) => setSort({ key: e.target.value as SortKey, down: true })} className="h-full cursor-pointer appearance-none rounded-full bg-transparent pr-8 pl-3.5 font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent/70">
              <option value="posted">{t("Newest", "Plus récentes")}</option>
              {metrics.map((k) => (
                <option key={k} value={k}>
                  {t(METRIC[k].label)}
                </option>
              ))}
            </select>
            <ChevronDown size={14} aria-hidden className="pointer-events-none absolute right-2.5" />
          </label>
          <div role="group" aria-label={t("View", "Affichage")} className="lg-row flex h-8 rounded-full p-[3px]">
            {[
              { on: !table, set: false, label: t("Pictures", "Images"), icon: <LayoutGrid size={14} aria-hidden /> },
              { on: table, set: true, label: t("Table", "Tableau"), icon: <List size={14} aria-hidden /> },
            ].map((v) => (
              <button key={v.label} type="button" title={v.label} aria-label={v.label} aria-pressed={v.on} onClick={() => setTable(v.set)} className={cx("flex w-8 items-center justify-center rounded-full transition-colors", v.on ? "bg-white/[0.17] text-ink" : "text-muted hover:text-ink")}>
                {v.icon}
              </button>
            ))}
          </div>
        </div>
      </div>
      {table ? (
        <PostsTable posts={some} metrics={metrics} showPage={showPage} sort={sort} onSort={(key) => setSort((s) => ({ key, down: s.key === key ? !s.down : true }))} />
      ) : (
        <div className="grid grid-cols-2 gap-x-3 gap-y-4 @min-[32rem]:grid-cols-3 @min-[48rem]:grid-cols-4 @min-[62rem]:grid-cols-5 @min-[76rem]:grid-cols-6">
          {some.map((p) => (
            <PostTile key={p.id} post={p} metric={sort.key === "posted" ? "views" : sort.key} showPage={showPage} />
          ))}
        </div>
      )}
      {shown.length > first && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-4 inline-flex h-8 items-center rounded-full bg-white/[0.07] px-3.5 text-[13px] font-medium text-ink-2 hover:bg-white/[0.13] hover:text-ink">
          {all ? t("Show fewer", "En afficher moins") : t(`Show all ${shown.length}`, `Tout afficher (${shown.length})`)}
        </button>
      )}
    </div>
  );
}

function PostsTable({ posts, metrics, showPage, sort, onSort }: { posts: PostCard[]; metrics: Metric[]; showPage: boolean; sort: { key: SortKey; down: boolean }; onSort: (key: SortKey) => void }) {
  const t = useT();
  const show = useShow();
  // Interactions are the sum of the four beside them.
  const columns = metrics.filter((k) => k !== "interactions");
  const head = (key: SortKey, label: string, title?: string, left?: boolean) => (
    <th key={key} scope="col" aria-sort={sort.key === key ? (sort.down ? "descending" : "ascending") : "none"} className={cx("px-2.5 py-2.5 font-medium whitespace-nowrap", !left && "text-right")}>
      <button type="button" title={title} onClick={() => onSort(key)} className={cx("inline-flex items-center gap-0.5 rounded hover:text-ink", sort.key === key ? "text-ink" : "text-muted")}>
        {label}
        {sort.key === key && (sort.down ? <ChevronDown size={13} aria-hidden /> : <ChevronUp size={13} aria-hidden />)}
      </button>
    </th>
  );
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-[13px]">
        <thead className="text-[12px]">
          <tr className="border-b border-white/[0.07]">
            {head("posted", t("Post", "Publication"), t("Sort by date", "Trier par date"), true)}
            {columns.map((k) => head(k, t(METRIC[k].label), METRIC[k].title && t(METRIC[k].title!)))}
          </tr>
        </thead>
        <tbody>
          {posts.map((p) => (
            <tr key={p.id} className="border-b border-white/[0.045] last:border-0 hover:bg-white/[0.03]">
              <td className="px-2.5 py-2">
                <Link href={postHref(p.id)} className="flex items-center gap-3 rounded-[10px] focus-visible:outline-2 focus-visible:outline-accent">
                  <span className="block h-[52px] w-[39px] shrink-0 overflow-hidden rounded-[9px] bg-white/[0.07]">
                    <PostPicture src={p.picture} caption={p.caption} kind={p.kind} seed={p.id} words={false} />
                  </span>
                  <span className="min-w-0">
                    <span className="block max-w-[320px] truncate text-[13px] font-medium text-ink">{p.caption || t(POST_KIND[p.kind].one)}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[12px] whitespace-nowrap text-muted">
                      {showPage && <PageGlyph kind={p.page} size={15} />}
                      {t(POST_KIND[p.kind].one)} · {p.when}
                    </span>
                  </span>
                </Link>
              </td>
              {columns.map((k) => (
                <td key={k} className={cx("px-2.5 py-2 text-right tabular-nums", sort.key === k ? "font-semibold text-ink" : "text-ink-2")}>
                  {p[k] === null ? <span className="text-muted/60">·</span> : show(k, p[k]!)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
