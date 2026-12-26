import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, AtSign, CalendarClock, ChevronRight, Plus, Trophy, WandSparkles } from "lucide-react";
import { PageFace } from "@/components/analytics/page-face";
import { AutoRefresh } from "@/components/auto-refresh";
import { WindowPage } from "@/components/desktop/window-page";
import { Cover, Letter, StageBadge, TrialPulse, TrialRing } from "@/components/trials/kit";
import { Badge, buttonClass, cx } from "@/components/ui";
import { compact } from "@/lib/analytics/format";
import { clock, weekdayShort } from "@/lib/analytics/time";
import type { T } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { loadTrials, trialAccounts, trialsViewer, type TrialAccount, type TrialGroup } from "@/lib/trials/data";
import { problemWords } from "@/lib/trials/problems";
import { sayWhen } from "@/lib/trials/words";
import { FranchiseShell as BigShell } from "../franchises/shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Trial reels", "Reels d'essai") };
}

// The trial reels of every account the person works with: what needs someone, what goes out next,
// what is being tried, and what came of the others.
export default async function TrialsPage({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  const viewer = await trialsViewer();
  const [t, q, accounts] = await Promise.all([getT(), searchParams, trialAccounts(viewer)]);
  const ready = accounts.filter((a) => a.state === "ready");
  const one = accounts.find((a) => a.id === q.account) ?? (accounts.length === 1 ? accounts[0] : null);
  const groups = await loadTrials(one ? { accountId: one.id } : {});
  const zoneOf = new Map(accounts.map((a) => [a.id, a.zone]));
  const zone = (g: TrialGroup) => zoneOf.get(g.accountId ?? "") ?? "America/Toronto";
  const admin = viewer.role === "admin";

  if (!groups.length && !one)
    return (
      <WindowPage>
        <BigShell title={t("Trial reels", "Reels d'essai")} action={ready.length || accounts.length ? <Actions t={t} admin={admin} account={null} plan={ready.length > 0} /> : undefined}>
          <TrialPulse />
          <div className="crm-body items-center justify-center py-14 text-center">
            <h2 className="prod-title max-w-[17ch] text-ink">{t("Test a reel before your followers see it.", "Testez un reel avant vos abonnés.")}</h2>
            <p className="mt-4 max-w-[36ch] text-[19px] text-balance text-muted">{t("Instagram shows it to people who don't follow the account. You see if it works.", "Instagram le montre à des gens qui ne suivent pas le compte. Vous voyez s'il marche.")}</p>
            {ready.length ? (
              <Link href="/trials/new" className={cx(buttonClass("primary"), "prod-cta mt-9")}>
                {t("Pick a video", "Choisir une vidéo")} <ArrowRight size={19} aria-hidden />
              </Link>
            ) : admin ? (
              <Link href="/trials/connect" className={cx(buttonClass("primary"), "prod-cta mt-9")}>
                {t("Connect Instagram", "Connecter Instagram")} <ArrowRight size={19} aria-hidden />
              </Link>
            ) : (
              <p className="mt-8 text-[17px] text-ink-2">{t("A manager connects the Instagram account first.", "Un gestionnaire connecte d'abord le compte Instagram.")}</p>
            )}
            {accounts.length > 1 && (
              <div className="mt-10 max-w-full">
                <Accounts accounts={accounts} one={one} t={t} />
              </div>
            )}
          </div>
        </BigShell>
      </WindowPage>
    );

  const inStage = (...stages: TrialGroup["stage"][]) => groups.filter((g) => stages.includes(g.stage));
  const soonest = (a: TrialGroup, b: TrialGroup) => a.at.localeCompare(b.at);
  const fix = inStage("failed").sort(soonest);
  const next = inStage("planned", "sending").sort(soonest);
  const running = inStage("running").sort(soonest);
  const over = inStage("done").sort((a, b) => soonest(b, a));
  const tried = over.length + running.length;

  return (
    <WindowPage>
      <TrialPulse />
      <AutoRefresh seconds={next.some((g) => g.stage === "sending") ? 8 : 60} />
      <BigShell title={t("Trial reels", "Reels d'essai")} action={<Actions t={t} admin={admin} account={one} plan={one ? one.state === "ready" : ready.length > 0} />}>
        <div className="crm-body gap-7">
          {accounts.length > 1 && <Accounts accounts={accounts} one={one} t={t} />}
          {one && <AccountStrip account={one} admin={admin} t={t} />}

          {fix.length > 0 && (
            <Section title={t("To fix", "À régler")}>
              <ul className="lg crm-group">
                {fix.map((g) => {
                  const words = problemWords(g.trials.find((x) => x.stage === "failed")!.problem);
                  return <Row key={g.id} g={g} t={t} line={t(words.title)} danger />;
                })}
              </ul>
            </Section>
          )}

          {next.length > 0 && (
            <Section title={t("Coming up", "À venir")}>
              <ul className="lg crm-group">
                {next.map((g) => (
                  <Row key={g.id} g={g} t={t} line={g.stage === "sending" ? t("Instagram is taking it…", "Instagram le reçoit…") : sayWhen(g.at, zone(g), t.lang)} />
                ))}
              </ul>
            </Section>
          )}

          {running.length > 0 && (
            <Section title={t("On trial", "En essai")}>
              <Cards groups={running} t={t} />
            </Section>
          )}

          {over.length > 0 && (
            <Section title={t("Over", "Terminés")}>
              <Cards groups={over} t={t} />
            </Section>
          )}

          {!groups.length && one?.state === "ready" && (
            <div className="flex flex-col items-center py-12 text-center">
              <h2 className="prod-title is-wide max-w-[18ch] text-ink">{t("Nothing on trial yet.", "Aucun essai pour l'instant.")}</h2>
              <Link href={`/trials/new?account=${one.id}`} className={cx(buttonClass("primary"), "prod-cta mt-7")}>
                {t("Pick a video", "Choisir une vidéo")} <ArrowRight size={19} aria-hidden />
              </Link>
            </div>
          )}
          {!tried && next.length > 0 && <p className="text-center text-[16px] text-muted">{t("The numbers show here once the first one is out.", "Les chiffres s'affichent ici dès le premier publié.")}</p>}
        </div>
      </BigShell>
    </WindowPage>
  );
}

function Actions({ t, admin, account, plan }: { t: T; admin: boolean; account: TrialAccount | null; plan: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      {admin && (
        <Link href={`/trials/connect${account ? `?for=${account.clientId ?? "studio"}` : ""}`} aria-label={t("Instagram accounts", "Comptes Instagram")} title={t("Instagram accounts", "Comptes Instagram")} className="crm-round">
          <AtSign size={21} aria-hidden />
        </Link>
      )}
      {plan && (
        <Link href={`/trials/new${account ? `?account=${account.id}` : ""}`} aria-label={t("New trial", "Nouvel essai")} title={t("New trial", "Nouvel essai")} className="crm-round">
          <Plus size={24} aria-hidden />
        </Link>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 px-1 text-[22px] font-bold tracking-[-0.025em] text-ink">{title}</h2>
      {children}
    </section>
  );
}

// The accounts, as Instagram lines up its stories: the ring says the automatic mode is on.
function Accounts({ accounts, one, t }: { accounts: TrialAccount[]; one: TrialAccount | null; t: T }) {
  const item = (href: string, on: boolean, face: React.ReactNode, name: string, key: string) => (
    <Link key={key} href={href} aria-current={on ? "true" : undefined} className={cx("flex w-[88px] shrink-0 flex-col items-center gap-2 rounded-[22px] px-1 py-2.5 transition-colors", on ? "bg-white/[0.1]" : "hover:bg-white/[0.05]")}>
      {face}
      <span className={cx("w-full truncate text-center text-[14px]", on ? "font-semibold text-ink" : "text-ink-2")}>{name}</span>
    </Link>
  );
  return (
    <nav aria-label={t("Accounts", "Comptes")} className="trial-faces">
      {item(
        "/trials",
        !one,
        <span className="flex h-[62px] w-[62px] items-center justify-center rounded-full bg-white/[0.1] text-[17px] font-bold text-ink shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]">{accounts.length}</span>,
        t("All", "Tous"),
        "all",
      )}
      {accounts.map((a) => item(`/trials?account=${a.id}`, one?.id === a.id, <PageFace src={a.picture} name={a.name} size={62} ring={a.state === "ready" && a.plan?.active ? "live" : "off"} />, a.name, a.id))}
    </nav>
  );
}

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
function AccountStrip({ account, admin, t }: { account: TrialAccount; admin: boolean; t: T }) {
  const on = !!account.plan?.active && account.state === "ready";
  const [hour, minute] = (account.plan?.time ?? "18:00").split(":").map(Number);
  const inner = (icon: React.ReactNode, title: string, line: string, badge: React.ReactNode) => (
    <>
      <span aria-hidden className={cx("flex h-14 w-14 shrink-0 items-center justify-center rounded-[19px]", on ? "bg-accent text-accent-ink" : "bg-white/[0.1] text-ink")}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[20px] font-semibold tracking-[-0.02em] text-ink">{title}</span>
        <span className="block truncate text-[16px] text-muted">{line}</span>
      </span>
      {badge}
      <ChevronRight size={21} aria-hidden className="shrink-0 text-muted/60" />
    </>
  );
  const box = "lg flex items-center gap-4 rounded-[28px] p-4 pr-5 transition-transform duration-300 hover:-translate-y-0.5";
  if (account.state !== "ready")
    return admin ? (
      <Link href={`/trials/connect?for=${account.clientId ?? "studio"}`} className={box}>
        {inner(<AtSign size={25} />, account.state === "ended" ? t("Sign in again", "Reconnectez-vous") : t("Allow posting", "Autorisez la publication"), t(`${account.handle} is only connected for its numbers`, `${account.handle} n'est connecté que pour ses chiffres`), <Badge tone="warning">{t("To do", "À faire")}</Badge>)}
      </Link>
    ) : (
      <p className="lg rounded-[28px] p-5 text-[17px] text-ink-2">{t("A manager allows posting on this account first.", "Un gestionnaire autorise d'abord la publication sur ce compte.")}</p>
    );
  // The studio's own videos are approved by nobody: each one is picked by hand.
  if (!account.clientId) return null;
  const line = on
    ? `${DAY_ORDER.filter((d) => account.plan!.days.includes(d))
        .map((d) => weekdayShort(d, t.lang))
        .join(t.lang === "fr" ? " " : ", ")} · ${t("around", "vers")} ${clock(hour, minute, t.lang)}`
    : t("The next approved videos go out on their own", "Les prochaines vidéos approuvées partent toutes seules");
  const badge = on ? <Badge tone="success">{t("On", "Activé")}</Badge> : <Badge>{t("Off", "Désactivé")}</Badge>;
  return admin ? (
    <Link href={`/trials/auto?account=${account.id}`} className={box}>
      {inner(<WandSparkles size={25} />, t("Automatic mode", "Mode automatique"), line, badge)}
    </Link>
  ) : (
    <div className="lg flex items-center gap-4 rounded-[28px] p-4 pr-5">
      <span aria-hidden className={cx("flex h-14 w-14 shrink-0 items-center justify-center rounded-[19px]", on ? "bg-accent text-accent-ink" : "bg-white/[0.1] text-ink")}>
        <WandSparkles size={25} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[20px] font-semibold text-ink">{t("Automatic mode", "Mode automatique")}</span>
        <span className="block truncate text-[16px] text-muted">{line}</span>
      </span>
      {badge}
    </div>
  );
}

function Row({ g, t, line, danger }: { g: TrialGroup; t: T; line: string; danger?: boolean }) {
  const making = g.trials.some((x) => x.making);
  return (
    <li>
      <Link href={`/trials/${g.id}`} className="crm-line">
        <Cover cover={g.trials[0].cover} video={g.trials[0].video} className="my-3 h-[74px] w-[42px] rounded-[11px]" />
        <span className="crm-line-in">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[18px] font-semibold text-ink">{g.title}</span>
            <span className={cx("block truncate text-[16px]", danger ? "text-danger" : "text-ink-2")}>{line}</span>
            <span className="block truncate text-[15px] text-muted">{g.client ?? g.handle}</span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-1.5 @min-[40rem]:flex-row @min-[40rem]:items-center">
            {making && <Badge tone="warning">{t("Start being made", "Début en préparation")}</Badge>}
            {g.trials.length > 1 && <Badge>{t(`${g.trials.length} starts`, `${g.trials.length} débuts`)}</Badge>}
            {g.trials[0].auto && <Badge tone="accent">{t("Automatic", "Automatique")}</Badge>}
          </span>
          <ChevronRight size={19} className="shrink-0 text-muted/60" aria-hidden />
        </span>
      </Link>
    </li>
  );
}

function Cards({ groups, t }: { groups: TrialGroup[]; t: T }) {
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 @min-[46rem]:grid-cols-2 @min-[74rem]:grid-cols-3">
      {groups.map((g) => (
        <li key={g.id}>
          <Card g={g} t={t} />
        </li>
      ))}
    </ul>
  );
}

function Card({ g, t }: { g: TrialGroup; t: T }) {
  const out = g.trials.filter((x) => x.postedAt);
  const best = [...out].sort((a, b) => (b.metrics.views ?? 0) - (a.metrics.views ?? 0))[0];
  const views = best?.metrics.views;
  const first = out.map((x) => x.postedAt!).sort()[0];
  const shared = out.some((x) => x.sharedAt);
  const winner = g.verdict?.state === "winner" ? g.trials.find((x) => x.id === (g.verdict as { id: string }).id) : null;
  const waits = g.stage === "done" && !shared && out.some((x) => x.graduation === "manual");
  return (
    <Link href={`/trials/${g.id}`} className="lg flex h-full gap-4 rounded-[30px] p-4 transition-transform duration-300 hover:-translate-y-0.5">
      <Cover cover={(winner ?? best ?? g.trials[0]).cover} video={(winner ?? best ?? g.trials[0]).video} className="h-[164px] w-[92px] rounded-[20px]" />
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="truncate text-[19px] leading-tight font-semibold tracking-[-0.02em] text-ink">{g.title}</h3>
        <p className="truncate text-[15px] text-muted">{g.client ?? g.handle}</p>
        <div className="mt-auto flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-[34px] leading-none font-semibold tracking-[-0.035em] text-ink tabular-nums">{views === undefined ? "–" : compact(views, t.lang)}</p>
            <p className="mt-1.5 text-[15px] text-muted">{t("views", "vues")}</p>
          </div>
          {g.stage === "running" && first && <TrialRing postedAt={first} />}
        </div>
        <div className="mt-3 flex min-h-[26px] flex-wrap items-center gap-2">
          {winner ? (
            <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-ink">
              <Trophy size={16} aria-hidden className="text-accent" /> <Letter size={22}>{winner.letter}</Letter> {t("does better", "fait mieux")}
            </span>
          ) : g.trials.length > 1 ? (
            <span className="inline-flex items-center gap-1">
              {out.map((x) => (
                <Letter key={x.id} size={22}>
                  {x.letter}
                </Letter>
              ))}
            </span>
          ) : null}
          {g.stage === "done" && (waits ? <Badge tone="warning">{t("Your call", "À vous de décider")}</Badge> : <StageBadge stage="done" shared={shared} />)}
          {g.stage === "running" && g.trials.length === 1 && (
            <span className="inline-flex items-center gap-1.5 text-[15px] text-muted">
              <CalendarClock size={16} aria-hidden /> {best?.graduation === "auto" ? t("Instagram decides", "Instagram décide") : t("You decide", "Vous décidez")}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
