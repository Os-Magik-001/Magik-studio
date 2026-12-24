import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowRight, CalendarCheck, ChartLine, ChevronLeft, ChevronRight, CircleCheck, CircleDollarSign, Clapperboard, Clock3, Eye, Flag, Lightbulb, Megaphone, TriangleAlert, UserPlus, Users, Wallet } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { requireApp } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n";
import { resolveScope } from "@/lib/analytics/connect";
import { loadScopes } from "@/lib/analytics/data";
import { numbers } from "@/lib/analytics/format";
import type { Tone } from "@/lib/analytics/tones";
import { scopeParam } from "@/lib/analytics/types";
import { monthTitle, monthWord } from "@/lib/report/month";
import { loadReport, type AdsPart, type LeadsPart, type Report } from "@/lib/report/data";
import { capital, goalCards, money, nextMonthWord, spanLine, verdict, wait } from "@/lib/report/words";
import { Badge, LinkButton, cx } from "@/components/ui";
import { BarList, Delta, IconChip, NumberTable, PageName, StatTile } from "@/components/analytics/figures";
import { Columns } from "@/components/analytics/charts";
import { HeadlineBoard } from "@/components/analytics/insights";
import { NoStats } from "@/components/analytics/no-stats";
import { PostWall } from "@/components/analytics/posts";
import { LeadsByState } from "@/components/crm/lead-list";
import { WindowPage } from "@/components/desktop/window-page";
import { WhosePicker } from "./tools";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Report", "Rapport") };
}

// The monthly report: one page, read from top to bottom. What the month gave, the leads and
// where they stand, the Meta campaigns, the videos, every page's numbers, and next month.
export default async function ReportPage({ searchParams }: { searchParams: Promise<{ for?: string; m?: string }> }) {
  await requireApp("report");
  const viewer = await requireRole("admin", "client");
  const [q, t] = await Promise.all([searchParams, getT()]);
  const staff = viewer.role === "admin";
  const scopes = staff ? await loadScopes() : null;
  const scope = await resolveScope(viewer, q.for);
  if (!scope) notFound();
  const r = await loadReport(viewer, scope, q.m, t);
  if (!r) notFound();
  const at = scopeParam(scope);
  const { compact } = numbers(t.lang);
  const link = (month: string) => `/report?for=${at}&m=${month}`;
  const views = r.headlines.find((h) => h.key === "views");
  const followers = r.headlines.find((h) => h.key === "followers");
  const { up, down } = verdict(r, t);
  const before = monthWord(r.month.before.key, t.lang);
  const versus = t(`vs ${before}`, `vs ${before}`);
  const empty = !r.leads?.total && !r.ads && !r.videos && !r.headlines.length;

  return (
    <WindowPage>
      <div className="relative isolate mx-auto w-full max-w-[1120px]">
        <div aria-hidden className="lg-aurora" />
        <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            {scope.name && <p className="mb-1 text-[17px] font-medium text-ink-2">{scope.name}</p>}
            <h1 className="font-display text-[34px] leading-[1.05] font-bold tracking-[-0.035em] text-ink @min-[40rem]:text-[46px]">{monthTitle(r.month.key, t.lang)}</h1>
            <p className="mt-2 text-[16px] text-ink-2">{spanLine(r, t)}</p>
          </div>
          <div className="flex items-center gap-2">
            {staff && scopes && scopes.clients.length > 0 && <WhosePicker current={at} clients={scopes.clients} month={r.month.key} />}
            <Step href={r.earlier && link(r.earlier)} label={t("Month before", "Mois précédent")}>
              <ChevronLeft size={21} aria-hidden />
            </Step>
            <Step href={r.later && link(r.later)} label={t("Month after", "Mois suivant")}>
              <ChevronRight size={21} aria-hidden />
            </Step>
          </div>
        </header>

        {empty ? (
          <section className="lg rounded-[30px]">
            <NoStats
              action={
                <LinkButton href={`/analytics?for=${at}`} variant="primary">
                  {t("Connect the pages", "Connecter les pages")}
                </LinkButton>
              }
            >
              {t("Your report fills in once the pages are connected.", "Le rapport se remplit une fois les pages connectées.")}
            </NoStats>
          </section>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 @min-[52rem]:grid-cols-4">
              {r.leads && <StatTile icon={<UserPlus />} tone="blue" label={t("Leads", "Leads")} value={String(r.leads.total)} change={r.leads.change} versus={versus} hint={t(`${r.leads.booked} meetings`, `${r.leads.booked} rendez-vous`)} />}
              {r.ads?.perLead != null ? (
                <StatTile icon={<CircleDollarSign />} tone="yellow" label={t("Cost per lead", "Coût par lead")} value={money(r.ads.perLead, r.ads.currency, t.lang)} change={r.ads.perLeadChange} lowerIsBetter versus={versus} />
              ) : r.videos ? (
                <StatTile icon={<Clapperboard />} tone="orange" label={t("Videos published", "Vidéos publiées")} value={String(r.videos.videos)} hint={r.videos.videosBefore !== null ? t(`${r.videos.videosBefore} in ${before}`, `${r.videos.videosBefore} en ${before}`) : undefined} />
              ) : null}
              {views && <StatTile icon={<Eye />} tone="violet" label={t("Views", "Vues")} value={views.value === null ? "–" : compact(views.value)} change={views.change} versus={versus} />}
              {followers && <StatTile icon={<Users />} tone="aqua" label={t("New followers", "Nouveaux abonnés")} value={followers.gained === null ? "–" : `${followers.gained > 0 ? "+" : ""}${compact(followers.gained)}`} hint={followers.value !== null ? t(`${compact(followers.value)} in all`, `${compact(followers.value)} au total`) : undefined} />}
            </div>
            {(up.length > 0 || down.length > 0) && (
              <p className="mt-4 flex flex-wrap gap-2 text-[16px]">
                {up.length > 0 && <Move good label={t("Better", "Mieux")} list={up} />}
                {down.length > 0 && <Move label={t("To watch", "À surveiller")} list={down} />}
              </p>
            )}

            {r.leads && <Leads part={r.leads} labels={r.labels} staff={staff} t={t} />}
            {r.ads && <Ads part={r.ads} versus={versus} t={t} />}
            {r.videos && (
              <Section icon={<Clapperboard />} tone="orange" title={t("Videos and reels", "Vidéos et reels")} line={[t(`${r.videos.videos} ${r.videos.videos === 1 ? "video" : "videos"} published`, `${r.videos.videos} ${r.videos.videos <= 1 ? "vidéo publiée" : "vidéos publiées"}`), r.videos.views > 0 ? t(`${compact(r.videos.views)} views`, `${compact(r.videos.views)} vues`) : null, r.videos.watch !== null ? t(`watched ${numbers(t.lang).duration(r.videos.watch)} on average`, `regardées ${numbers(t.lang).duration(r.videos.watch)} en moyenne`) : null].filter(Boolean).join(" · ")}>
                <div className="lg @container rounded-[28px] p-5">
                  <PostWall posts={r.videos.posts} showPage={r.videos.pages > 1} best first={10} />
                </div>
              </Section>
            )}
            {r.headlines.length > 0 && <Pages r={r} at={at} versus={versus} t={t} />}
            <Next r={r} at={at} staff={staff} t={t} />
          </>
        )}
      </div>
    </WindowPage>
  );
}

function Step({ href, label, children }: { href: string | null; label: string; children: ReactNode }) {
  const look = "flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full";
  return href ? (
    <Link href={href} aria-label={label} title={label} className={cx(look, "lg-row text-ink hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-accent")}>
      {children}
    </Link>
  ) : (
    <span aria-hidden className={cx(look, "lg-row text-muted opacity-40")}>
      {children}
    </span>
  );
}

function Move({ good, label, list }: { good?: boolean; label: string; list: string[] }) {
  const Icon = good ? CircleCheck : TriangleAlert;
  return (
    <span className={cx("inline-flex min-h-[40px] items-center gap-2.5 rounded-[20px] px-4 py-1.5 text-ink", good ? "bg-success-soft" : "bg-warning-soft")}>
      <Icon size={18} aria-hidden className={cx("shrink-0", good ? "text-success" : "text-warning")} />
      <span>
        <span className="font-semibold">{label}</span> · {list.join(", ")}
      </span>
    </span>
  );
}

function Section({ icon, tone, title, line, children }: { icon: ReactNode; tone: Tone; title: string; line?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-center gap-3.5">
        <IconChip icon={icon} tone={tone} size={42} />
        <div className="min-w-0">
          <h2 className="font-display text-[26px] leading-tight font-bold tracking-[-0.03em] text-ink">{title}</h2>
          {line && <p className="text-[15.5px] text-ink-2">{line}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

// One row of a table, on a phone.
function Line({ name, mark, children }: { name: ReactNode; mark?: ReactNode; children: ReactNode }) {
  return (
    <li className="lg-row rounded-[16px] px-4 py-3">
      <div className="flex items-center gap-2 text-[15.5px] font-medium text-ink">
        <span className="min-w-0 truncate">{name}</span>
        {mark}
      </div>
      <p className="mt-1 text-[14px] leading-snug text-ink-2 tabular-nums">{children}</p>
    </li>
  );
}

const PANE = "lg min-w-0 rounded-[28px] p-5";
const TITLE = "mb-4 text-[17px] font-semibold tracking-[-0.015em] text-ink";

function Leads({ part, labels, staff, t }: { part: LeadsPart; labels: string[]; staff: boolean; t: T }) {
  const share = (n: number) => (part.total ? `${n} · ${numbers(t.lang).pct(n / part.total, 0)}` : String(n));
  const path = [
    { label: t("Leads", "Leads"), value: part.total, display: String(part.total) },
    ...(part.called !== null ? [{ label: t("Called", "Appelés"), value: part.called, display: share(part.called) }] : []),
    ...(part.reached !== null ? [{ label: t("Reached", "Joints"), value: part.reached, display: share(part.reached) }] : []),
    { label: t("Meetings", "Rendez-vous"), value: part.booked, display: share(part.booked) },
    { label: t("Won", "Gagnés"), value: part.won, display: share(part.won) },
  ];
  return (
    <Section icon={<UserPlus />} tone="blue" title={t("Leads", "Leads")} line={part.firstCall !== null ? t(`First call after ${wait(part.firstCall, t)}, on average`, `Premier appel après ${wait(part.firstCall, t)}, en moyenne`) : undefined}>
      {part.total === 0 ? (
        <p className={cx(PANE, "py-10 text-center text-[17px] text-ink-2")}>{t("No lead this month.", "Aucun lead ce mois-ci.")}</p>
      ) : (
        <div className="grid gap-4 @min-[60rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className={PANE}>
            <h3 className={TITLE}>{t("Where each one stands", "Où en est chacun")}</h3>
            <LeadsByState counts={part.states} rows={part.rows} open={staff} first={6} />
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <div className={PANE}>
              <h3 className={TITLE}>{t("From lead to client", "Du lead au client")}</h3>
              <BarList color="#338ced" rows={path} />
            </div>
            <div className={cx(PANE, "flex-1")}>
              <h3 className={TITLE}>{t("Arrivals, day by day", "Arrivées, jour par jour")}</h3>
              <Columns labels={labels} values={part.perDay} color="#338ced" height={staff ? 200 : 270} describe={t("Leads per day. Use the arrow keys to read each day.", "Leads par jour. Utilisez les flèches pour lire chaque jour.")} />
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}

function Ads({ part, versus, t }: { part: AdsPart; versus: string; t: T }) {
  const { compact } = numbers(t.lang);
  const costs = part.spend !== null;
  return (
    <Section icon={<Megaphone />} tone="pink" title={t("Meta campaigns", "Campagnes Meta")} line={costs ? t("Spend, leads and clicks as Meta counts them", "Dépenses, leads et clics comptés par Meta") : t("Leads and clicks as Meta counts them", "Leads et clics comptés par Meta")}>
      <div className={cx("grid gap-3", costs ? "grid-cols-2 @min-[52rem]:grid-cols-4" : "@min-[40rem]:grid-cols-3")}>
        {costs && <StatTile icon={<Wallet />} tone="pink" label={t("Spent", "Dépensé")} value={money(part.spend, part.currency, t.lang)} hint={t(`${part.campaigns.length} ${part.campaigns.length === 1 ? "campaign" : "campaigns"}`, `${part.campaigns.length} ${part.campaigns.length <= 1 ? "campagne" : "campagnes"}`)} />}
        <StatTile icon={<UserPlus />} tone="blue" label={t("Leads from ads", "Leads des pubs")} value={String(part.leads)} hint={costs ? t(`${compact(part.clicks)} clicks`, `${compact(part.clicks)} clics`) : undefined} />
        {costs ? (
          <>
            <StatTile icon={<CircleDollarSign />} tone="yellow" label={t("Cost per lead", "Coût par lead")} value={money(part.perLead, part.currency, t.lang)} change={part.perLeadChange} lowerIsBetter versus={versus} />
            <StatTile icon={<CalendarCheck />} tone="aqua" label={t("Cost per meeting", "Coût par rendez-vous")} value={money(part.perMeeting, part.currency, t.lang)} />
          </>
        ) : (
          <>
            <StatTile icon={<Eye />} tone="violet" label={t("Times shown", "Affichages")} value={compact(part.impressions)} />
            <StatTile icon={<ArrowRight />} tone="aqua" label={t("Clicks", "Clics")} value={compact(part.clicks)} />
          </>
        )}
      </div>
      <div className="mt-4 flex flex-col gap-4">
        {part.campaigns.slice(0, 8).map((c) => {
          const cheapest = c.ads.filter((a) => a.perLead !== null && a.leads >= 3).sort((a, b) => a.perLead! - b.perLead!)[0];
          return (
            <div key={c.id} className={PANE}>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
                <h3 className="min-w-0 truncate text-[18px] font-semibold tracking-[-0.015em] text-ink">{c.name}</h3>
                <p className="text-[15px] text-ink-2 tabular-nums">
                  {[t(`${c.leads} leads`, `${c.leads} leads`), c.spend !== null ? money(c.spend, c.currency, t.lang) : null, c.perLead !== null ? t(`${money(c.perLead, c.currency, t.lang)} a lead`, `${money(c.perLead, c.currency, t.lang)} par lead`) : null].filter(Boolean).join(" · ")}
                </p>
              </div>
              <ul className="flex flex-col gap-1.5 @min-[46rem]:hidden">
                {c.ads.slice(0, 20).map((a) => (
                  <Line key={a.id} name={a.name} mark={c.ads.length > 1 && a === cheapest ? <Badge tone="success">{t("Best", "Meilleure")}</Badge> : undefined}>
                    {[`${a.leads} leads`, a.meetings ? t(`${a.meetings} meetings`, `${a.meetings} rendez-vous`) : null, a.spend !== null ? money(a.spend, c.currency, t.lang) : null, a.perLead !== null ? t(`${money(a.perLead, c.currency, t.lang)} a lead`, `${money(a.perLead, c.currency, t.lang)} par lead`) : null].filter(Boolean).join(" · ")}
                  </Line>
                ))}
              </ul>
              <div className="hidden @min-[46rem]:block">
                <NumberTable
                  even
                  head={[{ label: t("Ad", "Pub") }, { label: t("Leads", "Leads") }, { label: t("Meetings", "Rendez-vous") }, ...(costs ? [{ label: t("Spent", "Dépensé") }, { label: t("Per lead", "Par lead") }] : [])]}
                  rows={c.ads.slice(0, 20).map((a) => ({
                    key: a.id,
                    cells: [a.name, String(a.leads), String(a.meetings), ...(costs ? [money(a.spend, c.currency, t.lang), money(a.perLead, c.currency, t.lang)] : [])],
                    mark:
                      c.ads.length > 1 && a === cheapest ? (
                        <Badge tone="success">{t("Best", "Meilleure")}</Badge>
                      ) : a.running === false ? (
                        <Badge tone="neutral">{t("Stopped", "Arrêtée")}</Badge>
                      ) : undefined,
                  }))}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function Pages({ r, at, versus, t }: { r: Report; at: string; versus: string; t: T }) {
  const { compact, full } = numbers(t.lang);
  const cell = (list: Report["headlines"], key: Report["headlines"][number]["key"]) => {
    const h = list.find((x) => x.key === key);
    if (!h || h.value === null) return "–";
    return (
      <span className="inline-flex items-center justify-end gap-2">
        {compact(h.value)}
        {h.gained !== null && h.gained !== 0 ? <span className={h.gained > 0 ? "text-success" : "text-danger"}>{`${h.gained > 0 ? "+" : "−"}${full(Math.abs(h.gained))}`}</span> : <Delta change={h.change} />}
      </span>
    );
  };
  return (
    <Section icon={<ChartLine />} tone="violet" title={t("All your numbers", "Toutes vos statistiques")} line={t("Press a number to see its curve", "Touchez un chiffre pour voir sa courbe")}>
      <div className={cx(PANE, "@container")}>
        <HeadlineBoard headlines={r.headlines} labels={r.labels} versus={versus} table describe={t("Per day over the month. Use the arrow keys to read each day.", "Par jour sur le mois. Utilisez les flèches pour lire chaque jour.")} />
      </div>
      {r.pages.length > 1 && (
        <div className={cx(PANE, "mt-4")}>
          <h3 className={TITLE}>{t("Page by page", "Page par page")}</h3>
          <ul className="flex flex-col gap-1.5 @min-[46rem]:hidden">
            {r.pages.map((p) => (
              <Line key={`${p.kind}:${p.name}`} name={<PageName kind={p.kind} name={p.name} />}>
                {(["views", "interactions", "followers"] as const)
                  .map((key) => {
                    const h = p.headlines.find((x) => x.key === key);
                    return h?.value == null ? null : `${compact(h.value)} ${key === "views" ? t("views", "vues") : key === "interactions" ? "interactions" : t("followers", "abonnés")}`;
                  })
                  .filter(Boolean)
                  .join(" · ")}
              </Line>
            ))}
          </ul>
          <div className="hidden @min-[46rem]:block">
            <NumberTable even head={[{ label: t("Page", "Page") }, { label: t("Views", "Vues") }, { label: t("Interactions", "Interactions") }, { label: t("Followers", "Abonnés") }]} rows={r.pages.map((p) => ({ key: `${p.kind}:${p.name}`, cells: [<PageName key="name" kind={p.kind} name={p.name} />, cell(p.headlines, "views"), cell(p.headlines, "interactions"), cell(p.headlines, "followers")] }))} />
          </div>
        </div>
      )}
      <Link href={`/analytics?for=${at}`} className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-full bg-white/[0.08] px-5 text-[15.5px] font-medium text-ink hover:bg-white/[0.13]">
        {t("Open Analytics", "Ouvrir les statistiques")} <ArrowRight size={16} aria-hidden />
      </Link>
    </Section>
  );
}

const TONES = { fix: "red", try: "accent", keep: "green" } as const;
const ICONS = { fix: <TriangleAlert />, try: <Lightbulb />, keep: <CircleCheck /> };

// Next month: a goal or three with what makes them possible, then what to do, the most useful
// first.
function Next({ r, at, staff, t }: { r: Report; at: string; staff: boolean; t: T }) {
  const cards = goalCards(r, t);
  const lists = [
    { title: t("Leads and ads", "Leads et pubs"), tips: r.leadTips.slice(0, 4).map((x) => ({ id: x.id, group: x.group, title: x.title, proof: null as string | null, action: x.action })), more: staff ? { href: "/crm/ads", label: t("See the ads", "Voir les pubs") } : null },
    { title: t("Reels and pages", "Reels et pages"), tips: r.pageTips.slice(0, 4).map((x) => ({ id: x.id, group: x.group, title: x.title, proof: x.proof, action: x.action })), more: { href: `/analytics?for=${at}&tab=plan`, label: t("See the week's plan", "Voir le plan de la semaine") } },
  ].filter((x) => x.tips.length);
  if (!cards.length && !lists.length) return null;
  return (
    <Section icon={<Flag />} tone="green" title={t(`${capital(nextMonthWord(r, "en"))}: do better`, `${capital(nextMonthWord(r, "fr"))} : faire mieux`)} line={t("Worked out from your own numbers", "Calculé à partir de vos propres chiffres")}>
      {cards.length > 0 && (
        <div className={cx("mb-4 grid gap-3", cards.length > 1 && "@min-[44rem]:grid-cols-2", cards.length > 2 && "@min-[60rem]:grid-cols-3")}>
          {cards.map((g) => (
            <div key={g.id} className={cx(PANE, "flex flex-col")}>
              <p className="flex items-center gap-2 text-[15.5px] font-medium text-ink-2">
                {g.id === "call" ? <Clock3 size={18} aria-hidden /> : g.id === "posts" ? <Clapperboard size={18} aria-hidden /> : <UserPlus size={18} aria-hidden />}
                {t("Goal", "Objectif")} · {g.label}
              </p>
              <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-2 text-[14px] text-muted">
                <p>
                  <span className="block font-display text-[26px] leading-none font-bold tracking-[-0.035em] text-ink-2 tabular-nums">{g.from}</span>
                  <span className="mt-1.5 block">{`${g.unit} ${g.at}`.trim()}</span>
                </p>
                <ArrowRight size={22} strokeWidth={2.4} aria-hidden className="mb-7 shrink-0 text-success" />
                <p>
                  <span className="block font-display text-[42px] leading-none font-bold tracking-[-0.035em] text-ink tabular-nums">{g.to}</span>
                  <span className="mt-1.5 block">{`${g.unit} ${g.next}`.trim()}</span>
                </p>
              </div>
              <p className="mt-3 text-[15.5px] leading-snug text-ink-2">{g.how}</p>
            </div>
          ))}
        </div>
      )}
      <div className={cx("grid gap-4", lists.length > 1 && "@min-[60rem]:grid-cols-2")}>
        {lists.map((list) => (
          <div key={list.title} className={cx(PANE, "flex flex-col")}>
            <h3 className={TITLE}>{list.title}</h3>
            <ol className="flex flex-col gap-2.5">
              {list.tips.map((tip) => (
                <li key={tip.id} className="lg-row flex gap-3.5 rounded-[20px] p-4">
                  <IconChip icon={ICONS[tip.group]} tone={TONES[tip.group]} size={32} />
                  <div className="min-w-0">
                    <p className="text-[16.5px] leading-snug font-semibold text-ink">{tip.title}</p>
                    {tip.proof && <p className="mt-1 text-[14.5px] leading-snug text-muted">{tip.proof}</p>}
                    <p className="mt-1.5 text-[15.5px] leading-snug text-ink-2">{tip.action}</p>
                  </div>
                </li>
              ))}
            </ol>
            {list.more && (
              <Link href={list.more.href} className="mt-4 inline-flex h-11 items-center gap-1.5 self-start rounded-full bg-white/[0.08] px-5 text-[15.5px] font-medium text-ink hover:bg-white/[0.13]">
                {list.more.label} <ArrowRight size={16} aria-hidden />
              </Link>
            )}
          </div>
        ))}
      </div>
    </Section>
  );
}
