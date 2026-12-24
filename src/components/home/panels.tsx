"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarClock, Check, CircleCheck, CreditCard, FileText, Handshake, Hourglass, Plus, Receipt, UserRound, Users, Wallet } from "lucide-react";
import type { ActivityRow, InvoiceRow, Kpi, OnboardingRow, Overview, PhaseCount, TodayItem, VideoRow } from "@/lib/home";
import type { CardView } from "@/lib/pay/cards";
import { cardName } from "@/lib/pay/shape";
import { cx } from "@/components/ui";
import { formatCalendarDate } from "@/lib/dates";
import { Ago, TodayTime } from "@/components/home/time";
import { PanelLights } from "@/components/home/widget";
import { friendlyError } from "@/lib/errors";
import { useT } from "@/components/i18n";
import { Columns } from "@/components/analytics/charts";
import { Delta, IconChip } from "@/components/analytics/figures";
import { PHASE_COLOR } from "@/lib/pipeline";
import type { Tone } from "@/lib/analytics/tones";

// Home's panels: glass windows like the apps', each a summary that opens its app.

export function Panel({
  id,
  href,
  title,
  icon,
  action,
  children,
  className,
}: {
  // The widget's name for hiding and folding it, and the app its green light opens.
  id: string;
  href?: string;
  title: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx("home-panel material-window flex min-h-0 flex-col overflow-hidden rounded-[24px]", className)}>
      <header className="flex h-[48px] shrink-0 items-center gap-3 border-b border-white/[0.06] px-4">
        <PanelLights id={id} href={href} title={title} />
        <h2 className="flex min-w-0 flex-1 items-center gap-2 text-[15px] font-semibold text-ink">
          {icon}
          <span className="truncate">{title}</span>
        </h2>
        {action}
      </header>
      <div className="home-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </section>
  );
}

function SeeAll({ href, label }: { href: string; label?: string }) {
  const t = useT();
  return (
    <Link href={href} className="shrink-0 text-[12.5px] font-medium text-accent hover:underline">
      {label ?? t("See all", "Tout voir")}
    </Link>
  );
}

// ------------------------------------------------------------------ Today

export function TodayPanel({ items, href }: { items: TodayItem[]; href: string }) {
  const t = useT();
  return (
    <Panel id="today" href={href} title={t("Today", "Aujourd'hui")} action={<SeeAll href={href} />} className="h-full">
      {items.length === 0 ? (
        <p className="px-5 py-6 text-[13.5px] text-muted">{t("Nothing scheduled this week. Enjoy the calm.", "Rien de prévu cette semaine. Profitez du calme.")}</p>
      ) : (
        <ol className="relative px-4 py-3">
          <span aria-hidden className="absolute top-6 bottom-6 left-[88px] w-px bg-white/10" />
          {items.map((it, i) => (
            <li key={i}>
              <Link href={it.href} className="group grid grid-cols-[64px_16px_1fr] items-start gap-2 rounded-[12px] px-1 py-2 hover:bg-white/[0.05]">
                <span className="pt-0.5 text-right text-[12px] text-muted tabular-nums">
                  <TodayTime at={it.at} allDay={it.allDay} />
                </span>
                <span className="flex justify-center pt-1.5">
                  <span
                    className={cx(
                      "relative z-10 h-[9px] w-[9px] rounded-full ring-[3px] ring-[rgba(26,26,29,0.9)]",
                      it.tone === "accent" ? "bg-accent" : it.tone === "danger" ? "bg-danger" : it.tone === "info" ? "bg-info" : "bg-white/50",
                    )}
                  />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13.5px] font-medium text-ink group-hover:text-white">{it.title}</span>
                  <span className="block truncate text-[12px] text-muted">{it.detail}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

// ------------------------------------------------------------------ Overview

const KPI: Record<Kpi["icon"], { icon: ReactNode; tone: Tone }> = {
  clients: { icon: <Users />, tone: "blue" },
  delivered: { icon: <CircleCheck />, tone: "green" },
  team: { icon: <UserRound />, tone: "violet" },
  welcome: { icon: <Handshake />, tone: "accent" },
  waiting: { icon: <Hourglass />, tone: "orange" },
  money: { icon: <Wallet />, tone: "aqua" },
};

// The studio at a glance: the money (or the deliveries) of the last eight weeks, the videos in
// production by phase, and a few counts.
export function OverviewPanel({ data, href }: { data: Overview; href?: string }) {
  const t = useT();
  return (
    <Panel id="overview" href={href} title={data.title} className="h-full">
      <div className="@container flex min-h-full flex-col gap-4 px-4 pt-4">
        <div>
          <p className="px-1 text-[13px] text-muted">{data.label}</p>
          <div className="mt-1 mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 px-1">
            <span className="font-display text-[38px] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums">{data.value}</span>
            {data.delta !== null && (
              <span title={t("Against the same days last month", "Par rapport aux mêmes jours du mois dernier")}>
                <Delta change={data.delta / 100} />
              </span>
            )}
          </div>
          <Columns
            labels={data.chart.map((p) => p.label)}
            values={data.chart.map((p) => p.value)}
            notes={data.chart.map(() => (data.money ? t("Invoiced that week", "Facturé cette semaine-là") : t("Delivered that week", "Livrées cette semaine-là")))}
            unit={data.money ? "money" : "number"}
            height={150}
            describe={t("The last 8 weeks. Use the arrow keys to read each week.", "Les 8 dernières semaines. Utilisez les flèches pour lire chaque semaine.")}
          />
        </div>
        {data.phases && <PhaseRing phases={data.phases} />}
        {data.kpis.length > 0 && (
          <div className={cx("mt-auto grid gap-2", data.kpis.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
            {data.kpis.map((k) => (
              <Link key={k.label} href={k.href} className="lg-row min-w-0 rounded-[18px] p-3 transition-colors hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-accent">
                <span className="flex items-center gap-2">
                  <IconChip icon={KPI[k.icon].icon} tone={KPI[k.icon].tone} size={24} />
                  <span className="truncate font-display text-[21px] leading-none font-semibold tracking-[-0.02em] text-ink tabular-nums">{k.value}</span>
                </span>
                <span className="mt-2 line-clamp-2 text-[12px] leading-tight text-muted">{k.label}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}

// The videos in production as a ring, a part per phase, with each phase's own number beside it.
function PhaseRing({ phases }: { phases: PhaseCount[] }) {
  const t = useT();
  const total = phases.reduce((n, p) => n + p.count, 0);
  const parts = phases.filter((p) => p.count > 0);
  const r = 46;
  const around = 2 * Math.PI * r;
  // A gap between the parts, on top of the width of their round ends.
  const gap = parts.length > 1 ? 5 : 0;
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((n, p) => n + p.count, 0));
  return (
    <div className="lg-row flex items-center gap-5 rounded-[22px] p-4">
      <Link href="/pipeline" aria-label={t(`${total} videos in production`, `${total} vidéos en production`)} className="relative h-[116px] w-[116px] shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-accent">
        <svg viewBox="0 0 116 116" className="h-full w-full -rotate-90" aria-hidden>
          <circle cx="58" cy="58" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="11" />
          {parts.map((p, i) => (
            <circle key={p.key} cx="58" cy="58" r={r} fill="none" stroke={PHASE_COLOR[p.key]} strokeWidth="11" strokeDasharray={`${Math.max(1, (p.count / total) * around - gap)} ${around}`} strokeDashoffset={-((starts[i] / total) * around + gap / 2)} />
          ))}
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[32px] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums">{total}</span>
          <span className="mt-1 text-[11px] leading-none text-muted">{t("in progress", "en cours")}</span>
        </span>
      </Link>
      <ul className="min-w-0 flex-1">
        {phases.map((p) => (
          <li key={p.key} className="flex items-center gap-2.5 py-[5px] text-[13.5px]">
            <span aria-hidden className="h-[10px] w-[10px] shrink-0 rounded-[3.5px]" style={{ background: PHASE_COLOR[p.key], opacity: p.count ? 1 : 0.35 }} />
            <span className={cx("min-w-0 flex-1 truncate", p.count ? "text-ink-2" : "text-muted")}>{p.label}</span>
            <span className={cx("font-semibold tabular-nums", p.count ? "text-ink" : "text-muted")}>{p.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------------ Production

const STATUS_TONE: Record<string, string> = {
  script: "bg-white/10 text-ink-2",
  shoot: "bg-[#ff9f0a]/15 text-[#ffb547]",
  footage_in: "bg-[#ff9f0a]/15 text-[#ffb547]",
  editing: "bg-accent-soft text-accent",
  editor_check: "bg-accent-soft text-accent",
  client_review: "bg-info-soft text-[#64b5ff]",
  approved: "bg-success-soft text-success",
  delivered: "bg-success-soft text-success",
};

export function VideoList({ rows, empty }: { rows: VideoRow[]; empty: string }) {
  if (!rows.length) return <p className="px-5 py-6 text-[13.5px] text-muted">{empty}</p>;
  return (
    <ul className="flex flex-col gap-1 p-2.5">
      {rows.map((v) => (
        <li key={v.id}>
          <Link href={v.href} className="group flex items-center gap-3 rounded-[14px] px-2.5 py-2.5 hover:bg-white/[0.05]">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium text-ink">{v.title}</p>
              <p className="truncate text-[12px] text-muted">{v.client}</p>
            </div>
            <div className="flex w-[132px] shrink-0 flex-col items-end gap-1.5">
              <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-semibold", STATUS_TONE[v.status] ?? "bg-white/10 text-ink-2")}>{v.statusLabel}</span>
              <span className="flex w-full items-center gap-2">
                <span className="h-[5px] flex-1 overflow-hidden rounded-full bg-white/10">
                  <span className="block h-full rounded-full bg-gradient-to-r from-[var(--accent-deep)] to-accent" style={{ width: `${v.progress}%` }} />
                </span>
                <span className="w-8 text-right text-[11px] text-muted tabular-nums">{v.progress}%</span>
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ProductionPanel({ rows, deadlines, href }: { rows: VideoRow[]; deadlines: VideoRow[]; href: string }) {
  const t = useT();
  return (
    <Panel id="production" href={href} title={t("Production", "Production")} action={<SeeAll href={href} />}>
      <VideoList rows={rows} empty={t("No video in production right now.", "Aucune vidéo en production pour le moment.")} />
      {deadlines.length > 0 && (
        <div className="border-t border-white/[0.06] px-4 pt-3 pb-3">
          <p className="mb-1.5 text-[12px] font-semibold tracking-wide text-muted uppercase">{t("Upcoming deadlines", "Échéances à venir")}</p>
          <ul>
            {deadlines.map((d) => (
              <li key={d.id}>
                <Link href={d.href} className="flex items-center gap-3 rounded-[10px] px-1 py-1.5 text-[13px] hover:bg-white/[0.05]">
                  <CalendarClock size={14} className="shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-ink-2">
                    {d.title} <span className="text-muted">· {d.client}</span>
                  </span>
                  <span className="shrink-0 text-[12px] text-muted">{d.due ? formatCalendarDate(d.due, "dayMonth", t.lang) : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

// ------------------------------------------------------------------ Onboarding

export function OnboardingPanel({ rows, open, waiting }: { rows: OnboardingRow[]; open: number; waiting: number }) {
  const t = useT();
  return (
    <Panel
      id="onboarding"
      href="/onboarding"
      title={t("Onboarding", "Accueil client")}
      action={
        <Link href="/onboarding/new" className="flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-[12.5px] font-semibold text-black hover:brightness-105">
          <Plus size={14} aria-hidden /> {t("New client", "Nouveau client")}
        </Link>
      }
    >
      <div className="grid grid-cols-2 gap-2 px-4 pt-4">
        <Stat value={open} label={t("In progress", "En cours")} tone="accent" />
        <Stat value={waiting} label={t("Waiting on clients", "En attente des clients")} />
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-5 text-[13.5px] text-muted">{t("No client in onboarding. Start one with New client.", "Aucun client en cours. Commencez avec Nouveau client.")}</p>
      ) : (
        <ul className="flex flex-col gap-1 p-2.5">
          {rows.map((o) => (
            <li key={o.id}>
              <Link href={o.href} className="flex items-center gap-3 rounded-[14px] px-2.5 py-2.5 hover:bg-white/[0.05]">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium text-ink">{o.name}</p>
                  <p className="truncate text-[12px] text-muted">{o.waiting === "seller" ? t(`Your turn: ${o.label}`, `À vous : ${o.label}`) : t(`The client: ${o.label}`, `Le client : ${o.label}`)}</p>
                </div>
                <div className="flex w-[110px] shrink-0 flex-col items-end gap-1.5">
                  <span className="text-[11px] text-muted tabular-nums">{t(`${o.done} of 10`, `${o.done} sur 10`)}</span>
                  <span className="h-[5px] w-full overflow-hidden rounded-full bg-white/10">
                    <span className={cx("block h-full rounded-full", o.waiting === "seller" ? "bg-accent" : "bg-success")} style={{ width: `${o.done * 10}%` }} />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Stat({ value, label, tone }: { value: number | string; label: string; tone?: "accent" }) {
  return (
    <div className="rounded-[14px] bg-white/[0.05] px-3.5 py-2.5 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
      <span className={cx("block font-display text-[22px] leading-none font-bold tabular-nums", tone === "accent" ? "text-accent" : "text-ink")}>{value}</span>
      <span className="mt-1 block truncate text-[12px] text-muted">{label}</span>
    </div>
  );
}

// ------------------------------------------------------------------ Invoices

const money = (cents: number, currency: string, lang: "en" | "fr" = "en") => new Intl.NumberFormat(lang === "fr" ? "fr-CA" : "en-CA", { style: "currency", currency }).format(cents / 100);

export function InvoicesPanel({ rows, outstanding, currency }: { rows: InvoiceRow[]; outstanding: number; currency: string }) {
  const t = useT();
  return (
    <Panel id="invoices" href="/onboarding/invoices" title={t("Invoices", "Factures")} action={<SeeAll href="/onboarding/invoices" />}>
      <div className="px-5 pt-4">
        <p className="text-[12.5px] text-muted">{t("Outstanding", "À recevoir")}</p>
        <p className="mt-1 font-display text-[30px] leading-none font-bold text-ink tabular-nums">{money(outstanding, currency, t.lang)}</p>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-5 text-[13.5px] text-muted">{t("Everything is paid.", "Tout est payé.")}</p>
      ) : (
        <ul className="flex flex-col gap-1 p-2.5">
          {rows.map((i) => (
            <li key={i.id}>
              <a href={`/invoices/${i.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-[14px] px-2.5 py-2 hover:bg-white/[0.05]">
                <Receipt size={16} className="shrink-0 text-muted" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium text-ink">{i.client}</span>
                  <span className="block truncate text-[12px] text-muted">
                    {i.number}
                    {i.due && ` · ${t("due", "échéance")} ${formatCalendarDate(i.due, "dayMonth", t.lang)}`}
                  </span>
                </span>
                <span className="text-[13.5px] font-semibold text-ink tabular-nums">{money(i.total, i.currency, t.lang)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ------------------------------------------------------------------ Activity

export function ActivityPanel({ rows }: { rows: ActivityRow[] }) {
  const t = useT();
  return (
    <Panel id="activity" href="/notifications" title={t("Recent activity", "Activité récente")} action={<SeeAll href="/notifications" />}>
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-[13.5px] text-muted">{t("You're all caught up.", "Vous êtes à jour.")}</p>
      ) : (
        <ul className="flex flex-col p-2.5">
          {rows.map((n) => {
            const inner = (
              <>
                <span className={cx("mt-[7px] h-[7px] w-[7px] shrink-0 rounded-full", n.unread ? "bg-accent" : "bg-white/15")} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium text-ink">{n.title}</span>
                  {n.body && <span className="block truncate text-[12px] text-muted">{friendlyError(n.body, t.lang)}</span>}
                </span>
                <span className="shrink-0 pt-0.5 text-[11.5px] text-muted">
                  <Ago at={n.at} />
                </span>
              </>
            );
            return (
              <li key={n.id}>
                {n.href ? (
                  <Link href={n.href} className="flex gap-2.5 rounded-[12px] px-2.5 py-2 hover:bg-white/[0.05]">
                    {inner}
                  </Link>
                ) : (
                  <div className="flex gap-2.5 px-2.5 py-2">{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

// ------------------------------------------------------------------ for clients

export function ClientBrandPanel({ logo, colors }: { logo: string | null; colors: string[]; fonts?: string[] }) {
  const t = useT();
  return (
    <Panel id="brand" href="/brand" title={t("Your brand", "Votre marque")} action={<SeeAll href="/brand" label={t("Open", "Ouvrir")} />}>
      <div className="flex flex-col gap-4 p-5">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt={t("Your logo", "Votre logo")} className="h-32 w-full rounded-[16px] bg-white object-contain p-5" />
        ) : (
          <p className="text-[13.5px] text-muted">{t("No logo yet.", "Pas encore de logo.")}</p>
        )}
        {colors.length > 0 && (
          <div className="flex gap-2">
            {colors.map((c) => (
              <span key={c} title={c} className="h-8 w-8 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.25)]" style={{ background: c }} />
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}

export function ClientDocumentsPanel({ invoice, contract, card }: { invoice: InvoiceRow | null; contract: { name: string; signed: boolean } | null; card: CardView | null | undefined }) {
  const t = useT();
  return (
    <Panel id="documents" href="/account/documents" title={t("Documents", "Documents")} action={<SeeAll href="/account/documents" label={t("Open", "Ouvrir")} />}>
      <ul className="flex flex-col gap-1 p-2.5">
        {card !== undefined && (
          <li>
            <Link href="/account/documents" className="flex items-center gap-3 rounded-[14px] px-2.5 py-2.5 hover:bg-white/[0.05]">
              <CreditCard size={18} className={cx("shrink-0", card ? "text-muted" : "text-accent")} aria-hidden />
              <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-ink">{card ? cardName(card, t.lang) : t("Add your card", "Ajoutez votre carte")}</span>
              {card?.age === "expired" && <span className="text-[12px] font-semibold text-danger">{t("Expired", "Expirée")}</span>}
            </Link>
          </li>
        )}
        <li>
          {invoice ? (
            <a href={`/invoices/${invoice.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-[14px] px-2.5 py-2.5 hover:bg-white/[0.05]">
              <Receipt size={18} className="shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-medium text-ink">{t("Invoice", "Facture")} {invoice.number}</span>
                <span className="block text-[12px] text-muted">
                  {invoice.status === "paid" ? t("Paid", "Payée") : invoice.due ? t(`To pay by ${formatCalendarDate(invoice.due, "date", "en")}`, `À payer d'ici le ${formatCalendarDate(invoice.due, "date", "fr")}`) : t("To pay", "À payer")}
                </span>
              </span>
              <span className="text-[14px] font-semibold text-ink tabular-nums">{money(invoice.total, invoice.currency, t.lang)}</span>
            </a>
          ) : (
            <p className="px-2.5 py-2.5 text-[13.5px] text-muted">{t("No invoice yet.", "Pas encore de facture.")}</p>
          )}
        </li>
        {contract && (
          <li className="flex items-center gap-3 rounded-[14px] px-2.5 py-2.5">
            <FileText size={18} className="shrink-0 text-muted" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-ink">{contract.name}</span>
            <span className={cx("flex items-center gap-1 text-[12px] font-semibold", contract.signed ? "text-success" : "text-warning")}>
              {contract.signed && <Check size={13} strokeWidth={3} aria-hidden />}
              {contract.signed ? t("Signed", "Signé") : t("To sign", "À signer")}
            </span>
          </li>
        )}
      </ul>
    </Panel>
  );
}

