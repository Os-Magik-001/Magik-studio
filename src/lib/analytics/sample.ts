import "server-only";
import { addDays, daysBetween, daysEnding, instantAt, today, weekdayOf } from "./time";
import type { Numbers } from "./data";
import type { AccountRow, AgeRow, DayMetrics, Found, Kind, LabelRow, OnlineRow, PageRow, PostKind, QueryRow, ReadPost, Reading, Scope, SourceRow, Standing } from "./types";
import { HOURLY, PERIODS, scopeParam } from "./types";
import { l, type Lang } from "@/lib/i18n";

// Example numbers, so a studio manager can see the Analytics app filled in before any real page
// is connected. They are made up, the same every time for a given page, and always marked as an
// example. They are worked out when someone presses "See an example" and never stored: nothing
// else in the app can take them for a client's own numbers.

const SPAN = 200;

// A small repeatable random generator, started from a word.
function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const slug = (name: string) => name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "").slice(0, 24) || "yourbrand";

function sampleAccounts(name: string): Found[] {
  const s = slug(name);
  return [
    { kind: "instagram", externalId: `sample-ig-${s}`, name, handle: `@${s}`, url: null, followers: 8420 },
    { kind: "facebook", externalId: `sample-fb-${s}`, name, handle: null, url: null, followers: 3180 },
    { kind: "youtube", externalId: `sample-yt-${s}`, name, handle: `@${s}`, url: null, followers: 1260 },
    { kind: "website", externalId: `sample-web-${s}`, name: `${s}.com`, handle: null, url: null },
    { kind: "search", externalId: `sample-search-${s}`, name: `${s}.com`, handle: "Whole domain", url: null },
  ];
}

const CAPTIONS = [
  l("3 mistakes that quietly cost you clients", "3 erreurs qui vous coûtent des clients"),
  l("Behind the scenes of this week", "Dans les coulisses de la semaine"),
  l("What we'd do differently if we started today", "Ce qu'on ferait autrement si on commençait aujourd'hui"),
  l("A client asked us this, so here's the honest answer", "Un client nous a posé la question\u00a0: voici la vraie réponse"),
  l("Before and after: same budget, different plan", "Avant et après\u00a0: même budget, autre plan"),
  l("The 10-minute habit that changed our mornings", "L'habitude de 10 minutes qui a changé nos matins"),
  l("Stop doing this if you want people to trust you", "Arrêtez de faire ça si vous voulez qu'on vous fasse confiance"),
  l("How we price our work (and why)", "Comment on fixe nos prix (et pourquoi)"),
  l("A day with the team", "Une journée avec l'équipe"),
  l("The question everyone asks before they buy", "La question que tout le monde pose avant d'acheter"),
  l("Our most common request, explained in 30 seconds", "Notre demande la plus fréquente, expliquée en 30 secondes"),
  l("What nobody tells you about getting started", "Ce que personne ne vous dit avant de commencer"),
  l("We tried it for 30 days. Here's what happened", "On a essayé pendant 30 jours. Voici le résultat"),
  l("Three signs it's time to change your approach", "Trois signes qu'il est temps de changer d'approche"),
  l("Meet the person behind the work", "La personne derrière le travail"),
  l("This one detail makes all the difference", "Ce détail fait toute la différence"),
  l("A quick tour of how it's made", "Une visite rapide\u00a0: comment c'est fait"),
  l("Why we said no to this project", "Pourquoi on a dit non à ce projet"),
  l("The checklist we use before every launch", "La liste qu'on suit avant chaque lancement"),
  l("Your questions, answered", "Vos questions, nos réponses"),
  l("The result our client didn't expect", "Le résultat que notre client n'attendait pas"),
  l("Small change, big result", "Petit changement, grand résultat"),
  l("What a good first week looks like", "À quoi ressemble une bonne première semaine"),
  l("The story behind our name", "L'histoire derrière notre nom"),
];

// How a post's views spread over the days after it goes out.
const DECAY = [0.46, 0.24, 0.12, 0.07, 0.04, 0.03, 0.02, 0.02];

// The share of its views a post has a number of hours after it goes out: fast at first, then slower.
const spread = (hours: number) => 1 - Math.exp(-((Math.max(0, hours) / 30) ** 0.62));
const hoursSince = (at: string) => Math.max(1, (Date.now() - Date.parse(at)) / 3_600_000);

// How a post stood since it went out, ending on its numbers of now: every two hours of its first
// two days, then each day.
function standings(day: string, end: string, postedAt: string, views: number, reach: number, interactions: number): Standing[] {
  const out = hoursSince(postedAt);
  const at = (hours: number, d: string, h?: number): Standing => {
    const share = spread(hours) / spread(out);
    return { d, v: Math.round(views * share), r: Math.round(reach * share), i: Math.round(interactions * share), ...(h === undefined ? {} : { h }) };
  };
  const first = Array.from({ length: 24 }, (_, k) => 2 * (k + 1)).filter((h) => h < Math.min(out, HOURLY));
  const early = [...first, ...(out < HOURLY ? [out] : [HOURLY - 0.1])].map((h) => at(h, addDays(day, Math.floor(h / 24)), Math.round(h * 10) / 10));
  const daily = Array.from({ length: Math.min(29, daysBetween(day, end) + 1) }, (_, k) => k).filter((k) => 24 * (k + 1) <= out || k >= 2).map((k) => at(Math.min(out, 24 * (k + 1)), addDays(day, k)));
  return [...early, ...daily];
}

// How many viewers are left along a video: most go in the first seconds, the others stay.
function leaving(skip: number, watched: number): number[] {
  const stay = Math.max(0.05, Math.min(0.5, watched * 0.75));
  return Array.from({ length: 41 }, (_, i) => {
    const x = i / 40;
    const left = stay + (1 - stay) * Math.exp(-x * (10 + skip * 22));
    return Math.round(left * (1 - 0.35 * x) * 1000) / 1000;
  });
}

type Made = { posts: ReadPost[]; perDay: Map<string, { views: number; interactions: number; follows: number }> };

function social(kind: "instagram" | "facebook" | "youtube", seed: string, zone: string, end: string, followersNow: number, lang: Lang): Made {
  const r = rng(`${seed}:posts`);
  // A second one for what was added later, so the numbers already shown stay the same.
  const r2 = rng(`${seed}:more`);
  const posts: ReadPost[] = [];
  const perDay = new Map<string, { views: number; interactions: number; follows: number }>();
  const days = daysEnding(end, SPAN);
  // Which weekdays this page usually posts on.
  const usual: Record<string, number[]> = { instagram: [1, 3, 4, 6], facebook: [2, 5], youtube: [4] };
  days.forEach((day, index) => {
    const weekday = weekdayOf(day);
    const posting = usual[kind].includes(weekday) ? r() < 0.82 : r() < (kind === "instagram" ? 0.1 : 0.04);
    if (!posting) return;
    const growth = 0.55 + 0.45 * (index / SPAN);
    const pick = r();
    let type: PostKind;
    if (kind === "instagram") type = pick < 0.5 ? "reel" : pick < 0.8 ? "carousel" : "image";
    else if (kind === "facebook") type = pick < 0.35 ? "video" : pick < 0.75 ? "image" : "link";
    else type = pick < 0.55 ? "short" : "video";
    // Most posts go out late morning; the evening ones do better.
    const evening = r() < 0.28;
    const hour = evening ? 18 + Math.floor(r() * 2) : 10 + Math.floor(r() * 3);
    const audience = followersNow * growth;
    const strength: Record<PostKind, number> = { reel: 1.9, short: 1.5, video: kind === "youtube" ? 0.9 : 0.8, carousel: 0.62, image: 0.36, link: 0.2, text: 0.25, live: 0.5 };
    const tail = r() < 0.06 ? 2.4 + r() * 2.2 : 0.72 + r() * 0.56;
    const dayLift = weekday === 4 || weekday === 0 ? 1.28 : weekday === 6 ? 0.82 : 1;
    // The example tells one story: the evening posts are the ones that do best.
    const postedAt = instantAt(day, hour, Math.floor(r2() * 4) * 15, zone);
    const views = Math.round(audience * strength[type] * tail * (evening ? 2.1 : 1) * dayLift * spread(hoursSince(postedAt)));
    const reach = Math.round(views * (type === "reel" || type === "short" ? 0.78 : 0.86));
    const rate = (type === "carousel" ? 0.062 : type === "image" ? 0.05 : 0.038) * (0.75 + r() * 0.5);
    const interactions = Math.max(1, Math.round(views * rate));
    const saves = Math.round(interactions * (type === "carousel" ? 0.3 : 0.12));
    const shares = Math.round(interactions * (type === "reel" || type === "short" ? 0.14 : 0.06));
    const comments = Math.round(interactions * 0.07);
    const likes = Math.max(0, interactions - saves - shares - comments);
    const seconds = type === "reel" ? 18 + Math.floor(r() * 50) : type === "short" ? 20 + Math.floor(r() * 38) : type === "video" ? (kind === "youtube" ? 240 + Math.floor(r() * 600) : 45 + Math.floor(r() * 90)) : null;
    const retention = seconds ? Math.min(0.92, (type === "video" && kind === "youtube" ? 0.32 : 0.48) * (0.7 + r() * 0.6) * (seconds < 30 ? 1.25 : 1)) : undefined;
    const skip = Math.round((0.26 + r2() * 0.24) * 100) / 100;
    const across = 0.08 + r2() * 0.14;
    const follows = Math.round(views * (type === "reel" || type === "short" ? 0.0042 : 0.0016) * (0.5 + r()));
    posts.push({
      externalId: `${seed}-${day}`,
      kind: type,
      caption: CAPTIONS[Math.floor(r() * CAPTIONS.length)][lang],
      url: null,
      thumbnail: null,
      postedAt,
      seconds,
      metrics: {
        views,
        reach,
        likes,
        comments,
        shares,
        ...(kind === "youtube" ? {} : { saves }),
        interactions: kind === "youtube" ? likes + comments + shares : interactions,
        // Instagram gives these two for its photos and carousels, not for its reels.
        ...(type === "reel" ? { skip_rate: skip } : { follows, ...(kind === "instagram" ? { profile_visits: Math.round(views * (0.009 + r2() * 0.008)) } : {}) }),
        ...(kind === "instagram" ? { reposts: Math.round(shares * 0.22) } : {}),
        // The reels are also put on Facebook, which tells how long people watched.
        ...(type === "reel" ? { facebook_views: Math.round(views * across), total_reach: Math.round(reach * (1 + across * 0.9)), total_likes: likes + Math.round(likes * across * 0.7), total_comments: comments + Math.round(comments * across * 0.5) } : {}),
        ...(kind === "facebook" ? { follower_views: Math.round(views * (0.3 + across)), other_views: views - Math.round(views * (0.3 + across)) } : {}),
        ...(retention && (type === "reel" || kind === "facebook") ? { curve: leaving(skip, retention) } : {}),
        ...(seconds && retention ? { avg_watch_seconds: Math.round(seconds * retention), retention: Math.round(retention * 100) / 100, watch_minutes: Math.round((views * seconds * retention) / 60) } : {}),
      },
    });
    posts[posts.length - 1].history = standings(day, end, postedAt, views, reach, interactions);
    DECAY.forEach((share, offset) => {
      const d = addDays(day, offset);
      if (d > end) return;
      const row = perDay.get(d) ?? { views: 0, interactions: 0, follows: 0 };
      row.views += views * share;
      row.interactions += (kind === "youtube" ? likes + comments + shares : interactions) * share;
      row.follows += follows * share;
      perDay.set(d, row);
    });
  });
  return { posts, perDay };
}

const share = (rows: [string, number][], total: number): LabelRow[] => rows.map(([label, part]) => ({ label, value: Math.round(total * part) }));

function sampleReading(kind: Kind, seed: string, zoneGiven: string, followersNow: number | null, lang: Lang): Reading {
  const zone = zoneGiven || "UTC";
  const end = today(zone);
  const days = daysEnding(end, SPAN);
  const r = rng(`${seed}:days`);
  const out: { day: string; metrics: DayMetrics }[] = [];
  const breakdowns: Record<string, unknown[]> = {};

  if (kind === "instagram" || kind === "facebook" || kind === "youtube") {
    const now = followersNow ?? 5000;
    const { posts, perDay } = social(kind, seed, zone, end, now, lang);
    // Followers, walked back from today's count.
    const netByDay = days.map((day) => {
      const p = perDay.get(day);
      const drift = kind === "facebook" ? -0.4 + r() * 1.2 : 1 + r() * 4;
      return Math.round((p?.follows ?? 0) + drift - (kind === "facebook" ? 0.6 : 1.2) * r());
    });
    const totals: number[] = [];
    let running = now;
    for (let i = days.length - 1; i >= 0; i--) {
      totals[i] = running;
      running -= netByDay[i];
    }
    days.forEach((day, i) => {
      const p = perDay.get(day);
      const base = now * (kind === "instagram" ? 0.11 : kind === "facebook" ? 0.07 : 0.2) * (0.6 + 0.4 * (i / SPAN)) * (0.8 + r() * 0.4);
      const views = Math.round(base + (p?.views ?? 0));
      const interactions = Math.round(base * 0.012 + (p?.interactions ?? 0));
      const m: DayMetrics = { followers: totals[i], follows: netByDay[i], views, interactions };
      if (kind === "youtube") {
        m.watch_minutes = Math.round(views * (1.1 + r() * 0.5));
        m.likes = Math.round(interactions * 0.8);
        m.comments = Math.round(interactions * 0.08);
        m.shares = interactions - m.likes - m.comments;
      } else {
        m.reach = Math.round(views * (0.6 + r() * 0.1));
        m.likes = Math.round(interactions * 0.68);
        m.comments = Math.round(interactions * 0.07);
        m.shares = Math.round(interactions * 0.1);
        m.saves = Math.max(0, interactions - m.likes - m.comments - m.shares);
        m.profile_visits = Math.round(views * (0.028 + r() * 0.012));
        m.link_clicks = Math.round((m.profile_visits ?? 0) * (0.1 + r() * 0.06));
      }
      out.push({ day, metrics: m });
    });
    const ages: [string, number, number][] = [
      ["13-17", 0.01, 0.01],
      ["18-24", 0.11, 0.07],
      ["25-34", 0.24, 0.14],
      ["35-44", 0.17, 0.1],
      ["45-54", 0.07, 0.04],
      ["55-64", 0.02, 0.01],
      ["65+", 0.01, 0.0],
    ];
    // Facebook no longer shares who a Page's followers are: the example doesn't pretend to.
    if (kind === "facebook") return { profile: { followers: now }, days: out, posts, breakdowns };
    breakdowns.ages = ages.map(([label, women, men]) => ({ label, women: Math.round(now * women), men: Math.round(now * men), other: Math.round(now * 0.004) }) satisfies AgeRow);
    breakdowns.countries = share([["Canada", 0.71], ["United States", 0.11], ["France", 0.07], ["Belgium", 0.02], ["Morocco", 0.02], ["Switzerland", 0.01]], now);
    if (kind === "instagram") {
      breakdowns.cities = share([["Montréal", 0.34], ["Laval", 0.08], ["Québec", 0.07], ["Longueuil", 0.05], ["Toronto", 0.05], ["Gatineau", 0.03], ["Sherbrooke", 0.03], ["Ottawa", 0.02]], now);
    }
    if (kind === "instagram") {
      for (const n of PERIODS) {
        const recent = out.slice(-n);
        const people = recent.reduce((t, d) => t + (d.metrics.reach ?? 0), 0);
        const seen = recent.reduce((t, d) => t + (d.metrics.views ?? 0), 0);
        const mine = 0.38 + 0.04 * (90 / n > 5 ? 1 : 0);
        breakdowns[`viewers:${n}`] = share([["others", 1 - mine], ["followers", mine]], people);
        breakdowns[`surfaces:${n}`] = share([["reels", 0.64], ["posts", 0.21], ["stories", 0.15]], seen);
      }
      // Online at lunch, and most in the evening; a little later on weekends.
      breakdowns.online = Array.from({ length: 7 }, (_, weekday) => {
        const weekend = weekday === 0 || weekday === 6;
        const hours = Array.from({ length: 24 }, (_, h) => {
          const lunch = Math.exp(-((h - 12.5) ** 2) / 5) * 0.55;
          const evening = Math.exp(-((h - (weekend ? 20.5 : 19.5)) ** 2) / 7);
          const awake = h >= 7 && h <= 23 ? 0.22 : 0.05;
          const lift = weekday === 4 ? 1.12 : weekday === 0 ? 1.08 : 1;
          return Math.round(now * 0.19 * (awake + lunch + evening) * lift);
        });
        return { weekday, hours } satisfies OnlineRow;
      });
    }
    return { profile: { followers: now }, days: out, posts, breakdowns };
  }

  if (kind === "website") {
    const channels: [string, number][] = [["Organic Search", 0.38], ["Organic Social", 0.24], ["Direct", 0.2], ["Email", 0.07], ["Referral", 0.06], ["Paid Social", 0.05]];
    days.forEach((day, i) => {
      const weekday = weekdayOf(day);
      const sessions = Math.round(210 * (0.62 + 0.38 * (i / SPAN)) * (weekday === 0 || weekday === 6 ? 0.68 : 1) * (0.82 + r() * 0.36));
      const users = Math.round(sessions * 0.83);
      const split: Record<string, number> = {};
      let left = sessions;
      channels.forEach(([name, part], k) => {
        const n = k === channels.length - 1 ? left : Math.min(left, Math.round(sessions * part * (0.85 + r() * 0.3)));
        split[name] = n;
        left -= n;
      });
      out.push({ day, metrics: { sessions, users, new_users: Math.round(users * 0.71), pageviews: Math.round(sessions * 2.3), engaged_sessions: Math.round(sessions * 0.58), conversions: Math.round(sessions * (0.016 + r() * 0.014)), channels: split } });
    });
    const sumOf = (rows: typeof out) => {
      const t = { sessions: 0, users: 0, new_users: 0, pageviews: 0, engaged_sessions: 0, conversions: 0, seconds: 0 };
      for (const row of rows) {
        t.sessions += row.metrics.sessions ?? 0;
        t.users += Math.round((row.metrics.users ?? 0) * 0.9);
        t.new_users += Math.round((row.metrics.new_users ?? 0) * 0.9);
        t.pageviews += row.metrics.pageviews ?? 0;
        t.engaged_sessions += row.metrics.engaged_sessions ?? 0;
        t.conversions += row.metrics.conversions ?? 0;
      }
      t.seconds = t.sessions * 71;
      return t;
    };
    const full = out.slice(0, -1);
    for (const n of PERIODS) {
      const now = sumOf(full.slice(-n));
      breakdowns[`totals:${n}`] = [{ ...now, before: sumOf(full.slice(-2 * n, -n)) }];
      const pages: [string, number, number][] = [["/", 0.31, 38], ["/services", 0.17, 64], ["/pricing", 0.12, 82], ["/about", 0.07, 41], ["/contact", 0.06, 55], ["/blog/how-to-choose", 0.06, 148], ["/blog/common-mistakes", 0.05, 131], ["/portfolio", 0.05, 73], ["/book-a-call", 0.04, 96], ["/faq", 0.03, 60]];
      breakdowns[`pages:${n}`] = pages.map(([label, part, seconds]) => ({ label, views: Math.round(now.pageviews * part), users: Math.round(now.users * part * 1.4), seconds: Math.round(now.users * part * 1.4 * seconds) }) satisfies PageRow);
      const sources: [string, number, number][] = [["google / organic", 0.37, 0.024], ["instagram / social", 0.17, 0.011], ["(direct) / (none)", 0.2, 0.031], ["newsletter / email", 0.07, 0.052], ["facebook / social", 0.05, 0.009], ["l.instagram.com / referral", 0.04, 0.012], ["youtube / social", 0.03, 0.02], ["bing / organic", 0.02, 0.02]];
      breakdowns[`sources:${n}`] = sources.map(([label, part, rate]) => ({ label, sessions: Math.round(now.sessions * part), users: Math.round(now.users * part), conversions: Math.round(now.sessions * part * rate) }) satisfies SourceRow);
      breakdowns[`countries:${n}`] = share([["Canada", 0.74], ["United States", 0.12], ["France", 0.06], ["Belgium", 0.02], ["Morocco", 0.02]], now.sessions);
      breakdowns[`devices:${n}`] = share([["mobile", 0.68], ["desktop", 0.28], ["tablet", 0.04]], now.sessions);
    }
    return { profile: { timezone: zone }, days: full, posts: [], breakdowns };
  }

  // Google Search: the last three days haven't arrived yet, as with the real thing.
  const arrived = days.slice(0, -3);
  arrived.forEach((day, i) => {
    const weekday = weekdayOf(day);
    const impressions = Math.round(2100 * (0.55 + 0.45 * (i / SPAN)) * (weekday === 0 || weekday === 6 ? 0.8 : 1) * (0.85 + r() * 0.3));
    out.push({ day, metrics: { impressions, clicks: Math.round(impressions * (0.019 + r() * 0.008)), position: Math.round((16 - 4 * (i / SPAN) + r() * 1.6) * 10) / 10 } });
  });
  const s = seed.split("-").pop() ?? "yourbrand";
  for (const n of PERIODS) {
    const rows = out.slice(-n);
    const impressions = rows.reduce((t, row) => t + (row.metrics.impressions ?? 0), 0);
    const queries: [string, number, number, number][] = [
      [s, 0.06, 0.41, 1.2],
      [`${s} reviews`, 0.02, 0.22, 2.1],
      ["how much does it cost", 0.11, 0.008, 9.4],
      ["best service near me", 0.14, 0.006, 11.8],
      ["how to choose a provider", 0.09, 0.021, 6.3],
      ["common mistakes to avoid", 0.07, 0.018, 7.7],
      ["service montreal", 0.08, 0.034, 4.6],
      ["is it worth it", 0.05, 0.007, 13.2],
      ["price list", 0.04, 0.012, 8.9],
      ["book a consultation", 0.02, 0.06, 3.4],
      ["what to expect first visit", 0.03, 0.015, 10.1],
      ["alternatives", 0.03, 0.004, 17.5],
    ];
    breakdowns[`queries:${n}`] = queries.map(([label, part, ctr, position]) => ({ label, impressions: Math.round(impressions * part), clicks: Math.round(impressions * part * ctr), position }) satisfies QueryRow);
    const pages: [string, number, number, number][] = [["/", 0.2, 0.05, 4.2], ["/services", 0.18, 0.02, 8.8], ["/pricing", 0.14, 0.015, 9.6], ["/blog/how-to-choose", 0.16, 0.022, 6.4], ["/blog/common-mistakes", 0.12, 0.018, 7.9], ["/contact", 0.04, 0.04, 5.1]];
    breakdowns[`search_pages:${n}`] = pages.map(([label, part, ctr, position]) => ({ label, impressions: Math.round(impressions * part), clicks: Math.round(impressions * part * ctr), position }) satisfies QueryRow);
  }
  return { days: out, posts: [], breakdowns };
}

// ---------------------------------------------------------------- as the screens read it

// An example post's id says whose example it is: its page is worked out again from it.
const MARK = "example~";
const ZONE = "America/Toronto";
export const isExample = (id: string) => /^example~[a-z0-9-]+~[a-z0-9-]+$/i.test(id);
export const exampleScope = (id: string) => id.split("~")[1];

export function exampleNumbers(scope: Scope, name: string, lang: Lang): { accounts: AccountRow[]; numbers: Numbers; histories: Map<string, Standing[]> } {
  const now = new Date().toISOString();
  const numbers: Numbers = { days: [], posts: [], lists: {} };
  const histories = new Map<string, Standing[]>();
  const accounts = sampleAccounts(name).map((found): AccountRow => {
    const id = found.externalId;
    const reading = sampleReading(found.kind, id, ZONE, found.followers ?? null, lang);
    for (const d of reading.days) numbers.days.push({ account_id: id, ...d });
    for (const p of reading.posts) {
      const post = `${MARK}${scopeParam(scope)}~${p.externalId}`;
      histories.set(post, p.history ?? []);
      numbers.posts.push({ id: post, account_id: id, kind: p.kind, caption: p.caption, url: null, thumbnail_url: null, picture_path: null, posted_at: p.postedAt, seconds: p.seconds ?? null, metrics: p.metrics });
    }
    numbers.lists[id] = reading.breakdowns;
    return { id, connection_id: "example", client_id: scope.clientId, kind: found.kind, external_id: id, name: found.name, handle: found.handle ?? null, url: null, picture_url: null, active: true, followers: found.followers ?? null, timezone: ZONE, synced_at: now, sync_error: null, sync_started_at: null };
  });
  numbers.posts.sort((a, b) => Date.parse(b.posted_at) - Date.parse(a.posted_at));
  return { accounts, numbers, histories };
}
