import "server-only";
import { call, form, providerUrl } from "@/lib/analytics/http";
import { REEL, VERSION, byName, graph, ladder, valueOf, words, type Insights, type MetaKeys } from "@/lib/analytics/meta";
import { problemOf, problemOfStatus, type Next, type Problem, type Refused } from "./problems";

// Posting a trial reel, as Meta's guide to content publishing describes it (Graph API v27.0, read
// December 2026): Instagram is given the address of the video and fetches it itself (a
// "container"), then, once it has it, is asked to publish. Instagram can't be given an hour: the
// app waits for it (run.ts). Written without having met a real account yet, so whatever Instagram
// refuses is kept in its own words beside ours.

export class TrialRefused extends Error {
  problem: Problem;
  next: Next;
  note: string | null;
  // Instagram never answered: it may have done what it was asked.
  unsure: boolean;
  constructor(problem: Problem, next: Next, note: string | null = null, unsure = false) {
    super(note ?? problem);
    this.name = "TrialRefused";
    this.problem = problem;
    this.next = next;
    this.note = note;
    this.unsure = unsure;
  }
}

type Answer<T> = (T & { error?: Refused }) | null;

function refused(error: Refused | undefined, where: string, status: number) {
  console.error("[trials] meta", where, error?.code ?? status, error?.error_subcode ?? "", words(error?.message));
  const { problem, next } = problemOf(error, status);
  const note = words(error?.error_user_msg || error?.error_user_title || error?.message) || null;
  return new TrialRefused(problem, next, note);
}

async function ask<T>(url: string, init: RequestInit & { timeout?: number }, where: string): Promise<T> {
  const res = await call<Answer<T>>(url, init).catch(() => {
    throw new TrialRefused("meta", "soon", null, true);
  });
  if (res.ok && res.body && !res.body.error) return res.body;
  const e = refused(res.body?.error, where, res.status);
  e.unsure = e.next === "soon";
  throw e;
}
const send = <T,>(key: string, path: string, fields: Record<string, string>, where: string) => ask<T>(providerUrl("graph.facebook.com", `/${VERSION}/${path}`), { ...form({ ...fields, access_token: key }), timeout: 60_000 }, where);
const read = <T,>(key: string, path: string, fields: string, where: string) => ask<T>(providerUrl("graph.facebook.com", `/${VERSION}/${path}?${new URLSearchParams({ fields, access_token: key })}`), {}, where);

// The keys an account can be reached with: the person's own, as Meta's guide asks, then its Page's,
// which outlives it.
export const keysFor = (keys: MetaKeys, page: string | undefined) => [...new Set([keys.user, keys.pages[page ?? ""]].filter(Boolean))];

// The same question with each key in turn, while the refusal is about the key.
export async function withKey<T>(keys: string[], work: (key: string) => Promise<T>): Promise<T> {
  let last: unknown = new TrialRefused("signin", "stop");
  for (const key of keys) {
    try {
      return await work(key);
    } catch (e) {
      if (!(e instanceof TrialRefused) || (e.problem !== "signin" && e.problem !== "permission")) throw e;
      last = e;
    }
  }
  throw last;
}

export type Reel = { video: string; cover: string | null; caption: string; graduation: "auto" | "manual" };

// Gives Instagram the video. Returns the container.
export async function holdReel(key: string, account: string, reel: Reel): Promise<string> {
  const made = await send<{ id?: string }>(
    key,
    `${account}/media`,
    {
      media_type: "REELS",
      video_url: reel.video,
      ...(reel.caption ? { caption: reel.caption } : {}),
      ...(reel.cover ? { cover_url: reel.cover } : {}),
      trial_params: JSON.stringify({ graduation_strategy: reel.graduation === "auto" ? "SS_PERFORMANCE" : "MANUAL" }),
    },
    "container",
  );
  if (!made.id) throw new TrialRefused("meta", "soon");
  return made.id;
}

export type Held = "waiting" | "ready" | "published" | "expired";
// Where the container is; a container that failed is a refusal, with its reason.
export async function heldState(key: string, container: string): Promise<Held> {
  const c = await read<{ status_code?: string; status?: string }>(key, container, "status_code,status", "container state");
  if (c.status_code === "FINISHED") return "ready";
  if (c.status_code === "PUBLISHED") return "published";
  if (c.status_code === "EXPIRED") return "expired";
  if (c.status_code === "ERROR") {
    console.error("[trials] meta container", words(c.status));
    const { problem, next } = problemOfStatus(c.status);
    throw new TrialRefused(problem, next, words(c.status) || null);
  }
  return "waiting";
}

export async function publishReel(key: string, account: string, container: string): Promise<string | null> {
  return (await send<{ id?: string }>(key, `${account}/media_publish`, { creation_id: container }, "publish")).id ?? null;
}

export const linkOf = (key: string, media: string) =>
  read<{ permalink?: string }>(key, media, "permalink", "link").then(
    (m) => m.permalink ?? null,
    () => null,
  );

// A reel that went out without its number being heard: looked for among the latest ones, by its
// hour and its caption. Meta doesn't say whether trials are listed there, so it may not be found.
export async function findReel(key: string, account: string, caption: string, since: string, taken: string[]): Promise<{ id: string; link: string | null } | null> {
  type Listed = { data?: { id?: string; caption?: string; permalink?: string; timestamp?: string; media_product_type?: string }[] };
  const list = await read<Listed>(key, `${account}/media`, "id,caption,permalink,timestamp,media_product_type", "latest reels").catch(() => null);
  const from = Date.parse(since) - 120_000;
  const found = (list?.data ?? []).filter((m) => m.id && !taken.includes(m.id) && (m.caption ?? "").trim() === caption.trim() && Date.parse(m.timestamp ?? "") >= from && m.media_product_type !== "STORY");
  // Two that fit: no telling which, and another start's numbers would be worse than none.
  return found.length === 1 ? { id: found[0].id!, link: found[0].permalink ?? null } : null;
}

export type TrialNumbers = { views?: number; reach?: number; likes?: number; comments?: number; shares?: number; saves?: number; interactions?: number; watch?: number; skipped?: number };

// A trial's numbers so far. Throws what the reading of the Analytics app throws.
export async function numbersOf(key: string, media: string): Promise<TrialNumbers> {
  const ask = (metric: string[]) => graph<Insights>(key, `${media}/insights`, { metric: metric.join(",") });
  // A name Meta doesn't give for a trial costs that name, not the reading.
  const [main] = await ladder([REEL, ["reach", "views", "likes", "comments", "shares", "saved"], ["views"]], ask);
  const extra = await ask(["reels_skip_rate"]).catch(() => null);
  const n = byName({ data: [...(main.data ?? []), ...(extra?.data ?? [])] });
  const get = (name: string) => (n.has(name) ? valueOf(n.get(name)) : undefined);
  const skipped = get("reels_skip_rate");
  const watch = get("ig_reels_avg_watch_time");
  const numbers: TrialNumbers = {
    views: get("views"),
    reach: get("reach"),
    likes: get("likes"),
    comments: get("comments"),
    shares: get("shares"),
    saves: get("saved"),
    interactions: get("total_interactions"),
    watch: watch === undefined ? undefined : Math.round(watch / 100) / 10,
    // 38 or 0.38: the share of views that left within three seconds.
    skipped: skipped !== undefined && skipped > 0 && skipped <= 100 ? (skipped > 1 ? skipped / 100 : skipped) : undefined,
  };
  return Object.fromEntries(Object.entries(numbers).filter(([, v]) => v !== undefined)) as TrialNumbers;
}
