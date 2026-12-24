import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Viewer } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { median, place, score, within } from "./compute";
import { resolveScope } from "./connect";
import { asPost, lastDay, loadPages, POST_COLUMNS, zoneOf, type StoredPost } from "./data";
import { pagePictures, postPictures } from "./pictures";
import { exampleNumbers, exampleScope, isExample } from "./sample";
import { addDays, daysBetween, daysEnding } from "./time";
import type { AccountRow, PostMetrics, PostRow, Scope, Standing } from "./types";

// One post on its own: its numbers, how it grew since it went out, and what the page's usual
// post of that kind does.

const FEW = 4;
// The curve covers a post's first four weeks: it barely moves after that.
const GROWTH_DAYS = 27;
// Before that it is still climbing: it is read against posts of the same age, or not at all.
const SETTLED_DAYS = 3;
// These don't depend on how long the post has been out.
const AGELESS: (keyof PostMetrics)[] = ["avg_watch_seconds", "retention", "skip_rate"];

const standings = (v: unknown): Standing[] => (Array.isArray(v) ? (v as Standing[]).filter((s) => !!s && typeof s.d === "string" && typeof s.v === "number") : []);

type Growth = { views: (number | null)[]; reach: (number | null)[]; interactions: (number | null)[] };

// Its numbers by age in days: the day it went out, the next one... A day it wasn't read is
// left out.
function byAge(posted: string, history: Standing[], length: number): Growth {
  const out: Growth = { views: Array(length).fill(null), reach: Array(length).fill(null), interactions: Array(length).fill(null) };
  for (const s of history) {
    const age = daysBetween(posted, s.d);
    if (age < 0 || age >= length) continue;
    out.views[age] = s.v;
    out.reach[age] = s.r ?? null;
    out.interactions[age] = s.i ?? null;
  }
  return out;
}

type Kept = { row: PostRow; history: Standing[] };
// `alike`: the page's posts of the same kind that went out between two instants.
type Source = { scope: Scope; accounts: AccountRow[]; account: AccountRow; one: Kept; alike: (from: string, to: string) => Promise<Kept[]> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function storedPost(viewer: Viewer, id: string): Promise<Source | null> {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  // Through the person's own access: a post they can't see isn't found.
  const { data: found } = await supabase.from("analytics_posts").select(`${POST_COLUMNS}, history, analytics_accounts(client_id)`).eq("id", id).maybeSingle();
  if (!found) return null;
  const scope = await resolveScope(viewer, found.analytics_accounts?.client_id ?? "studio");
  if (!scope) return null;
  const { accounts } = await loadPages(scope);
  const account = accounts.find((a) => a.id === found.account_id);
  if (!account) return null;
  const kept = ({ history, ...row }: StoredPost & { history: unknown }): Kept => ({ row: asPost(row), history: standings(history) });
  return {
    scope,
    accounts,
    account,
    one: kept(found),
    alike: async (from, to) => {
      const { data } = await supabase.from("analytics_posts").select(`${POST_COLUMNS}, history`).eq("account_id", account.id).eq("kind", found.kind).gte("posted_at", from).lte("posted_at", to).order("posted_at", { ascending: false }).limit(400);
      return (data ?? []).map(kept);
    },
  };
}

// A post of the example: only for a manager, and only while no real page is connected.
async function examplePost(viewer: Viewer, id: string): Promise<Source | null> {
  if (viewer.role !== "admin") return null;
  const scope = await resolveScope(viewer, exampleScope(id));
  if (!scope || (await loadPages(scope)).accounts.length) return null;
  const { accounts, numbers, histories } = exampleNumbers(scope, scope.name ?? (await getBrand()).studio);
  const all = numbers.posts.map((row): Kept => ({ row, history: histories.get(row.id) ?? [] }));
  const one = all.find((p) => p.row.id === id);
  const account = accounts.find((a) => a.id === one?.row.account_id);
  if (!one || !account) return null;
  return {
    scope,
    accounts,
    account,
    one,
    alike: async (from, to) => all.filter(({ row }) => row.account_id === account.id && row.kind === one.row.kind && Date.parse(row.posted_at) >= Date.parse(from) && Date.parse(row.posted_at) <= Date.parse(to)),
  };
}

export async function loadPost(viewer: Viewer, id: string) {
  const example = isExample(id);
  const source = await (example ? examplePost(viewer, id) : storedPost(viewer, id));
  if (!source) return null;
  const { scope, accounts, account, one } = source;

  const zone = zoneOf(accounts.filter((a) => a.active));
  const zones = new Map([[account.id, zone]]);
  const [post] = place([one.row], zones);
  const end = lastDay(zone);

  // The posts it is read against: the same page and kind, over the last 90 days (or the 90 days
  // up to it, for an older one).
  const until = daysBetween(post.day, end) < 90 ? end : post.day;
  const window = daysEnding(until, 90);
  const others = await source.alike(`${addDays(window[0], -1)}T00:00:00Z`, `${addDays(until, 2)}T00:00:00Z`);
  const histories = new Map(others.map((o) => [o.row.id, o.history]));
  const peers = within(place(others.map((o) => o.row), zones), window);
  const enough = peers.length >= FEW;
  const settledUsual = (key: keyof PostMetrics) => {
    const values = peers.map((p) => p.metrics[key]).filter((v): v is number => typeof v === "number");
    return enough && values.length >= FEW ? median(values) : null;
  };
  const usualScore = enough ? median(peers.map(score)) : 0;
  const placed = enough && peers.some((p) => p.id === post.id) ? { at: 1 + peers.filter((p) => score(p) > score(post)).length, of: peers.length } : null;

  // How it grew, with the usual post of the same age beside it.
  const history = one.history;
  const age = Math.max(0, ...history.map((s) => daysBetween(post.day, s.d)));
  const length = Math.min(GROWTH_DAYS, age) + 1;
  const grown = byAge(post.day, history, length);
  const compared = peers.filter((p) => p.id !== post.id).map((p) => byAge(p.day, histories.get(p.id) ?? [], length));
  const usualGrowth = (key: keyof Growth) => {
    // The posts followed over the whole stretch, when there are enough: the same ones all along.
    const whole = compared.filter((g) => g[key][length - 1] !== null);
    const from = whole.length >= FEW ? whole : compared;
    let top = 0;
    return Array.from({ length }, (_x, age) => {
      const values = from.map((g) => g[key][age]).filter((v): v is number => v !== null);
      // A total never goes down: a day with fewer posts to compare doesn't draw a fall.
      return values.length >= FEW ? (top = Math.max(top, median(values))) : null;
    });
  };

  const usualGrown = { views: usualGrowth("views"), reach: usualGrowth("reach"), interactions: usualGrowth("interactions") };

  const early = history.length > 0 && age < SETTLED_DAYS;
  const usual = (key: keyof PostMetrics) => (!early || AGELESS.includes(key) ? settledUsual(key) : key in usualGrown ? usualGrown[key as keyof Growth][length - 1] : null);
  const against = !early ? usualScore : post.metrics.views !== undefined ? (usualGrown.views[length - 1] ?? 0) : 0;
  // The curve starts at its first reading: a post older than the page's connection has no first days.
  const first = grown.views.findIndex((v) => v !== null);
  const drawn = (values: (number | null)[]) => (first < 0 ? [] : values.slice(first));

  const [pictures, faces] = await Promise.all([postPictures([post]), pagePictures(viewer.agencyId, [account])]);
  return {
    post,
    account,
    scope,
    example,
    picture: pictures.get(post.id) ?? null,
    face: faces.get(account.id) ?? null,
    peers: peers.length,
    usual,
    // Out for less than three days.
    early,
    lift: against > 0 ? score(post) / against : null,
    // A post still climbing is only placed once it is already near the top.
    rank: placed && (!early || placed.at <= 3) ? placed : null,
    growth: {
      first: Math.max(0, first),
      points: grown.views.filter((v) => v !== null).length,
      // Whether more is still to come.
      open: age < GROWTH_DAYS,
      views: drawn(grown.views),
      reach: drawn(grown.reach),
      interactions: drawn(grown.interactions),
      usual: { views: drawn(usualGrown.views), reach: drawn(usualGrown.reach), interactions: drawn(usualGrown.interactions) },
    },
  };
}
