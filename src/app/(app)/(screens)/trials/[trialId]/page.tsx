import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Check, Trophy } from "lucide-react";
import { removeTrial, shareTrial } from "@/app/actions/trials";
import { LineChart } from "@/components/analytics/charts";
import { AutoRefresh } from "@/components/auto-refresh";
import { DeleteButton } from "@/components/delete-button";
import { WindowPage } from "@/components/desktop/window-page";
import { ChangeForm, RetryButton } from "@/components/trials/forms";
import { Letter, PhoneVideo, StageBadge, TrialPulse, TrialRing } from "@/components/trials/kit";
import { buttonClass, cx } from "@/components/ui";
import { duration, full, numbers } from "@/lib/analytics/format";
import { partsIn } from "@/lib/analytics/time";
import { l, type L, type Lang, type T } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { loadGroup, trialAccounts, trialsViewer, type Trial, type TrialGroup } from "@/lib/trials/data";
import type { TrialNumbers } from "@/lib/trials/instagram";
import { problemWords } from "@/lib/trials/problems";
import { TELLS_AFTER, TRIAL_HOURS, viewsAt } from "@/lib/trials/rules";
import { colorOf, sayWhen, startName } from "@/lib/trials/words";
import { FranchiseShell as BigShell } from "../../franchises/shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Trial reel", "Reel d'essai") };
}

const METRICS: { key: keyof TrialNumbers; label: L; say: (v: number, lang: Lang) => string }[] = [
  { key: "views", label: l("Views", "Vues"), say: full },
  { key: "reach", label: l("People reached", "Personnes touchées"), say: full },
  { key: "watch", label: l("Average watch", "Écoute moyenne"), say: duration },
  { key: "skipped", label: l("Left in the first 3 s", "Partis avant 3 s"), say: (v, lang) => numbers(lang).pct(v, 0) },
  { key: "likes", label: l("Likes", "J'aime"), say: full },
  { key: "comments", label: l("Comments", "Commentaires"), say: full },
  { key: "shares", label: l("Shares", "Partages"), say: full },
  { key: "saves", label: l("Saves", "Enregistrements"), say: full },
];

// One video on trial on one account: its starts side by side, what they do, and what's left to do.
export default async function TrialPage({ params }: { params: Promise<{ trialId: string }> }) {
  const viewer = await trialsViewer();
  const { trialId } = await params;
  const [t, g, accounts] = await Promise.all([getT(), loadGroup(trialId), trialAccounts(viewer, true)]);
  if (!g) notFound();
  const zone = accounts.find((a) => a.id === g.accountId)?.zone ?? "America/Toronto";
  const out = g.trials.filter((x) => x.postedAt);
  const open = g.trials.filter((x) => x.stage === "planned" || x.stage === "failed");
  const several = g.trials.length > 1;
  const at = open[0] ? partsIn(open[0].postAt, zone) : null;
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <WindowPage>
      <TrialPulse />
      <AutoRefresh seconds={g.trials.some((x) => x.stage === "sending" || x.making) ? 6 : 60} />
      <BigShell title={g.title} badge={<StageBadge stage={g.stage} shared={out.some((x) => x.sharedAt)} />} back={{ href: g.accountId ? `/trials?account=${g.accountId}` : "/trials", label: l("Trial reels", "Reels d'essai") }}>
        <div className="crm-body gap-6">
          {several && out.length > 1 && <Winner g={g} t={t} />}

          <ul className={cx("grid grid-cols-[minmax(0,1fr)] gap-5", several && "@min-[52rem]:grid-cols-2", g.trials.length === 3 && "@min-[66rem]:grid-cols-3")}>
            {g.trials.map((x) => (
              <li key={x.id} className="min-w-0">
                <One x={x} g={g} several={several} best={g.verdict?.state === "winner" && g.verdict.id === x.id} zone={zone} t={t} />
              </li>
            ))}
          </ul>

          {out.length > 0 && <Curve trials={out} t={t} several={several} />}
          {out.length > 1 && <Table trials={out} t={t} />}

          {open.length > 0 && at && (
            <section className="lg rounded-[32px] p-6 @min-[60rem]:p-8">
              <h2 className="mb-6 text-[24px] font-bold tracking-[-0.025em] text-ink">{t("Change it", "Le modifier")}</h2>
              <ChangeForm key={`${open.map((x) => x.id).join()}:${open[0].postAt}`} ids={open.map((x) => x.id)} caption={open[0].caption} day={at.day} time={`${pad(at.hour)}:${pad(at.minute)}`} graduation={open[0].graduation} />
            </section>
          )}
          {!open.length && g.trials[0].caption && (
            <section className="lg rounded-[32px] p-6">
              <h2 className="text-[20px] font-bold tracking-[-0.02em] text-ink">{t("Caption", "Légende")}</h2>
              <p className="mt-2 max-w-[70ch] text-[17px] leading-relaxed whitespace-pre-line text-ink-2">{g.trials[0].caption}</p>
            </section>
          )}
        </div>
      </BigShell>
    </WindowPage>
  );
}

// Which start does better, said once there is enough to say it.
function Winner({ g, t }: { g: TrialGroup; t: T }) {
  const v = g.verdict;
  if (!v) return null;
  // Nothing shared yet, three days on: what's left to do, said once for all the starts.
  const yours = !g.trials.some((x) => x.sharedAt) && g.trials.some(waitsForYou);
  const todo = yours && <p className="mt-1.5 text-[18px] text-ink">{t("Share it with everyone in the Instagram app.", "Partagez-le à tous dans l'app Instagram.")}</p>;
  if (v.state === "winner") {
    const x = g.trials.find((y) => y.id === v.id)!;
    const times = v.times.toLocaleString(t.lang === "fr" ? "fr-CA" : "en-CA", { maximumFractionDigits: 1 });
    return (
      <section className="lg flex items-start gap-4 rounded-[32px] p-5 @min-[36rem]:items-center @min-[36rem]:gap-5 @min-[36rem]:p-6">
        <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[17px] bg-accent text-accent-ink @min-[36rem]:h-16 @min-[36rem]:w-16 @min-[36rem]:rounded-[22px] [&>svg]:h-[46%] [&>svg]:w-[46%]">
          <Trophy />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-3 text-[28px] leading-tight font-bold tracking-[-0.03em] text-ink">
            <Letter size={36}>{x.letter}</Letter> {t("does better", "fait mieux")}
          </p>
          <p className="mt-1.5 text-[18px] text-ink-2">{t(`${times} times the views after ${v.hours} h`, `${times} fois plus de vues après ${v.hours} h`)}</p>
          {todo}
        </div>
      </section>
    );
  }
  // Without its numbers there will be no answer here: it's in the Instagram app.
  const blind = v.state === "early" && (yours || g.trials.some((x) => x.postedAt && x.numbersProblem));
  const [title, text] = blind
    ? [t("Compare them in the Instagram app", "Comparez-les dans l'app Instagram"), t("Instagram isn't giving their numbers here.", "Instagram ne donne pas leurs chiffres ici.")]
    : v.state === "early"
      ? [t("Too early to compare", "Trop tôt pour comparer"), t(`The answer comes after ${TELLS_AFTER} h.`, `La réponse arrive après ${TELLS_AFTER} h.`)]
      : [t("Neck and neck", "Au coude à coude"), t(`Almost the same views after ${v.hours} h.`, `Presque les mêmes vues après ${v.hours} h.`)];
  return (
    <section className="lg rounded-[32px] p-5 @min-[36rem]:p-6">
      <p className="text-[24px] leading-tight font-bold tracking-[-0.025em] text-ink">{title}</p>
      <p className="mt-1.5 text-[18px] text-ink-2">{text}</p>
      {yours && <p className="mt-1.5 text-[18px] text-ink">{t("Share the one you prefer with everyone, from the Instagram app.", "Partagez à tous celui que vous préférez, dans l'app Instagram.")}</p>}
    </section>
  );
}

// The three days are over and nobody has shared it: it's in a person's hands.
const waitsForYou = (x: Trial) => x.stage === "done" && !x.sharedAt && x.graduation === "manual";

function One({ x, g, several, best, zone, t }: { x: Trial; g: TrialGroup; several: boolean; best: boolean; zone: string; t: T }) {
  const words = x.stage === "failed" ? problemWords(x.problem) : null;
  const mine = waitsForYou(x);
  const signs = x.problem === "signin" || x.problem === "permission" || x.problem === "account";
  return (
    <article className={cx("lg flex h-full rounded-[34px] p-5", several ? "gap-5" : "flex-col gap-6 @min-[36rem]:flex-row @min-[36rem]:p-6")}>
      {/* Side by side, each shows its own first image: that is what is being compared. */}
      <PhoneVideo src={x.video} poster={several ? null : x.cover} small={several} className={several ? "w-[128px] shrink-0 self-start" : "mx-auto w-[210px] shrink-0 self-start @min-[36rem]:mx-0 @min-[36rem]:w-[196px]"} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3">
          {several && <Letter size={34}>{x.letter}</Letter>}
          <p className={cx("min-w-0 leading-tight font-semibold text-ink", several ? "text-[18px]" : "text-[19px]")}>{startName(x.start, x.from, t)}</p>
        </div>

        {x.postedAt ? (
          <>
            <div className="mt-5 flex items-end justify-between gap-4">
              <div>
                <p className="font-display leading-none font-semibold tracking-[-0.04em] text-ink tabular-nums" style={{ fontSize: several ? 38 : 52 }}>{x.metrics.views === undefined ? "–" : full(x.metrics.views, t.lang)}</p>
                <p className="mt-2 text-[17px] text-muted">{t("views", "vues")}</p>
              </div>
              {x.stage === "running" && <TrialRing postedAt={x.postedAt} size={several ? 58 : 76} />}
            </div>
            {!several && (
              <dl className="mt-6 grid grid-cols-2 gap-x-5 gap-y-4 @min-[48rem]:grid-cols-3">
                {METRICS.slice(1).flatMap((m) =>
                  x.metrics[m.key] === undefined ? (
                    []
                  ) : (
                    <div key={m.key} className="min-w-0">
                      <dt className="truncate text-[15px] text-muted">{t(m.label)}</dt>
                      <dd className="mt-0.5 text-[23px] font-semibold tracking-[-0.02em] text-ink tabular-nums">{m.say(x.metrics[m.key]!, t.lang)}</dd>
                    </div>
                  ),
                )}
              </dl>
            )}
            {x.metrics.views === undefined && <p className="mt-4 text-[16px] text-ink-2">{x.numbersProblem ? t("Instagram isn't giving its numbers. They are in the Instagram app.", "Instagram ne donne pas ses chiffres. Ils sont dans l'app Instagram.") : t("The first numbers come within the hour.", "Les premiers chiffres arrivent dans l'heure.")}</p>}
            {mine && !several && <p className="mt-5 text-[17px] leading-snug text-ink">{t("The three days are over. Open it in the Instagram app and share it with everyone, or leave it.", "Les trois jours sont finis. Ouvrez-le dans l'app Instagram et partagez-le à tous, ou laissez-le.")}</p>}
            <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-6">
              {x.link && (
                <a href={x.link} target="_blank" rel="noreferrer" className={buttonClass(mine && (!several || best) ? "primary" : "secondary")}>
                  {several ? "Instagram" : t("Open in Instagram", "Ouvrir dans Instagram")} <ArrowUpRight size={18} aria-hidden />
                </a>
              )}
              {(mine || x.sharedAt) && (
                <form action={shareTrial}>
                  <input type="hidden" name="trialId" value={x.id} />
                  {x.sharedAt && <input type="hidden" name="undo" value="1" />}
                  <button className={buttonClass(x.sharedAt ? "ghost" : "secondary")}>
                    {x.sharedAt ? (
                      t("Not shared after all", "Finalement pas partagé")
                    ) : (
                      <>
                        <Check size={18} aria-hidden /> {t("I shared it", "Je l'ai partagé")}
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </>
        ) : (
          <>
            {words ? (
              <div className="mt-5">
                <p className={cx("leading-tight font-bold tracking-[-0.025em] text-danger", several ? "text-[21px]" : "text-[24px]")}>{t(words.title)}</p>
                <p className="mt-2 text-[17px] leading-snug text-ink-2">{t(words.what)}</p>
              </div>
            ) : (
              <div className="mt-5">
                <p className={cx("leading-tight font-bold tracking-[-0.025em] text-ink", several ? "text-[21px]" : "text-[24px]")}>{x.stage === "sending" ? t("Instagram is taking it…", "Instagram le reçoit…") : sayWhen(x.postAt, zone, t.lang)}</p>
                <p className="mt-2 text-[17px] text-ink-2">
                  {x.making
                    ? t("This start is being made.", "Ce début est en préparation.")
                    : x.problem
                      ? `${t(problemWords(x.problem).title)}. ${x.tryAfter ? t(`Tries again ${sayWhen(x.tryAfter, zone, t.lang)}.`, `Nouvel essai ${sayWhen(x.tryAfter, zone, t.lang).toLowerCase()}.`) : ""}`
                      : x.graduation === "auto"
                        ? t("If it does well, Instagram shows it to everyone.", "S'il marche bien, Instagram le montre à tous.")
                        : t(`You decide after ${TRIAL_HOURS / 24} days.`, `Vous décidez après ${TRIAL_HOURS / 24} jours.`)}
                </p>
              </div>
            )}
            <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-6">
              {x.stage === "failed" && signs && (
                <Link href={`/trials/connect?for=${g.clientId ?? "studio"}`} className={buttonClass("primary")}>
                  {t("Connect Instagram", "Connecter Instagram")}
                </Link>
              )}
              {x.stage === "failed" && x.problem !== "account" && <RetryButton id={x.id} />}
              {x.stage !== "sending" && <DeleteButton action={removeTrial} id={x.id} field="trialId" label={t("Take it out", "Retirer")} yes={t("Take it out", "Retirer")} ask={t("This trial won't go out. The video stays.", "Cet essai ne partira pas. La vidéo reste.")} />}
            </div>
          </>
        )}
      </div>
    </article>
  );
}

// Views hour by hour since each one went out, on the same clock.
function Curve({ trials, t, several }: { trials: Trial[]; t: T; several: boolean }) {
  const read = trials.filter((x) => x.history.length > 1);
  if (!read.length) return null;
  const last = Math.min(TRIAL_HOURS, Math.max(...read.map((x) => x.history.at(-1)!.h)));
  const step = last <= 12 ? 1 : last <= 36 ? 3 : 6;
  const hours = Array.from({ length: Math.floor(last / step) + 1 }, (_, i) => i * step);
  if (hours.at(-1)! < last) hours.push(Math.round(last * 10) / 10);
  if (hours.length < 2) return null;
  return (
    <section className="lg rounded-[32px] p-6">
      <h2 className="mb-4 text-[24px] font-bold tracking-[-0.025em] text-ink">{t("Views, hour by hour", "Les vues, heure par heure")}</h2>
      <LineChart
        labels={hours.map((h) => `${Math.round(h)} h`)}
        series={read.map((x) => ({ name: several ? `${x.letter} · ${startName(x.start, x.from, t)}` : t("Views", "Vues"), color: several ? colorOf(x.letter) : "var(--accent)", values: hours.map((h) => (h > x.history.at(-1)!.h + 0.05 ? null : Math.round(viewsAt(x.history, h)))) }))}
        height={260}
        describe={t("Views since each trial went out", "Vues depuis la publication de chaque essai")}
      />
    </section>
  );
}

// Every number of the starts, side by side, the best of each line in bold.
function Table({ trials, t }: { trials: Trial[]; t: T }) {
  const rows = METRICS.filter((m) => trials.some((x) => x.metrics[m.key] !== undefined));
  if (!rows.length) return null;
  return (
    <section className="lg overflow-x-auto rounded-[32px] p-5 @min-[36rem]:p-6">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr>
            <th className="pb-3 text-[24px] font-bold tracking-[-0.025em] text-ink">{t("Side by side", "Côte à côte")}</th>
            {trials.map((x) => (
              <th key={x.id} className="pb-3 pl-3 text-right @min-[36rem]:pl-4">
                <span className="inline-flex" aria-label={x.letter}>
                  <Letter size={30}>{x.letter}</Letter>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => {
            const values = trials.map((x) => x.metrics[m.key]);
            const known = values.filter((v): v is number => v !== undefined);
            const best = known.length > 1 && new Set(known).size > 1 ? (m.key === "skipped" ? Math.min(...known) : Math.max(...known)) : null;
            return (
              <tr key={m.key} className="border-t border-white/10">
                <td className="py-3.5 text-[16px] leading-snug text-ink-2 @min-[36rem]:text-[17px]">{t(m.label)}</td>
                {values.map((v, i) => (
                  <td key={trials[i].id} className={cx("py-3.5 pl-3 text-right text-[17px] whitespace-nowrap tabular-nums @min-[36rem]:pl-4 @min-[36rem]:text-[19px]", v === best && best !== null ? "font-bold text-ink" : "text-ink-2")}>
                    {v === undefined ? "–" : m.say(v, t.lang)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
