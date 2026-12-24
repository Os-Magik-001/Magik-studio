import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Viewer } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { median, place, score, within } from "./compute";
import { resolveScope } from "./connect";
import { asPost, lastDay, loadPages, POST_COLUMNS, zoneOf, type StoredPost } from "./data";
import { pagePictures, postPictures } from "./pictures";
import { RATES, rateOf } from "./rates";
import { exampleNumbers, exampleScope, isExample } from "./sample";
import { addDays, daysBetween, daysEnding } from "./time";
import { HOURLY, type AccountRow, type PostMetrics, type PostNumbers, type PostRow, type Scope, type Standing } from "./types";

// One post on its own: its numbers, how it grew since it went out, and what the page's usual
// post of that kind does.

const FEW = 4;
const HOUR_MS = 3_600_000;
// The curve covers a post's first four weeks: it barely moves after that. A younger post is drawn
// over its first week or two, and one of the last three days by the hour.
const GROWTH_DAYS = 28;
const WINDOWS = [7, 14, GROWTH_DAYS];
// Before that it is still climbing: it is read against posts of the same age, or not at all.
const SETTLED_DAYS = 3;
// These don't depend on how long the post has been out.
const AGELESS: (keyof PostNumbers)[] = ["avg_watch_seconds", "retention", "skip_rate"];

const standings = (v: unknown): Standing[] => (Array.isArray(v) ? (v as Standing[]).filter((s) => !!s && typeof s.d === "string" && typeof s.v === "number") : []);

type Growth = { views: (number | null)[]; reach: (number | null)[]; interactions: (number | null)[] };

// Its numbers by age in days: the day it went out, the next one... A day it wasn't read is
// left out.
function byAge(posted: string, history: Standing[], length: number): Growth {
  const out: Growth = { views: Array(length).fill(null), reach: Array(length).fill(null), interactions: Array(length).fill(null) };
  for (const s of history) {
    const age = daysBetween(posted, s.d);
    if (age < 0 || age >= length) continue;
    // Several readings of one day: its last one.
    if (s.v < (out.views[age] ?? 0)) continue;
    out.views[age] = s.v;
    out.reach[age] = s.r ?? null;
    out.interactions[age] = s.i ?? null;
  }
  return out;
}

// The same by the hour, from the readings of its first two days. It starts at nothing; between two
// readings, the line that joins them.
// `slack`: hours past its last reading it is still taken to stand there.
function byHour(history: Standing[], length: number, slack = 0): Growth {
  const read = history.filter((s): s is Standing & { h: number } => typeof s.h === "number" && s.h >= 0).sort((a, b) => a.h - b.h);
  const line = (value: (s: Standing) => number | undefined) => {
    const points: [number, number][] = [[0, 0], ...read.flatMap((s): [number, number][] => (value(s) === undefined ? [] : [[s.h, value(s)!]]))];
    const end = points.at(-1)![0];
    return Array.from({ length }, (_, hour) => {
      if (points.length < 2 || hour > Math.ceil(end) + slack) return null;
      const next = points.findIndex(([h]) => h >= hour);
      if (next < 0) return points.at(-1)![1];
      if (next === 0) return 0;
      const [[h0, v0], [h1, v1]] = [points[next - 1], points[next]];
      return Math.round(v0 + ((v1 - v0) * (hour - h0)) / (h1 - h0 || 1));
    });
  };
  return { views: line((s) => s.v), reach: line((s) => s.r), interactions: line((s) => s.i) };
}

type Kept = { row: PostRow; history: Standing[] };
// `alike`: the page's posts of the same kind that went out between two instants.
// `lists`: who the page's audience is. `twin`: the same video on the client's Facebook Page, when
// it was put there too: Facebook tells how long people watched, Instagram doesn't.
type Lists = Record<string, unknown[]>;
type Source = { scope: Scope; accounts: AccountRow[]; account: AccountRow; one: Kept; lists: Lists; twin: PostMetrics | null; alike: (from: string, to: string) => Promise<Kept[]> };

const TWIN_MS = 20 * 60_000;
const words = (caption: string | null) => (caption ?? "").replace(/\s+/g, " ").trim().slice(0, 40).toLowerCase();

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
  const pages = accounts.filter((a) => a.kind === "facebook").map((a) => a.id);
  const at = Date.parse(found.posted_at);
  const [{ data: lists }, { data: near }] = await Promise.all([
    supabase.from("analytics_breakdowns").select("key, rows").eq("account_id", account.id).limit(60),
    account.kind === "instagram" && found.kind === "reel" && pages.length
      ? supabase.from("analytics_posts").select("caption, posted_at, metrics").in("account_id", pages).eq("kind", "video").gte("posted_at", new Date(at - TWIN_MS).toISOString()).lte("posted_at", new Date(at + TWIN_MS).toISOString()).limit(10)
      : Promise.resolve({ data: null }),
  ]);
  const twin = (near ?? []).find((p) => words(p.caption) === words(found.caption));
  return {
    scope,
    accounts,
    account,
    one: kept(found),
    lists: Object.fromEntries((lists ?? []).map((x) => [x.key, Array.isArray(x.rows) ? (x.rows as unknown[]) : []])),
    twin: twin ? ((twin.metrics ?? {}) as PostMetrics) : null,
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
  const { accounts, numbers, histories } = exampleNumbers(scope, scope.name ?? (await getBrand()).studio, (await getT()).lang);
  const all = numbers.posts.map((row): Kept => ({ row, history: histories.get(row.id) ?? [] }));
  const one = all.find((p) => p.row.id === id);
  const account = accounts.find((a) => a.id === one?.row.account_id);
  if (!one || !account) return null;
  return {
    scope,
    accounts,
    account,
    one,
    lists: numbers.lists[account.id] ?? {},
    // The example has its watching curve on the post itself.
    twin: account.kind === "instagram" && one.row.metrics.curve ? { curve: one.row.metrics.curve } : null,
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
  const settledUsual = (key: keyof PostNumbers) => {
    const values = peers.map((p) => p.metrics[key]).filter((v): v is number => typeof v === "number");
    return enough && values.length >= FEW ? median(values) : null;
  };
  const usualScore = enough ? median(peers.map(score)) : 0;
  const placed = enough && peers.some((p) => p.id === post.id) ? { at: 1 + peers.filter((p) => score(p) > score(post)).length, of: peers.length } : null;

  // How it grew, with the usual post of the same age beside it.
  const history = one.history;
  const age = Math.max(0, ...history.map((s) => daysBetween(post.day, s.d)));
  const span = WINDOWS.find((w) => age < w) ?? GROWTH_DAYS;
  const length = span + 1;
  const last = Math.min(age, span);
  const grown = byAge(post.day, history, length);
  const compared = peers.filter((p) => p.id !== post.id).map((p) => byAge(p.day, histories.get(p.id) ?? [], length));
  const usualGrowth = (key: keyof Growth) => {
    // The posts followed over the whole stretch, when there are enough: the same ones all along.
    const whole = compared.filter((g) => g[key][length - 1] !== null && g[key][0] !== null);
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
  const usual = (key: keyof PostNumbers) => (!early || AGELESS.includes(key) ? settledUsual(key) : key in usualGrown ? usualGrown[key as keyof Growth][last] : null);
  const against = !early ? usualScore : post.metrics.views !== undefined ? (usualGrown.views[last] ?? 0) : 0;

  // By the hour while it is that young and has been read a few times.
  const hoursOut = (Date.now() - Date.parse(post.posted_at)) / HOUR_MS;
  const readings = history.filter((s) => typeof s.h === "number");
  const hours = hoursOut < HOURLY + 24 && readings.length >= 2;
  const hourSpan = hoursOut <= 24 ? 24 : HOURLY;
  const usualByHour = (key: keyof Growth) => {
    const followed = peers.filter((p) => p.id !== post.id).map((p) => byHour(histories.get(p.id) ?? [], hourSpan + 1, 2)[key]).filter((line) => line[hourSpan] !== null);
    return Array.from({ length: hourSpan + 1 }, (_, hour) => (followed.length >= FEW ? median(followed.map((line) => line[hour]!)) : null));
  };
  // By the day, a point is where it stood at the end of that day, and the line starts at nothing:
  // unless it was already out for days when the page was connected.
  const fromZero = (line: (number | null)[]) => [line[0] !== null || line[1] !== null ? 0 : null, ...line.slice(0, -1)];
  const zeroed = (g: Growth): Growth => ({ views: fromZero(g.views), reach: fromZero(g.reach), interactions: fromZero(g.interactions) });
  const drawn = hours ? byHour(history, hourSpan + 1) : zeroed(grown);
  const drawnUsual = hours ? { views: usualByHour("views"), reach: usualByHour("reach"), interactions: usualByHour("interactions") } : zeroed(usualGrown);

  // Its rates beside the usual ones of the page's posts of that kind.
  const rates = RATES.flatMap((key) => {
    const value = rateOf(post.metrics, key);
    if (value === null) return [];
    const theirs = peers.filter((p) => p.id !== post.id).map((p) => rateOf(p.metrics, key)).filter((v): v is number => v !== null);
    return [{ key, value, usual: theirs.length >= FEW ? median(theirs) : null }];
  });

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
    rates,
    lists: source.lists,
    twin: source.twin,
    // One value a step, an hour or a day, from the moment it went out.
    growth: {
      unit: hours ? ("hour" as const) : ("day" as const),
      span: hours ? hourSpan : span,
      points: hours ? readings.length : grown.views.filter((v) => v !== null).length,
      // Whether more is still to come.
      open: age < GROWTH_DAYS,
      ...drawn,
      usual: drawnUsual,
    },
  };
}
