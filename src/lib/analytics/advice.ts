// What to do next, worked out from the numbers: tips (each one names the figure behind it and
// one thing to do) and a week of posts (which day, what time, which format, what about). Rules,
// not guesses: a tip only appears when the page's own numbers show it, with enough posts behind
// it to mean something. Always over the same windows (the last 4 weeks against the 4 before,
// and the last 90 days for formats and timing), whatever period the screen shows. Written in
// English or in French: French sentences use plurals ("les reels") so no word has to agree.

import { l, plural, translator, type L, type Lang } from "@/lib/i18n";
import { DAYPARTS, type DayIndex, type Placed, daypartOf, followersTotal, formats, median, perWeek, score, series, sumOf, timing, total, within } from "./compute";
import { excerpt, numbers } from "./format";
import { addDays, clock as clockIn, daysEnding, shortDay, weekdayName } from "./time";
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

// The words a tip is built from, in one language.
function wordsFor(lang: Lang) {
  const say = translator(lang);
  const fr = lang === "fr";
  const n = numbers(lang);
  return {
    say,
    fr,
    ...n,
    page: (k: Kind) => say(KIND[k].name),
    many: (k: PostKind) => say(POST_KIND[k].many).toLowerCase(),
    one: (k: PostKind) => say(POST_KIND[k].one).toLowerCase(),
    quote: (text: string | null) => (text ? (fr ? `« ${excerpt(text, 56)} »` : `"${excerpt(text, 56)}"`) : say("your best post", "votre meilleure publication")),
    // "3 posts" / "3 publications"; French counts 0 and 1 as one.
    count: (k: number, one: L, many: L) => `${n.full(k)} ${plural(lang, k, one, many)}`,
    clock: (hour: number, minute = 0) => clockIn(hour, minute, lang),
    // A weekday inside a sentence: "Monday" / "lundi".
    day: (w: number) => (fr ? weekdayName(w, lang).toLowerCase() : weekdayName(w, lang)),
  };
}

const POST = l("post", "publication");
const POSTS = l("posts", "publications");

export function advise(input: AdviceInput, lang: Lang = "en"): { tips: Tip[]; plan: Plan } {
  const w = wordsFor(lang);
  const { say, fr, compact, full, pct, times, many, one, quote, count } = w;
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
    const name = w.page(a.kind);
    const mine = input.posts.filter((p) => p.account_id === a.id);
    if (!mine.length) continue;
    const now = within(mine, last28);
    const before = within(mine, prev28);
    const p90 = within(mine, last90);
    const views = total(index, [a.id], "views", end, 28);
    const fell = views.change !== null && views.change < -0.1 ? -views.change : null;

    // ---- rhythm
    if (!now.length && before.length) {
      add({
        id: `quiet:${a.id}`,
        group: "fix",
        page: a.kind,
        weight: 95,
        title: say(`Nothing went out on ${name} in 4 weeks`, `Rien publié sur ${name} depuis 4 semaines`),
        proof: say(`You posted ${count(before.length, l("time", "fois"), l("times", "fois"))} in the 4 weeks before.${fell !== null ? ` Views fell ${pct(fell)} since.` : ""}`, `Vous aviez publié ${count(before.length, l("time", "fois"), l("times", "fois"))} dans les 4 semaines d'avant.${fell !== null ? ` Les vues ont baissé de ${pct(fell)} depuis.` : ""}`),
        action: say("Get one post out this week, then follow the plan.", "Publiez une fois cette semaine, puis suivez le plan."),
      });
    } else if (before.length >= 4 && now.length <= before.length * 0.6) {
      const aim = Math.max(3, Math.round(before.length / 4));
      add({
        id: `less:${a.id}`,
        group: "fix",
        page: a.kind,
        weight: 80,
        title: say(`You're posting less on ${name}`, `Vous publiez moins sur ${name}`),
        proof: say(`${count(now.length, POST, POSTS)} in the last 4 weeks, ${before.length} in the 4 before.${fell !== null ? ` Views fell ${pct(fell)}.` : ""}`, `${count(now.length, POST, POSTS)} ces 4 dernières semaines, ${before.length} dans les 4 d'avant.${fell !== null ? ` Les vues ont baissé de ${pct(fell)}.` : ""}`),
        action: say(`Come back to ${aim} posts a week: the plan gives the days and times.`, `Revenez à ${aim} publications par semaine : le plan donne les jours et les heures.`),
      });
    } else if (before.length >= 2 && now.length >= before.length * 1.4 && views.change !== null && views.change > 0.1) {
      add({
        id: `more:${a.id}`,
        group: "keep",
        page: a.kind,
        weight: 42,
        title: say(`Posting more on ${name} is paying off`, `Publier plus sur ${name} porte ses fruits`),
        proof: say(`${now.length} posts in the last 4 weeks against ${before.length} before, and views are up ${pct(views.change)}.`, `${now.length} publications ces 4 dernières semaines contre ${before.length} avant, et les vues ont augmenté de ${pct(views.change)}.`),
        action: say("Hold this rhythm for the next 4 weeks.", "Gardez ce rythme les 4 prochaines semaines."),
      });
    }
    // Do the busy weeks bring more? The page's own views, week by week, over 12 weeks.
    const weeks = perWeek(mine, end, 12).map((wk) => ({ ...wk, views: sumOf(series(index, [a.id], "views", daysEnding(wk.to, 7))) }));
    const typical = Math.max(2, Math.ceil(median(weeks.map((wk) => wk.count))));
    const busy = weeks.filter((wk) => wk.count >= typical + 1);
    const calm = weeks.filter((wk) => wk.count < typical + 1 && wk.views > 0);
    if (busy.length >= 3 && calm.length >= 3) {
      const ratio = median(busy.map((wk) => wk.views)) / Math.max(1, median(calm.map((wk) => wk.views)));
      if (ratio >= 1.3)
        add({
          id: `weeks:${a.id}`,
          group: "try",
          page: a.kind,
          weight: 62,
          title: say(`Weeks with ${typical + 1} posts or more bring ${times(ratio)} the views`, `Les semaines à ${typical + 1} publications ou plus font ${times(ratio)} plus de vues`),
          proof: say(`Over the last 12 weeks on ${name}: ${busy.length} such weeks against ${calm.length} quieter ones.`, `Sur ${name}, ces 12 dernières semaines : ${busy.length} semaines comme ça contre ${calm.length} plus calmes.`),
          action: say(`Plan ${typical + 1} posts every week rather than a lot one week and none the next.`, `Prévoyez ${typical + 1} publications chaque semaine plutôt que beaucoup une semaine et aucune la suivante.`),
        });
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
          title: say(`${POST_KIND[best.kind].many.en} bring ${times(ratio)} the views of ${many(weak.kind)}`, `Les ${many(best.kind)} font ${times(ratio)} plus de vues que les ${many(weak.kind)}`),
          proof: say(`On ${name}, a typical ${one(best.kind)} gets ${compact(best.views)} views and a typical ${one(weak.kind)} ${compact(weak.views)} (last 90 days, ${best.count} and ${weak.count} posts).`, `Sur ${name}, les ${many(best.kind)} font en général ${compact(best.views)} vues et les ${many(weak.kind)} ${compact(weak.views)} (90 derniers jours, ${best.count} et ${weak.count} publications).`),
          action:
            part < 0.5
              ? say(`Only ${best.count} of your last ${p90.length} posts were ${many(best.kind)}. Make them at least half.`, `Seulement ${best.count} de vos ${p90.length} dernières publications étaient des ${many(best.kind)}. Faites-en au moins la moitié.`)
              : say(`Keep ${many(best.kind)} as your main format.`, `Gardez les ${many(best.kind)} comme format principal.`),
        });
      }
      const saved = [...f].sort((x, y) => y.saves - x.saves)[0];
      if (saved.kind !== best.kind && saved.saves >= 3 && saved.saves >= 1.5 * Math.max(1, best.saves)) {
        const more = times(saved.saves / Math.max(1, best.saves));
        add({
          id: `saves:${a.id}`,
          group: "try",
          page: a.kind,
          weight: 48,
          title: say(`${POST_KIND[saved.kind].many.en} get saved ${more} more than ${many(best.kind)}`, `On enregistre ${more} plus vos ${many(saved.kind)} que vos ${many(best.kind)}`),
          proof: say(`${Math.round(saved.saves)} saves per ${one(saved.kind)} on average, ${Math.round(best.saves)} per ${one(best.kind)}.`, `En moyenne ${Math.round(saved.saves)} enregistrements par ${one(saved.kind)}, ${Math.round(best.saves)} par ${one(best.kind)}.`),
          action: say(`Use ${many(saved.kind)} to teach: steps, a checklist, a before and after. People save what they want to come back to.`, `Servez-vous des ${many(saved.kind)} pour enseigner : des étapes, une liste, un avant-après. On enregistre ce qu'on veut revoir.`),
        });
      }
    }

    // ---- timing
    if (p90.length >= 8) {
      const t = timing(p90);
      timingBy.set(a.id, t);
      const days = t.weekdays.map((s, wd) => ({ ...s, wd })).filter((s) => s.count >= 2).sort((x, y) => y.lift - x.lift);
      if (days.length >= 3 && days[0].lift >= 1.25) {
        const day = w.day(days[0].wd);
        add({
          id: `day:${a.id}`,
          group: "try",
          page: a.kind,
          weight: 60,
          title: say(`${day} is your best day on ${name}`, `Le ${day} est votre meilleur jour sur ${name}`),
          proof: say(`Posts on ${day}s get ${times(days[0].lift)} your usual views (${days[0].count} posts in 90 days).`, `Vos publications du ${day} font ${times(days[0].lift)} vos vues habituelles (${days[0].count} publications en 90 jours).`),
          action: say(`Put your strongest post of the week on ${day}.`, `Gardez votre publication la plus forte de la semaine pour le ${day}.`),
        });
      }
      const parts = t.dayparts.filter((s) => s.count >= 3).sort((x, y) => y.lift - x.lift);
      const used = [...t.dayparts].sort((x, y) => y.count - x.count)[0];
      let timed = false;
      if (parts.length >= 2 && parts[0].lift >= 1.25) {
        timed = true;
        const range = say(parts[0].part.range);
        if (parts[0].part.key !== used.part.key) {
          // The hour inside that part of the day when the most followers are online, if known.
          const all = online(a);
          const inside = all.length === 7 ? Array.from({ length: 24 }, (_, h) => ({ h, v: all.reduce((sum, r) => sum + (r.hours[h] ?? 0), 0) })).filter(({ h }) => daypartOf(h).key === parts[0].part.key).sort((x, y) => y.v - x.v)[0] : undefined;
          const at = w.clock(inside?.h ?? parts[0].part.at);
          add({
            id: `hour:${a.id}`,
            group: "fix",
            page: a.kind,
            weight: 78,
            title: say(`Your ${name} posts do better ${parts[0].part.when.en}`, `Vos publications ${name} marchent mieux ${parts[0].part.when.fr}`),
            proof: say(`Posts published ${range} get ${times(parts[0].lift)} your usual views, but ${pct(used.count / p90.length, 0)} of yours go out ${used.part.range.en}.`, `Les publications ${range} font ${times(parts[0].lift)} vos vues habituelles, mais ${pct(used.count / p90.length, 0)} des vôtres sortent ${used.part.range.fr}.`),
            action: say(`Move your posting time to around ${at}.`, `Publiez plutôt vers ${at}.`),
          });
        } else {
          add({
            id: `hour:${a.id}`,
            group: "keep",
            page: a.kind,
            weight: 36,
            title: say(`Your posting time on ${name} works`, `Votre heure de publication sur ${name} fonctionne`),
            proof: say(`Posts published ${range} get ${times(parts[0].lift)} your usual views, and that's when most of yours go out.`, `Les publications ${range} font ${times(parts[0].lift)} vos vues habituelles, et c'est là que sortent la plupart des vôtres.`),
            action: say("Keep it.", "Gardez-la."),
          });
        }
      }
      const grid = online(a);
      if (!timed && grid.length === 7) {
        const byHour = Array.from({ length: 24 }, (_, h) => grid.reduce((s, r) => s + (r.hours[h] ?? 0), 0));
        const peak = byHour.indexOf(Math.max(...byHour));
        const near = p90.filter((p) => Math.min(Math.abs(p.hour - peak), 24 - Math.abs(p.hour - peak)) <= 2).length;
        const usualHour = Math.round(median(p90.map((p) => p.hour)));
        if (byHour[peak] > 0 && near / p90.length < 0.34) {
          add({
            id: `online:${a.id}`,
            group: "fix",
            page: a.kind,
            weight: 66,
            title: say(`Your followers are online around ${w.clock(peak)}, you post around ${w.clock(usualHour)}`, `Vos abonnés sont en ligne vers ${w.clock(peak)}, vous publiez vers ${w.clock(usualHour)}`),
            proof: say(`Only ${near} of your last ${p90.length} posts went out within two hours of that peak.`, `Seulement ${near} de vos ${p90.length} dernières publications sont sorties à moins de deux heures de ce pic.`),
            action: say(`Try posting at ${w.clock(Math.max(0, peak - 1))} for the next two weeks and compare.`, `Essayez de publier à ${w.clock(Math.max(0, peak - 1))} pendant deux semaines, puis comparez.`),
          });
        }
      }
    }

    // ---- how long people watch
    const short = p90.filter((p) => (p.kind === "reel" || p.kind === "short") && typeof p.metrics.avg_watch_seconds === "number");
    if (short.length >= 4) {
      const typicalWatch = median(short.map((p) => p.metrics.avg_watch_seconds!));
      const held = [...short].sort((x, y) => y.metrics.avg_watch_seconds! - x.metrics.avg_watch_seconds!)[0];
      if (typicalWatch < 5) {
        // Reels and Shorts are both masculine in French: "vos derniers reels", "celui".
        const kind = many(short[0].kind);
        add({
          id: `hook:${a.id}`,
          group: "fix",
          page: a.kind,
          weight: 70,
          title: say(`People leave your ${kind} after ${w.decimal(typicalWatch)} seconds`, `On quitte vos ${kind} après ${w.decimal(typicalWatch)} secondes`),
          proof: say(`That's the typical watch time over your last ${short.length} ${kind}. The one that held attention longest (${w.decimal(held.metrics.avg_watch_seconds!)} s): ${quote(held.caption)}.`, `C'est le temps de visionnage habituel sur vos ${short.length} derniers ${kind}. Celui qui a retenu l'attention le plus longtemps (${w.decimal(held.metrics.avg_watch_seconds!)} s) : ${quote(held.caption)}.`),
          action: say("Open on the result or the question, never on a greeting, and put the first words on screen.", "Ouvrez sur le résultat ou la question, jamais sur une salutation, et affichez les premiers mots à l'écran."),
        });
      }
    }
    const long = p90.filter((p) => p.kind === "video" && typeof p.metrics.retention === "number");
    if (a.kind === "youtube" && long.length >= 3) {
      const kept = median(long.map((p) => p.metrics.retention!));
      if (kept < 0.35)
        add({
          id: `retention:${a.id}`,
          group: "fix",
          page: a.kind,
          weight: 58,
          title: say(`Viewers watch ${pct(kept, 0)} of your videos`, `Les gens regardent ${pct(kept, 0)} de vos vidéos`),
          proof: say(`Typical over your last ${long.length} long videos on YouTube.`, `En général, sur vos ${long.length} dernières vidéos longues sur YouTube.`),
          action: say("Cut the intro: say what they'll get in the first 15 seconds, then deliver it in order.", "Coupez l'intro : dites ce qu'on va obtenir dans les 15 premières secondes, puis livrez-le dans l'ordre."),
        });
    }

    // ---- the post to repeat
    const usual = median(p90.map(score));
    const top = [...(now.length ? now : p90)].sort((x, y) => score(y) - score(x))[0];
    if (top && usual > 0 && p90.length >= 5 && score(top) >= 2 * usual) {
      const when = shortDay(top.day, lang);
      add({
        id: `top:${a.id}`,
        group: "try",
        page: a.kind,
        weight: 70 + Math.min(8, score(top) / usual),
        title: say(`One ${name} post did ${times(score(top) / usual)} your usual`, `Une publication ${name} a fait ${times(score(top) / usual)} vos vues habituelles`),
        proof: say(`${quote(top.caption)} (${one(top.kind)}, ${when}) got ${compact(score(top))} views; a typical post gets ${compact(usual)}.`, `${quote(top.caption)} (${one(top.kind)}, ${when}) a obtenu ${compact(score(top))} vues ; une publication habituelle en obtient ${compact(usual)}.`),
        action: say("Make a second one on the same subject: a new angle, the same kind of opening.", "Faites-en une deuxième sur le même sujet : un nouvel angle, le même genre d'ouverture."),
      });
      if (top.caption) remakes.push(say(`A second take on ${quote(top.caption)}`, `Une deuxième version de ${quote(top.caption)}`));
    }

    // ---- reactions
    const inter = total(index, [a.id], "interactions", end, 28);
    if (views.now >= 500 && views.before !== null && views.before >= 500 && inter.before !== null) {
      const rate = inter.now / views.now;
      const earlier = inter.before / views.before;
      const moved = earlier > 0 ? (rate - earlier) / earlier : 0;
      if (moved <= -0.2)
        add({
          id: `react:${a.id}`,
          group: "fix",
          page: a.kind,
          weight: 54,
          title: say(`Fewer people react to your ${name} posts`, `Moins de gens réagissent à vos publications ${name}`),
          proof: say(`${pct(rate, 1)} of views led to a like, a comment, a share or a save, down from ${pct(earlier, 1)} in the 4 weeks before.`, `${pct(rate, 1)} des vues ont mené à un j'aime, un commentaire, un partage ou un enregistrement, contre ${pct(earlier, 1)} les 4 semaines d'avant.`),
          action: say("End each post with one clear ask: a question to answer, or a reason to save it.", "Terminez chaque publication par une demande claire : une question à laquelle répondre, ou une raison de l'enregistrer."),
        });
      else if (moved >= 0.2)
        add({
          id: `react:${a.id}`,
          group: "keep",
          page: a.kind,
          weight: 30,
          title: say(`More people react to your ${name} posts`, `Plus de gens réagissent à vos publications ${name}`),
          proof: say(`${pct(rate, 1)} of views led to a like, a comment, a share or a save, up from ${pct(earlier, 1)}.`, `${pct(rate, 1)} des vues ont mené à un j'aime, un commentaire, un partage ou un enregistrement, contre ${pct(earlier, 1)} avant.`),
          action: say("Look at the last 4 weeks' posts in the table: that's the tone to keep.", "Regardez les publications des 4 dernières semaines dans le tableau : c'est le ton à garder."),
        });
    }

    // ---- the link
    const taps = total(index, [a.id], "link_clicks", end, 28);
    if (a.kind === "instagram" && views.now >= 2000 && sumOf(taps.series.map((v) => (v === null ? null : 1))) >= 14 && taps.now / views.now < 0.002) {
      add({
        id: `link:${a.id}`,
        group: "try",
        page: a.kind,
        weight: 44,
        title: say("Almost nobody taps your link", "Presque personne ne clique sur votre lien"),
        proof: say(`${count(taps.now, l("link tap", "clic"), l("link taps", "clics"))} for ${compact(views.now)} views in 4 weeks.`, `${count(taps.now, l("link tap", "clic"), l("link taps", "clics"))} sur le lien pour ${compact(views.now)} vues en 4 semaines.`),
        action: say("Say where the link is at the end of your videos, and keep one link in your bio that leads to one page.", "Dites où est le lien à la fin de vos vidéos, et gardez un seul lien dans votre bio, vers une seule page."),
      });
    }
  }

  // ---- followers, all social pages together
  if (social.length) {
    const followers = followersTotal(index, social, end, 28);
    const news = total(index, social.map((a) => a.id), "follows", end, 28);
    const where = social.length === 1 ? w.page(social[0].kind) : say(`your ${social.length} pages`, `vos ${social.length} pages`);
    const FOLLOWER = l("follower", "abonné");
    const FOLLOWERS = l("followers", "abonnés");
    if (followers.gained !== null && followers.gained < 0) {
      add({
        id: "followers",
        group: "fix",
        page: null,
        weight: 72,
        title: say(`You lost ${count(-followers.gained, FOLLOWER, FOLLOWERS)} in 4 weeks`, `Vous avez perdu ${count(-followers.gained, FOLLOWER, FOLLOWERS)} en 4 semaines`),
        proof: say(`${compact(followers.now)} in total across ${where}.`, `${compact(followers.now)} au total sur ${where}.`),
        action: say("Look at what went out just before the drop in the Content tab, and go back to the format that works.", "Dans l'onglet Contenu, regardez ce qui est sorti juste avant la baisse, et revenez au format qui marche."),
      });
    } else if (followers.gained !== null && followers.gained > 0) {
      const up = followers.change !== null ? followers.change : null;
      const newsMoved = news.change !== null && Math.abs(news.change) >= 0.15 ? news.change : null;
      add({
        id: "followers",
        group: "keep",
        page: null,
        weight: 34,
        title: say(`${full(followers.gained)} more followers in 4 weeks`, `${count(followers.gained, FOLLOWER, FOLLOWERS)} de plus en 4 semaines`),
        proof: say(
          `${compact(followers.now)} in total across ${where}${up !== null ? `, up ${pct(up)}` : ""}.${newsMoved !== null ? ` New followers are ${newsMoved > 0 ? "up" : "down"} ${pct(Math.abs(newsMoved))} on the 4 weeks before.` : ""}`,
          `${compact(followers.now)} au total sur ${where}${up !== null ? `, en hausse de ${pct(up)}` : ""}.${newsMoved !== null ? ` Les nouveaux abonnés sont en ${newsMoved > 0 ? "hausse" : "baisse"} de ${pct(Math.abs(newsMoved))} par rapport aux 4 semaines d'avant.` : ""}`,
        ),
        action: say("Stay on the plan: it keeps what brought them.", "Restez sur le plan : il garde ce qui les a amenés."),
      });
    }
  }

  // ---- cross-posting
  const primary = social.find((a) => a.kind === "instagram") ?? social.find((a) => a.kind === "facebook") ?? social[0];
  const countOf = (a: AccountRow | undefined, kinds: PostKind[]) => (a ? within(input.posts.filter((p) => p.account_id === a.id), last28).filter((p) => kinds.includes(p.kind)).length : 0);
  const ig = social.find((a) => a.kind === "instagram");
  const reels = countOf(ig, ["reel"]);
  if (ig && reels >= 4) {
    const yt = social.find((a) => a.kind === "youtube");
    const fb = social.find((a) => a.kind === "facebook");
    if (yt && countOf(yt, ["short"]) < reels / 2)
      add({
        id: "cross:youtube",
        group: "try",
        page: "youtube",
        weight: 57,
        title: say("Your reels aren't on YouTube Shorts", "Vos reels ne sont pas sur YouTube Shorts"),
        proof: say(`${reels} reels on Instagram in 4 weeks, ${countOf(yt, ["short"])} Shorts on YouTube.`, `${reels} reels sur Instagram en 4 semaines, ${countOf(yt, ["short"])} Shorts sur YouTube.`),
        action: say("Post each reel as a Short the same day: the same video, no extra work.", "Publiez chaque reel en Short le même jour : la même vidéo, sans travail de plus."),
      });
    if (fb && countOf(fb, ["video", "reel"]) < reels / 2)
      add({
        id: "cross:facebook",
        group: "try",
        page: "facebook",
        weight: 46,
        title: say("Your reels aren't on Facebook", "Vos reels ne sont pas sur Facebook"),
        proof: say(`${reels} reels on Instagram in 4 weeks, ${countOf(fb, ["video", "reel"])} videos on your Facebook Page.`, `${reels} reels sur Instagram en 4 semaines, ${count(countOf(fb, ["video", "reel"]), l("video", "vidéo"), l("videos", "vidéos"))} sur votre Page Facebook.`),
        action: say("Share each reel to your Page when you post it.", "Partagez chaque reel sur votre Page en le publiant."),
      });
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
    const visitsLine = say(`${full(sessions.now)} visits in 4 weeks, ${full(sessions.before ?? 0)} in the 4 before.`, `${full(sessions.now)} visites en 4 semaines, ${full(sessions.before ?? 0)} dans les 4 d'avant.`);
    if (sessions.change !== null && sessions.change <= -0.15) {
      const worst = moves.sort((x, y) => x.diff - y.diff)[0];
      add({
        id: `visits:${a.id}`,
        group: "fix",
        page: "website",
        weight: 60,
        title: say(`Website visits are down ${pct(-sessions.change)}`, `Les visites du site sont en baisse de ${pct(-sessions.change)}`),
        proof: `${visitsLine}${worst && worst.diff < 0 ? say(` The biggest drop comes from ${worst.name} (${full(-worst.diff)} fewer).`, ` La plus forte baisse : ${worst.name} (${full(-worst.diff)} de moins).`) : ""}`,
        action: say("Open the Website tab to see which pages lost visits, and bring that source back first.", "Ouvrez l'onglet Site web pour voir quelles pages ont perdu des visites, et relancez d'abord cette source."),
      });
    } else if (sessions.change !== null && sessions.change >= 0.15) {
      const best = moves.sort((x, y) => y.diff - x.diff)[0];
      add({
        id: `visits:${a.id}`,
        group: "keep",
        page: "website",
        weight: 33,
        title: say(`Website visits are up ${pct(sessions.change)}`, `Les visites du site sont en hausse de ${pct(sessions.change)}`),
        proof: `${visitsLine}${best && best.diff > 0 ? say(` Most of the gain comes from ${best.name} (${full(best.diff)} more).`, ` Le plus gros gain : ${best.name} (${full(best.diff)} de plus).`) : ""}`,
        action: say("Keep feeding that source.", "Continuez de nourrir cette source."),
      });
    }
    const socialViews = sumOf(social.flatMap((s) => series(index, [s.id], "views", last28)));
    const fromSocial = (cNow["Organic Social"] ?? 0) + (cNow["Organic Video"] ?? 0);
    if (social.length && socialViews >= 5000 && sessions.now >= 100 && fromSocial / sessions.now < 0.1) {
      add({
        id: `social-site:${a.id}`,
        group: "try",
        page: "website",
        weight: 52,
        title: say("Your videos don't send people to your site yet", "Vos vidéos n'amènent pas encore de monde sur votre site"),
        proof: say(`${compact(socialViews)} views on social media in 4 weeks, ${count(fromSocial, l("visit", "visite"), l("visits", "visites"))} to your site from it.`, `${compact(socialViews)} vues sur les réseaux sociaux en 4 semaines, pour ${count(fromSocial, l("visit", "visite"), l("visits", "visites"))} sur votre site.`),
        action: say("Give one reason to click in each video (a guide, a price, a booking), and put that page in your bio.", "Donnez une raison de cliquer dans chaque vidéo (un guide, un prix, une réservation), et mettez cette page dans votre bio."),
      });
    }
    const sources = ((lists[a.id]?.["sources:28"] ?? []) as SourceRow[]).filter((s) => s.sessions >= 30);
    const allSessions = sources.reduce((t, s) => t + s.sessions, 0);
    const allResults = sources.reduce((t, s) => t + s.conversions, 0);
    if (allSessions >= 200 && allResults === 0) {
      add({
        id: `results:${a.id}`,
        group: "try",
        page: "website",
        weight: 40,
        title: say("Your website doesn't count any result yet", "Votre site ne compte encore aucun résultat"),
        proof: say("No key event is set in Google Analytics, so a booking or a form sent isn't counted.", "Aucun événement clé n'est défini dans Google Analytics : une réservation ou un formulaire envoyé n'est pas compté."),
        action: say("Mark your contact form or your booking as a key event in Google Analytics: this app then shows which sources bring clients.", "Marquez votre formulaire de contact ou votre réservation comme événement clé dans Google Analytics : vous verrez ici quelles sources amènent des clients."),
      });
    } else if (allResults >= 5) {
      const overall = allResults / allSessions;
      const best = [...sources].filter((s) => s.conversions >= 3).sort((x, y) => y.conversions / y.sessions - x.conversions / x.sessions)[0];
      if (best && best.conversions / best.sessions >= 1.8 * overall) {
        add({
          id: `source:${a.id}`,
          group: "try",
          page: "website",
          weight: 53,
          title: say(`Visitors from ${best.label} act ${times(best.conversions / best.sessions / overall)} more often`, `Les visiteurs venus de ${best.label} passent ${times(best.conversions / best.sessions / overall)} plus souvent à l'action`),
          proof: say(`${pct(best.conversions / best.sessions, 1)} of them complete a key action, against ${pct(overall, 1)} on average (${full(best.sessions)} visits in 4 weeks).`, `${pct(best.conversions / best.sessions, 1)} d'entre eux font une action clé, contre ${pct(overall, 1)} en moyenne (${full(best.sessions)} visites en 4 semaines).`),
          action: say("Send more people that way: it's your best source of results, not just of visits.", "Envoyez plus de monde par là : c'est votre meilleure source de résultats, pas seulement de visites."),
        });
      }
    }
  }

  // ---- Google Search
  for (const a of accounts.filter((x) => x.kind === "search")) {
    const queries = (lists[a.id]?.["queries:28"] ?? []) as QueryRow[];
    const shown = queries.reduce((t, q) => t + q.impressions, 0);
    const open = queries.filter((q) => q.impressions >= Math.max(40, shown * 0.02) && q.position >= 4.5 && q.position <= 20 && q.clicks / Math.max(1, q.impressions) < 0.03).sort((x, y) => y.impressions - x.impressions);
    const said = (text: string, max: number) => (fr ? `« ${excerpt(text, max)} »` : `"${excerpt(text, max)}"`);
    if (open[0]) {
      add({
        id: `search:${a.id}`,
        group: "try",
        page: "search",
        weight: 68,
        title: say(`People search ${said(open[0].label, 40)} and find you too low`, `On cherche ${said(open[0].label, 40)} et on vous trouve trop bas`),
        proof: say(`Google showed your site ${full(open[0].impressions)} times for it in 4 weeks, around position ${Math.round(open[0].position)}, for ${count(open[0].clicks, l("click", "clic"), l("clicks", "clics"))}.`, `Google a montré votre site ${full(open[0].impressions)} fois pour cette recherche en 4 semaines, vers la position ${Math.round(open[0].position)}, pour ${count(open[0].clicks, l("click", "clic"), l("clicks", "clics"))}.`),
        action: say("Make a video and a page that answer exactly that, with the same words in the title.", "Faites une vidéo et une page qui y répondent exactement, avec les mêmes mots dans le titre."),
      });
    }
    for (const q of open.slice(0, 3)) searchIdeas.push(say(`Answer what people search: ${said(q.label, 44)}`, `Répondez à ce que les gens cherchent : ${said(q.label, 44)}`));
    const clicks = total(index, [a.id], "clicks", end, 28);
    const clicksLine = say(`${full(clicks.now)} clicks in 4 weeks, ${full(clicks.before ?? 0)} in the 4 before.`, `${full(clicks.now)} clics en 4 semaines, ${full(clicks.before ?? 0)} dans les 4 d'avant.`);
    if (clicks.change !== null && clicks.change <= -0.2)
      add({
        id: `clicks:${a.id}`,
        group: "fix",
        page: "search",
        weight: 45,
        title: say(`Clicks from Google are down ${pct(-clicks.change)}`, `Les clics depuis Google sont en baisse de ${pct(-clicks.change)}`),
        proof: clicksLine,
        action: say("Check in the Website tab which searches dropped, and refresh the pages they lead to.", "Voyez dans l'onglet Site web quelles recherches ont baissé, et mettez à jour les pages où elles mènent."),
      });
    else if (clicks.change !== null && clicks.change >= 0.2)
      add({
        id: `clicks:${a.id}`,
        group: "keep",
        page: "search",
        weight: 30,
        title: say(`Clicks from Google are up ${pct(clicks.change)}`, `Les clics depuis Google sont en hausse de ${pct(clicks.change)}`),
        proof: clicksLine,
        action: say("Keep publishing on the subjects that bring them (the Website tab lists them).", "Continuez de publier sur les sujets qui les amènent (l'onglet Site web les liste)."),
      });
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

  return { tips: kept.sort((x, y) => y.weight - x.weight), plan: buildPlan(input, social, primary, timingBy, online, { searchIdeas, remakes }, w) };
}

// ---------------------------------------------------------------- the week of posts

const DEFAULT_DAYS = [2, 4, 6, 1, 3, 5, 0];
const FALLBACK_FORMATS: Record<string, PostKind[]> = { instagram: ["reel", "carousel"], facebook: ["video", "image"], youtube: ["short", "video"] };
const SHORT_IDEAS = [
  l("One mistake your clients make, and how to avoid it", "Une erreur que font vos clients, et comment l'éviter"),
  l("A question you get every week, answered in 30 seconds", "Une question qu'on vous pose chaque semaine, la réponse en 30 secondes"),
  l("Show the result first, then how you got there", "Montrez d'abord le résultat, puis le chemin pour y arriver"),
];
const GENERIC: Record<PostKind, L[]> = {
  reel: SHORT_IDEAS,
  short: SHORT_IDEAS,
  video: [l("The full answer to the question you're asked most", "La réponse complète à la question qu'on vous pose le plus"), l("A client's story, from the problem to the result", "L'histoire d'un client, du problème au résultat")],
  carousel: [l("Three steps to one result, one step per slide", "Trois étapes vers un résultat, une étape par diapo"), l("A checklist people will want to save", "Une liste que les gens voudront enregistrer")],
  image: [l("A client result, with one sentence on how", "Le résultat d'un client, avec une phrase sur le comment"), l("The team at work, with what you're preparing", "L'équipe au travail, avec ce que vous préparez")],
  text: [l("A short opinion on something your clients get wrong", "Un avis court sur une erreur fréquente de vos clients")],
  link: [l("Your best page, with one reason to read it", "Votre meilleure page, avec une raison de la lire")],
  live: [l("A live question and answer", "Une séance de questions en direct")],
};

function buildPlan(
  input: AdviceInput,
  social: AccountRow[],
  primary: AccountRow | undefined,
  timingBy: Map<string, ReturnType<typeof timing>>,
  online: (a: AccountRow) => OnlineRow[],
  ideas: { searchIdeas: string[]; remakes: string[] },
  w: ReturnType<typeof wordsFor>,
): Plan {
  if (!primary) return { slots: [], perWeek: [], basis: "" };
  const { say, fr, times } = w;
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
  const dayScore = Array.from({ length: 7 }, (_, wd) => {
    const lift = t && t.weekdays[wd].count >= 2 ? t.weekdays[wd].lift : known ? 0.9 : 1;
    return lift * (onlineDay ? 0.7 + 0.3 * (onlineDay[wd] / onlineMean) : 1) + (known || onlineDay ? 0 : (7 - DEFAULT_DAYS.indexOf(wd)) * 0.001);
  });
  const picked: number[] = [];
  const left = dayScore.map((s, wd) => ({ s, wd }));
  while (picked.length < n && left.length) {
    left.sort((x, y) => y.s - x.s);
    const best = left.shift()!;
    picked.push(best.wd);
    // Spread the week: the day before and the day after count a little less.
    for (const other of left) if (Math.abs(other.wd - best.wd) === 1 || Math.abs(other.wd - best.wd) === 6) other.s *= 0.88;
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
  const hourFor = (wd: number) => {
    const hours = grid.length === 7 ? grid.find((r) => r.weekday === wd)?.hours : undefined;
    if (part) {
      const inside = hours?.map((v, h) => ({ v, h })).filter(({ h }) => daypartOf(h).key === part.part.key).sort((x, y) => y.v - x.v)[0];
      const when = part.part.when.fr;
      return { hour: inside?.h ?? part.part.at, why: say(`${part.part.label.en} posts: ${times(part.lift)} the views`, `${when.charAt(0).toUpperCase()}${when.slice(1)} : ${times(part.lift)} plus de vues`) };
    }
    if (hours && Math.max(...hours) > 0) {
      const peak = hours.indexOf(Math.max(...hours));
      return { hour: Math.max(6, peak - 1), why: say(`Followers online at ${w.clock(peak)}`, `Abonnés en ligne à ${w.clock(peak)}`) };
    }
    return { hour: DAYPARTS[3].at, why: say("A good time to start with", "Une bonne heure pour commencer") };
  };

  // Which formats: the best one for most of the week, the second for the rest.
  const ranked = formats(of(primary, last90)).filter((f) => f.count >= 2).map((f) => f.kind);
  const usable = ranked.length ? ranked : FALLBACK_FORMATS[primary.kind] ?? ["video"];
  const main = Math.max(1, Math.ceil(n * 0.6));
  const formatAt = (i: number): PostKind => (i < main || usable.length < 2 ? usable[0] : usable[1]);

  // What about: the searches the site is found too low on, the post worth doing again, the
  // strategy's own ideas, then a few that always work.
  const fromStrategy = input.pillars.flatMap((p) => (p.ideas ?? []).slice(0, 2).map((idea) => `${p.name}${fr ? " : " : ": "}${idea}`));
  const queue = [...ideas.remakes.slice(0, 1), ...ideas.searchIdeas.slice(0, 2)];
  // Strategy ideas and search ideas take turns after the first ones.
  const rest = fromStrategy.slice();
  const used = new Map<PostKind, number>();
  const ideaFor = (format: PostKind) => {
    const next = queue.shift() ?? rest.shift();
    if (next) return next;
    const k = used.get(format) ?? 0;
    used.set(format, k + 1);
    return say(GENERIC[format][k % GENERIC[format].length]);
  };

  const slots: Slot[] = [];
  // The best day takes the best format first.
  const byStrength = [...picked].sort((a, b) => dayScore[b] - dayScore[a]);
  const formatOf = new Map(byStrength.map((wd, i) => [wd, formatAt(i)]));
  for (const wd of picked) {
    const { hour, why } = hourFor(wd);
    const format = formatOf.get(wd)!;
    const strong = t && t.weekdays[wd].count >= 2 && t.weekdays[wd].lift >= 1.15 ? t.weekdays[wd].lift : null;
    const dayWhy = strong !== null ? say(`${w.day(wd)}s: ${times(strong)} the views · `, `Le ${w.day(wd)} : ${times(strong)} plus de vues · `) : "";
    slots.push({ weekday: wd, hour, minute: 0, accountId: primary.id, page: primary.kind, format, idea: ideaFor(format), why: `${dayWhy}${why}`, also: [] });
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
      const free = [6, 0, 3].find((wd) => !videoSlots.some((s) => s.weekday === wd)) ?? 6;
      slots.push({ weekday: free, hour: 10, minute: 0, accountId: other.id, page: "youtube", format: "video", idea: rest.shift() ?? say(GENERIC.video[0]), why: say("Long videos keep bringing views", "Les vidéos longues continuent d'amener des vues"), also: [] });
      total++;
    }
    if (total) perWeekCount.push({ page: other.kind, count: total });
  }

  slots.sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7) || a.hour - b.hour || (a.accountId === primary.id ? -1 : 1));
  // Said before the time zone, only when the plan is a first guess.
  const basis = known || part || onlineDay ? "" : say("A starting plan: it sharpens as you post. ", "Un plan de départ : il s'affine à mesure que vous publiez. ");
  return { slots, perWeek: perWeekCount, basis };
}
