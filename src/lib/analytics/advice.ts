// What to do next, worked out from the numbers: tips (each one names the figure behind it and
// one thing to do) and a week of posts (which day, what time, which format, what about). Rules,
// not guesses: a tip only appears when the page's own numbers show it, with enough posts behind
// it to mean something. Always over the same windows (the last 4 weeks against the 4 before,
// and the last 90 days for formats and timing), whatever period the screen shows.

import { DAYPARTS, type DayIndex, type Placed, daypartOf, followersTotal, formats, median, perWeek, score, series, sumOf, timing, total, within } from "./compute";
import { compact, excerpt, full, pct, times } from "./format";
import { WEEKDAYS, addDays, clock, daysEnding, shortDay } from "./time";
import { KIND, POST_KIND, type AccountRow, type Kind, type OnlineRow, type PostKind, type QueryRow, type SourceRow } from "./types";

export type TipGroup = "fix" | "keep" | "try";
export type Tip = { id: string; group: TipGroup; page: Kind | null; title: string; proof: string; action: string; weight: number };
// A post of the week. `also`: the other pages the same video goes out on.
export type Slot = { weekday: number; hour: number; minute: number; accountId: string; page: Kind; format: PostKind; idea: string; why: string; also: { accountId: string; page: Kind; format: PostKind }[] };
export type Plan = { slots: Slot[]; perWeek: { page: Kind; count: number }[]; basis: string };
export type Pillar = { name: string; description?: string; ideas?: string[] };

export type AdviceInput = {
  accounts: AccountRow[];
  index: DayIndex;
  posts: Placed[];
  lists: Record<string, Record<string, unknown[]>>;
  // The last full day.
  end: string;
  pillars: Pillar[];
};

const VIDEO: PostKind[] = ["reel", "short", "video"];
const many = (k: PostKind) => POST_KIND[k].many.toLowerCase();
const one = (k: PostKind) => POST_KIND[k].one.toLowerCase();
const quote = (text: string | null) => (text ? `"${excerpt(text, 56)}"` : "your best post");
const plural = (n: number, word: string) => `${full(n)} ${word}${n === 1 ? "" : "s"}`;

export function advise(input: AdviceInput): { tips: Tip[]; plan: Plan } {
  const { accounts, index, end, lists } = input;
  const tips: Tip[] = [];
  const add = (tip: Tip) => tips.push(tip);
  const social = accounts.filter((a) => KIND[a.kind].social);
  const last28 = daysEnding(end, 28);
  const prev28 = daysEnding(addDays(end, -28), 28);
  const last90 = daysEnding(end, 90);
  const searchIdeas: string[] = [];
  const remakes: string[] = [];
  const timingBy = new Map<string, ReturnType<typeof timing>>();
  const online = (a: AccountRow) => ((lists[a.id]?.online ?? []) as OnlineRow[]).filter((r) => Array.isArray(r.hours));

  for (const a of social) {
    const name = KIND[a.kind].name;
    const mine = input.posts.filter((p) => p.account_id === a.id);
    if (!mine.length) continue;
    const now = within(mine, last28);
    const before = within(mine, prev28);
    const p90 = within(mine, last90);
    const views = total(index, [a.id], "views", end, 28);

    // ---- rhythm
    if (!now.length && before.length) {
      add({ id: `quiet:${a.id}`, group: "fix", page: a.kind, weight: 95, title: `Nothing went out on ${name} in 4 weeks`, proof: `You posted ${plural(before.length, "time")} in the 4 weeks before.${views.change !== null && views.change < -0.1 ? ` Views fell ${pct(-views.change)} since.` : ""}`, action: "Get one post out this week, then follow the plan." });
    } else if (before.length >= 4 && now.length <= before.length * 0.6) {
      add({ id: `less:${a.id}`, group: "fix", page: a.kind, weight: 80, title: `You're posting less on ${name}`, proof: `${plural(now.length, "post")} in the last 4 weeks, ${before.length} in the 4 before.${views.change !== null && views.change < -0.1 ? ` Views fell ${pct(-views.change)}.` : ""}`, action: `Come back to ${Math.max(3, Math.round(before.length / 4))} posts a week: the plan gives the days and times.` });
    } else if (before.length >= 2 && now.length >= before.length * 1.4 && views.change !== null && views.change > 0.1) {
      add({ id: `more:${a.id}`, group: "keep", page: a.kind, weight: 42, title: `Posting more on ${name} is paying off`, proof: `${now.length} posts in the last 4 weeks against ${before.length} before, and views are up ${pct(views.change)}.`, action: "Hold this rhythm for the next 4 weeks." });
    }
    // Do the busy weeks bring more? The page's own views, week by week, over 12 weeks.
    const weeks = perWeek(mine, end, 12).map((w) => ({ ...w, views: sumOf(series(index, [a.id], "views", daysEnding(w.to, 7))) }));
    const typical = Math.max(2, Math.ceil(median(weeks.map((w) => w.count))));
    const busy = weeks.filter((w) => w.count >= typical + 1);
    const calm = weeks.filter((w) => w.count < typical + 1 && w.views > 0);
    if (busy.length >= 3 && calm.length >= 3) {
      const ratio = median(busy.map((w) => w.views)) / Math.max(1, median(calm.map((w) => w.views)));
      if (ratio >= 1.3) add({ id: `weeks:${a.id}`, group: "try", page: a.kind, weight: 62, title: `Weeks with ${typical + 1} posts or more bring ${times(ratio)} the views`, proof: `Over the last 12 weeks on ${name}: ${busy.length} such weeks against ${calm.length} quieter ones.`, action: `Plan ${typical + 1} posts every week rather than a lot one week and none the next.` });
    }

    // ---- formats
    const f = formats(p90).filter((s) => s.count >= 3);
    if (f.length >= 2) {
      const best = f[0];
      const weak = f.at(-1)!;
      const ratio = best.views / Math.max(1, weak.views);
      const part = best.count / p90.length;
      if (ratio >= 1.3) {
        add({
          id: `format:${a.id}`,
          group: part < 0.5 ? "try" : "keep",
          page: a.kind,
          weight: part < 0.5 ? 86 : 50,
          title: `${POST_KIND[best.kind].many} bring ${times(ratio)} the views of ${many(weak.kind)}`,
          proof: `On ${name}, a typical ${one(best.kind)} gets ${compact(best.views)} views and a typical ${one(weak.kind)} ${compact(weak.views)} (last 90 days, ${best.count} and ${weak.count} posts).`,
          action: part < 0.5 ? `Only ${best.count} of your last ${p90.length} posts were ${many(best.kind)}. Make them at least half.` : `Keep ${many(best.kind)} as your main format.`,
        });
      }
      const saved = [...f].sort((x, y) => y.saves - x.saves)[0];
      if (saved.kind !== best.kind && saved.saves >= 3 && saved.saves >= 1.5 * Math.max(1, best.saves)) {
        add({ id: `saves:${a.id}`, group: "try", page: a.kind, weight: 48, title: `${POST_KIND[saved.kind].many} get saved ${times(saved.saves / Math.max(1, best.saves))} more than ${many(best.kind)}`, proof: `${Math.round(saved.saves)} saves per ${one(saved.kind)} on average, ${Math.round(best.saves)} per ${one(best.kind)}.`, action: `Use ${many(saved.kind)} to teach: steps, a checklist, a before and after. People save what they want to come back to.` });
      }
    }

    // ---- timing
    if (p90.length >= 8) {
      const t = timing(p90);
      timingBy.set(a.id, t);
      const days = t.weekdays.map((s, w) => ({ ...s, w })).filter((s) => s.count >= 2).sort((x, y) => y.lift - x.lift);
      if (days.length >= 3 && days[0].lift >= 1.25) {
        add({ id: `day:${a.id}`, group: "try", page: a.kind, weight: 60, title: `${WEEKDAYS[days[0].w]} is your best day on ${name}`, proof: `Posts on ${WEEKDAYS[days[0].w]}s get ${times(days[0].lift)} your usual views (${days[0].count} posts in 90 days).`, action: `Put your strongest post of the week on ${WEEKDAYS[days[0].w]}.` });
      }
      const parts = t.dayparts.filter((s) => s.count >= 3).sort((x, y) => y.lift - x.lift);
      const used = [...t.dayparts].sort((x, y) => y.count - x.count)[0];
      let timed = false;
      if (parts.length >= 2 && parts[0].lift >= 1.25) {
        timed = true;
        if (parts[0].part.key !== used.part.key) {
          // The hour inside that part of the day when the most followers are online, if known.
          const all = online(a);
          const inside = all.length === 7 ? Array.from({ length: 24 }, (_, h) => ({ h, v: all.reduce((sum, r) => sum + (r.hours[h] ?? 0), 0) })).filter(({ h }) => daypartOf(h).key === parts[0].part.key).sort((x, y) => y.v - x.v)[0] : undefined;
          add({ id: `hour:${a.id}`, group: "fix", page: a.kind, weight: 78, title: `Your ${name} posts do better in the ${parts[0].part.label.toLowerCase()}`, proof: `Posts published ${parts[0].part.range} get ${times(parts[0].lift)} your usual views, but ${pct(used.count / p90.length, 0)} of yours go out ${used.part.range}.`, action: `Move your posting time to around ${clock(inside?.h ?? parts[0].part.at)}.` });
        } else {
          add({ id: `hour:${a.id}`, group: "keep", page: a.kind, weight: 36, title: `Your posting time on ${name} works`, proof: `Posts published ${parts[0].part.range} get ${times(parts[0].lift)} your usual views, and that's when most of yours go out.`, action: "Keep it." });
        }
      }
      const grid = online(a);
      if (!timed && grid.length === 7) {
        const byHour = Array.from({ length: 24 }, (_, h) => grid.reduce((s, r) => s + (r.hours[h] ?? 0), 0));
        const peak = byHour.indexOf(Math.max(...byHour));
        const near = p90.filter((p) => Math.min(Math.abs(p.hour - peak), 24 - Math.abs(p.hour - peak)) <= 2).length;
        const usualHour = Math.round(median(p90.map((p) => p.hour)));
        if (byHour[peak] > 0 && near / p90.length < 0.34) {
          add({ id: `online:${a.id}`, group: "fix", page: a.kind, weight: 66, title: `Your followers are online around ${clock(peak)}, you post around ${clock(usualHour)}`, proof: `Only ${near} of your last ${p90.length} posts went out within two hours of that peak.`, action: `Try posting at ${clock(Math.max(0, peak - 1))} for the next two weeks and compare.` });
        }
      }
    }

    // ---- how long people watch
    const short = p90.filter((p) => (p.kind === "reel" || p.kind === "short") && typeof p.metrics.avg_watch_seconds === "number");
    if (short.length >= 4) {
      const typicalWatch = median(short.map((p) => p.metrics.avg_watch_seconds!));
      const held = [...short].sort((x, y) => y.metrics.avg_watch_seconds! - x.metrics.avg_watch_seconds!)[0];
      if (typicalWatch < 5) {
        add({ id: `hook:${a.id}`, group: "fix", page: a.kind, weight: 70, title: `People leave your ${many(short[0].kind)} after ${typicalWatch.toFixed(1)} seconds`, proof: `That's the typical watch time over your last ${short.length} ${many(short[0].kind)}. The one that held attention longest (${held.metrics.avg_watch_seconds!.toFixed(1)} s): ${quote(held.caption)}.`, action: "Open on the result or the question, never on a greeting, and put the first words on screen." });
      }
    }
    const long = p90.filter((p) => p.kind === "video" && typeof p.metrics.retention === "number");
    if (a.kind === "youtube" && long.length >= 3) {
      const kept = median(long.map((p) => p.metrics.retention!));
      if (kept < 0.35) add({ id: `retention:${a.id}`, group: "fix", page: a.kind, weight: 58, title: `Viewers watch ${pct(kept, 0)} of your videos`, proof: `Typical over your last ${long.length} long videos on YouTube.`, action: "Cut the intro: say what they'll get in the first 15 seconds, then deliver it in order." });
    }

    // ---- the post to repeat
    const usual = median(p90.map(score));
    const top = [...(now.length ? now : p90)].sort((x, y) => score(y) - score(x))[0];
    if (top && usual > 0 && p90.length >= 5 && score(top) >= 2 * usual) {
      add({ id: `top:${a.id}`, group: "try", page: a.kind, weight: 70 + Math.min(8, score(top) / usual), title: `One ${name} post did ${times(score(top) / usual)} your usual`, proof: `${quote(top.caption)} (${one(top.kind)}, ${shortDay(top.day)}) got ${compact(score(top))} views; a typical post gets ${compact(usual)}.`, action: "Make a second one on the same subject: a new angle, the same kind of opening." });
      if (top.caption) remakes.push(`A second take on ${quote(top.caption)}`);
    }

    // ---- reactions
    const inter = total(index, [a.id], "interactions", end, 28);
    if (views.now >= 500 && views.before !== null && views.before >= 500 && inter.before !== null) {
      const rate = inter.now / views.now;
      const earlier = inter.before / views.before;
      const moved = earlier > 0 ? (rate - earlier) / earlier : 0;
      if (moved <= -0.2) add({ id: `react:${a.id}`, group: "fix", page: a.kind, weight: 54, title: `Fewer people react to your ${name} posts`, proof: `${pct(rate, 1)} of views led to a like, a comment, a share or a save, down from ${pct(earlier, 1)} in the 4 weeks before.`, action: "End each post with one clear ask: a question to answer, or a reason to save it." });
      else if (moved >= 0.2) add({ id: `react:${a.id}`, group: "keep", page: a.kind, weight: 30, title: `More people react to your ${name} posts`, proof: `${pct(rate, 1)} of views led to a like, a comment, a share or a save, up from ${pct(earlier, 1)}.`, action: "Look at the last 4 weeks' posts in the table: that's the tone to keep." });
    }

    // ---- the link
    const taps = total(index, [a.id], "link_clicks", end, 28);
    if (a.kind === "instagram" && views.now >= 2000 && sumOf(taps.series.map((v) => (v === null ? null : 1))) >= 14 && taps.now / views.now < 0.002) {
      add({ id: `link:${a.id}`, group: "try", page: a.kind, weight: 44, title: "Almost nobody taps your link", proof: `${plural(taps.now, "link tap")} for ${compact(views.now)} views in 4 weeks.`, action: "Say where the link is at the end of your videos, and keep one link in your bio that leads to one page." });
    }
  }

  // ---- followers, all social pages together
  if (social.length) {
    const followers = followersTotal(index, social, end, 28);
    const news = total(index, social.map((a) => a.id), "follows", end, 28);
    const where = social.length === 1 ? KIND[social[0].kind].name : `your ${social.length} pages`;
    if (followers.gained !== null && followers.gained < 0) {
      add({ id: "followers", group: "fix", page: null, weight: 72, title: `You lost ${full(-followers.gained)} followers in 4 weeks`, proof: `${compact(followers.now)} in total across ${where}.`, action: "Look at what went out just before the drop in the Content tab, and go back to the format that works." });
    } else if (followers.gained !== null && followers.gained > 0) {
      add({ id: "followers", group: "keep", page: null, weight: 34, title: `${full(followers.gained)} more followers in 4 weeks`, proof: `${compact(followers.now)} in total across ${where}${followers.change !== null ? `, up ${pct(followers.change)}` : ""}.${news.change !== null && Math.abs(news.change) >= 0.15 ? ` New followers are ${news.change > 0 ? "up" : "down"} ${pct(Math.abs(news.change))} on the 4 weeks before.` : ""}`, action: "Stay on the plan: it keeps what brought them." });
    }
  }

  // ---- cross-posting
  const primary = social.find((a) => a.kind === "instagram") ?? social.find((a) => a.kind === "facebook") ?? social[0];
  const count = (a: AccountRow | undefined, kinds: PostKind[]) => (a ? within(input.posts.filter((p) => p.account_id === a.id), last28).filter((p) => kinds.includes(p.kind)).length : 0);
  const ig = social.find((a) => a.kind === "instagram");
  const reels = count(ig, ["reel"]);
  if (ig && reels >= 4) {
    const yt = social.find((a) => a.kind === "youtube");
    const fb = social.find((a) => a.kind === "facebook");
    if (yt && count(yt, ["short"]) < reels / 2) add({ id: "cross:youtube", group: "try", page: "youtube", weight: 57, title: "Your reels aren't on YouTube Shorts", proof: `${reels} reels on Instagram in 4 weeks, ${count(yt, ["short"])} Shorts on YouTube.`, action: "Post each reel as a Short the same day: the same video, no extra work." });
    if (fb && count(fb, ["video", "reel"]) < reels / 2) add({ id: "cross:facebook", group: "try", page: "facebook", weight: 46, title: "Your reels aren't on Facebook", proof: `${reels} reels on Instagram in 4 weeks, ${count(fb, ["video", "reel"])} videos on your Facebook Page.`, action: "Share each reel to your Page when you post it." });
  }

  // ---- the website
  for (const a of accounts.filter((x) => x.kind === "website")) {
    const sessions = total(index, [a.id], "sessions", end, 28);
    const channels = (days: string[]) => {
      const sum: Record<string, number> = {};
      for (const day of days) for (const [name, n] of Object.entries(index.get(a.id)?.get(day)?.channels ?? {})) sum[name] = (sum[name] ?? 0) + n;
      return sum;
    };
    const cNow = channels(last28);
    const cBefore = channels(prev28);
    const moves = Object.keys({ ...cNow, ...cBefore }).map((name) => ({ name, diff: (cNow[name] ?? 0) - (cBefore[name] ?? 0) }));
    if (sessions.change !== null && sessions.change <= -0.15) {
      const worst = moves.sort((x, y) => x.diff - y.diff)[0];
      add({ id: `visits:${a.id}`, group: "fix", page: "website", weight: 60, title: `Website visits are down ${pct(-sessions.change)}`, proof: `${full(sessions.now)} visits in 4 weeks, ${full(sessions.before!)} in the 4 before.${worst && worst.diff < 0 ? ` The biggest drop comes from ${worst.name} (${full(-worst.diff)} fewer).` : ""}`, action: "Open the Website tab to see which pages lost visits, and bring that source back first." });
    } else if (sessions.change !== null && sessions.change >= 0.15) {
      const best = moves.sort((x, y) => y.diff - x.diff)[0];
      add({ id: `visits:${a.id}`, group: "keep", page: "website", weight: 33, title: `Website visits are up ${pct(sessions.change)}`, proof: `${full(sessions.now)} visits in 4 weeks, ${full(sessions.before!)} in the 4 before.${best && best.diff > 0 ? ` Most of the gain comes from ${best.name} (${full(best.diff)} more).` : ""}`, action: "Keep feeding that source." });
    }
    const socialViews = sumOf(social.flatMap((s) => series(index, [s.id], "views", last28)));
    const fromSocial = (cNow["Organic Social"] ?? 0) + (cNow["Organic Video"] ?? 0);
    if (social.length && socialViews >= 5000 && sessions.now >= 100 && fromSocial / sessions.now < 0.1) {
      add({ id: `social-site:${a.id}`, group: "try", page: "website", weight: 52, title: "Your videos don't send people to your site yet", proof: `${compact(socialViews)} views on social media in 4 weeks, ${plural(fromSocial, "visit")} to your site from it.`, action: "Give one reason to click in each video (a guide, a price, a booking), and put that page in your bio." });
    }
    const sources = ((lists[a.id]?.["sources:28"] ?? []) as SourceRow[]).filter((s) => s.sessions >= 30);
    const allSessions = sources.reduce((t, s) => t + s.sessions, 0);
    const allResults = sources.reduce((t, s) => t + s.conversions, 0);
    if (allSessions >= 200 && allResults === 0) {
      add({ id: `results:${a.id}`, group: "try", page: "website", weight: 40, title: "Your website doesn't count any result yet", proof: "No key event is set in Google Analytics, so a booking or a form sent isn't counted.", action: "Mark your contact form or your booking as a key event in Google Analytics: this app then shows which sources bring clients." });
    } else if (allResults >= 5) {
      const overall = allResults / allSessions;
      const best = [...sources].filter((s) => s.conversions >= 3).sort((x, y) => y.conversions / y.sessions - x.conversions / x.sessions)[0];
      if (best && best.conversions / best.sessions >= 1.8 * overall) {
        add({ id: `source:${a.id}`, group: "try", page: "website", weight: 53, title: `Visitors from ${best.label} act ${times(best.conversions / best.sessions / overall)} more often`, proof: `${pct(best.conversions / best.sessions, 1)} of them complete a key action, against ${pct(overall, 1)} on average (${full(best.sessions)} visits in 4 weeks).`, action: "Send more people that way: it's your best source of results, not just of visits." });
      }
    }
  }

  // ---- Google Search
  for (const a of accounts.filter((x) => x.kind === "search")) {
    const queries = (lists[a.id]?.["queries:28"] ?? []) as QueryRow[];
    const shown = queries.reduce((t, q) => t + q.impressions, 0);
    const open = queries.filter((q) => q.impressions >= Math.max(40, shown * 0.02) && q.position >= 4.5 && q.position <= 20 && q.clicks / Math.max(1, q.impressions) < 0.03).sort((x, y) => y.impressions - x.impressions);
    if (open[0]) {
      add({ id: `search:${a.id}`, group: "try", page: "search", weight: 68, title: `People search "${excerpt(open[0].label, 40)}" and find you too low`, proof: `Google showed your site ${full(open[0].impressions)} times for it in 4 weeks, around position ${Math.round(open[0].position)}, for ${plural(open[0].clicks, "click")}.`, action: "Make a video and a page that answer exactly that, with the same words in the title." });
    }
    for (const q of open.slice(0, 3)) searchIdeas.push(`Answer what people search: "${excerpt(q.label, 44)}"`);
    const clicks = total(index, [a.id], "clicks", end, 28);
    if (clicks.change !== null && clicks.change <= -0.2) add({ id: `clicks:${a.id}`, group: "fix", page: "search", weight: 45, title: `Clicks from Google are down ${pct(-clicks.change)}`, proof: `${full(clicks.now)} clicks in 4 weeks, ${full(clicks.before!)} in the 4 before.`, action: "Check in the Website tab which searches dropped, and refresh the pages they lead to." });
    else if (clicks.change !== null && clicks.change >= 0.2) add({ id: `clicks:${a.id}`, group: "keep", page: "search", weight: 30, title: `Clicks from Google are up ${pct(clicks.change)}`, proof: `${full(clicks.now)} clicks in 4 weeks, ${full(clicks.before!)} in the 4 before.`, action: "Keep publishing on the subjects that bring them (the Website tab lists them)." });
  }

  // The weightiest first; one "post to repeat" in all, two of any other kind, and a few per group.
  const order: Record<TipGroup, number> = { fix: 5, try: 6, keep: 4 };
  const seen = new Map<string, number>();
  const varied = [...tips]
    .sort((x, y) => y.weight - x.weight)
    .filter((t) => {
      const kind = t.id.split(":")[0];
      const n = seen.get(kind) ?? 0;
      seen.set(kind, n + 1);
      return n < (kind === "top" ? 1 : 2);
    });
  const kept = (["fix", "try", "keep"] as TipGroup[]).flatMap((g) => varied.filter((t) => t.group === g).slice(0, order[g]));

  return { tips: kept.sort((x, y) => y.weight - x.weight), plan: buildPlan(input, social, primary, timingBy, online, { searchIdeas, remakes }) };
}

// ---------------------------------------------------------------- the week of posts

const DEFAULT_DAYS = [2, 4, 6, 1, 3, 5, 0];
const FALLBACK_FORMATS: Record<string, PostKind[]> = { instagram: ["reel", "carousel"], facebook: ["video", "image"], youtube: ["short", "video"] };
const GENERIC: Record<PostKind, string[]> = {
  reel: ["One mistake your clients make, and how to avoid it", "A question you get every week, answered in 30 seconds", "Show the result first, then how you got there"],
  short: ["One mistake your clients make, and how to avoid it", "A question you get every week, answered in 30 seconds", "Show the result first, then how you got there"],
  video: ["The full answer to the question you're asked most", "A client's story, from the problem to the result"],
  carousel: ["Three steps to one result, one step per slide", "A checklist people will want to save"],
  image: ["A client result, with one sentence on how", "The team at work, with what you're preparing"],
  text: ["A short opinion on something your clients get wrong"],
  link: ["Your best page, with one reason to read it"],
  live: ["A live question and answer"],
};

function buildPlan(
  input: AdviceInput,
  social: AccountRow[],
  primary: AccountRow | undefined,
  timingBy: Map<string, ReturnType<typeof timing>>,
  online: (a: AccountRow) => OnlineRow[],
  ideas: { searchIdeas: string[]; remakes: string[] },
): Plan {
  if (!primary) return { slots: [], perWeek: [], basis: "" };
  const { posts, end } = input;
  const last28 = daysEnding(end, 28);
  const last90 = daysEnding(end, 90);
  const of = (a: AccountRow, days: string[]) => within(posts.filter((p) => p.account_id === a.id), days);
  const rate = (a: AccountRow) => of(a, last28).length / 4;

  // How many a week: what the page does now, never less than a rhythm that can work.
  const floor: Record<string, number> = { instagram: 3, facebook: 2, youtube: 1 };
  const n = Math.min(5, Math.max(floor[primary.kind] ?? 2, Math.round(rate(primary))));

  // Which days: the ones the page's posts do best on, then when its followers are online.
  const t = timingBy.get(primary.id);
  const grid = online(primary);
  const onlineDay = grid.length === 7 ? grid.map((r) => r.hours.reduce((s, v) => s + v, 0)) : null;
  const onlineMean = onlineDay ? onlineDay.reduce((s, v) => s + v, 0) / 7 || 1 : 1;
  const known = !!t && t.weekdays.filter((s) => s.count >= 2).length >= 3;
  const dayScore = Array.from({ length: 7 }, (_, w) => {
    const lift = t && t.weekdays[w].count >= 2 ? t.weekdays[w].lift : known ? 0.9 : 1;
    return lift * (onlineDay ? 0.7 + 0.3 * (onlineDay[w] / onlineMean) : 1) + (known || onlineDay ? 0 : (7 - DEFAULT_DAYS.indexOf(w)) * 0.001);
  });
  const picked: number[] = [];
  const left = dayScore.map((s, w) => ({ s, w }));
  while (picked.length < n && left.length) {
    left.sort((x, y) => y.s - x.s);
    const best = left.shift()!;
    picked.push(best.w);
    // Spread the week: the day before and the day after count a little less.
    for (const other of left) if (Math.abs(other.w - best.w) === 1 || Math.abs(other.w - best.w) === 6) other.s *= 0.88;
  }
  picked.sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));

  // What time: the part of the day the page's posts do best in, at the hour its followers are
  // most online within it.
  // The same order of proof as the tips: a part of the day that clearly does better, else when
  // the followers are online, else a part of the day that does a little better, else a start.
  const tested = t?.dayparts.filter((s) => s.count >= 3).sort((x, y) => y.lift - x.lift) ?? [];
  const clear = tested.length >= 2 && tested[0].lift >= 1.25 ? tested[0] : undefined;
  const slight = tested.length >= 2 && tested[0].lift >= 1.1 ? tested[0] : undefined;
  const part = clear ?? (grid.length === 7 ? undefined : slight);
  const hourFor = (w: number) => {
    const hours = grid.length === 7 ? grid.find((r) => r.weekday === w)?.hours : undefined;
    if (part) {
      const inside = hours?.map((v, h) => ({ v, h })).filter(({ h }) => daypartOf(h).key === part.part.key).sort((x, y) => y.v - x.v)[0];
      return { hour: inside?.h ?? part.part.at, why: `posts published ${part.part.range} get ${times(part.lift)} your usual views` };
    }
    if (hours && Math.max(...hours) > 0) {
      const peak = hours.indexOf(Math.max(...hours));
      return { hour: Math.max(6, peak - 1), why: `your followers are most online around ${clock(peak)} that day` };
    }
    return { hour: DAYPARTS[3].at, why: "a starting point (early evening) until your own posts say more" };
  };

  // Which formats: the best one for most of the week, the second for the rest.
  const ranked = formats(of(primary, last90)).filter((f) => f.count >= 2).map((f) => f.kind);
  const usable = ranked.length ? ranked : FALLBACK_FORMATS[primary.kind] ?? ["video"];
  const main = Math.max(1, Math.ceil(n * 0.6));
  const formatAt = (i: number): PostKind => (i < main || usable.length < 2 ? usable[0] : usable[1]);

  // What about: the searches the site is found too low on, the post worth doing again, the
  // strategy's own ideas, then a few that always work.
  const fromStrategy = input.pillars.flatMap((p) => (p.ideas ?? []).slice(0, 2).map((idea) => `${p.name}: ${idea}`));
  const queue = [...ideas.remakes.slice(0, 1), ...ideas.searchIdeas.slice(0, 2)];
  // Strategy ideas and search ideas take turns after the first ones.
  const rest = fromStrategy.slice();
  const used = new Map<PostKind, number>();
  const ideaFor = (format: PostKind) => {
    const next = queue.shift() ?? rest.shift();
    if (next) return next;
    const k = used.get(format) ?? 0;
    used.set(format, k + 1);
    return GENERIC[format][k % GENERIC[format].length];
  };

  const slots: Slot[] = [];
  // The best day takes the best format first.
  const byStrength = [...picked].sort((a, b) => dayScore[b] - dayScore[a]);
  const formatOf = new Map(byStrength.map((w, i) => [w, formatAt(i)]));
  for (const w of picked) {
    const { hour, why } = hourFor(w);
    const format = formatOf.get(w)!;
    const dayWhy = t && t.weekdays[w].count >= 2 && t.weekdays[w].lift >= 1.15 ? `${WEEKDAYS[w]} posts get ${times(t.weekdays[w].lift)} your usual views; ` : "";
    slots.push({ weekday: w, hour, minute: 0, accountId: primary.id, page: primary.kind, format, idea: ideaFor(format), why: `${dayWhy}${why}`.replace(/^./, (c) => c.toUpperCase()), also: [] });
  }

  // The other pages take the week's videos: the same video, posted there too, no extra work.
  const perWeekCount: { page: Kind; count: number }[] = [{ page: primary.kind, count: slots.length }];
  const videoSlots = slots.filter((s) => VIDEO.includes(s.format));
  for (const other of social.filter((a) => a.id !== primary.id)) {
    const format: PostKind = other.kind === "youtube" ? "short" : other.kind === "instagram" ? "reel" : "video";
    for (const s of videoSlots) s.also.push({ accountId: other.id, page: other.kind, format });
    let total = videoSlots.length;
    // A channel that publishes long videos keeps one a week.
    if (other.kind === "youtube" && of(other, last90).filter((p) => p.kind === "video").length >= 3) {
      const free = [6, 0, 3].find((w) => !videoSlots.some((s) => s.weekday === w)) ?? 6;
      slots.push({ weekday: free, hour: 10, minute: 0, accountId: other.id, page: "youtube", format: "video", idea: rest.shift() ?? GENERIC.video[0], why: "Your long videos, once a week: they keep bringing views for months", also: [] });
      total++;
    }
    if (total) perWeekCount.push({ page: other.kind, count: total });
  }

  slots.sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7) || a.hour - b.hour || (a.accountId === primary.id ? -1 : 1));
  const basis = known || part || onlineDay ? "Built from your last 90 days: what each format brings, the days and hours your posts do best, and when your followers are online." : "A starting plan: there aren't enough posts yet to see your best days and hours. It gets sharper as you post.";
  return { slots, perWeek: perWeekCount, basis };
}
