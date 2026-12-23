import "server-only";
import type { T } from "@/lib/i18n";
import { engagement, median, score, type Placed } from "./compute";
import { excerpt } from "./format";
import { postPictures } from "./pictures";
import { clock, shortDay } from "./time";
import type { AccountRow, Kind, PostKind } from "./types";

// A post as the screens show it: its picture, what it is, and its numbers. Null: the platform
// doesn't give that number.
export type PostCard = {
  id: string;
  kind: PostKind;
  page: Kind;
  caption: string;
  picture: string | null;
  url: string | null;
  // "Dec 12, 6 pm"; the day alone; and the instant, to sort by.
  when: string;
  day: string;
  posted: number;
  views: number | null;
  reach: number | null;
  interactions: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  follows: number | null;
  rate: number | null;
  watch: number | null;
  // Its views against the page's usual post of that kind (1 = usual).
  lift: number | null;
};

// The views of a page's usual post, by page and kind, from `posts`. Too few posts: no usual.
const FEW = 4;
export function usualScores(posts: Placed[]) {
  const groups = new Map<string, number[]>();
  for (const p of posts) {
    const key = `${p.account_id}:${p.kind}`;
    groups.set(key, [...(groups.get(key) ?? []), score(p)]);
  }
  const usual = new Map<string, number>();
  for (const [key, list] of groups) if (list.length >= FEW && median(list) > 0) usual.set(key, median(list));
  return (p: Placed) => usual.get(`${p.account_id}:${p.kind}`) ?? null;
}

// `peers`: the posts the usual one is worked out from (the last 90 days, say).
export async function postCards(posts: Placed[], peers: Placed[], accounts: Map<string, AccountRow>, t: T): Promise<PostCard[]> {
  const usualOf = usualScores(peers);
  const pictures = await postPictures(posts);
  return posts.flatMap((p) => {
    const account = accounts.get(p.account_id);
    if (!account) return [];
    const m = p.metrics;
    const usual = usualOf(p);
    return {
      id: p.id,
      kind: p.kind,
      page: account.kind,
      caption: excerpt(p.caption, 90),
      picture: pictures.get(p.id) ?? null,
      url: p.url,
      when: `${shortDay(p.day, t.lang)}, ${clock(p.hour, 0, t.lang)}`,
      day: shortDay(p.day, t.lang),
      posted: Date.parse(p.posted_at),
      views: m.views ?? null,
      reach: m.reach ?? null,
      interactions: m.interactions ?? null,
      likes: m.likes ?? null,
      comments: m.comments ?? null,
      shares: m.shares ?? null,
      saves: m.saves ?? null,
      follows: m.follows ?? null,
      rate: engagement(p),
      watch: m.avg_watch_seconds ?? null,
      lift: usual ? score(p) / usual : null,
    } satisfies PostCard;
  });
}
