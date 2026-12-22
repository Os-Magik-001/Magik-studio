import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, CalendarCheck, Phone, PhoneIncoming, Timer } from "lucide-react";
import { EmptyState, cx } from "@/components/ui";
import { Columns } from "@/components/analytics/charts";
import { Panel, StatTile } from "@/components/analytics/figures";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { crmViewer, sellers } from "@/lib/crm/data";
import { OUTCOMES, REACHED, fullName, type Outcome } from "@/lib/crm/types";
import { l, localeOf } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { CrmShell } from "../shell";
import { CallLog, type CallLine } from "./log";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Calls", "Appels") };
}

// The clock, read once per request.
const nowMs = () => Date.now();

const PERIODS = [
  { key: "today", label: l("Today", "Aujourd'hui"), days: 1 },
  { key: "7", label: l("7 days", "7 jours"), days: 7 },
  { key: "30", label: l("30 days", "30 jours"), days: 30 },
] as const;
// How each result is drawn in a caller's bar: what went well, what needs another try, what ended.
const SHADE: Record<Outcome, string> = { booked: "var(--success)", talked: "var(--accent)", call_back: "var(--warning)", voicemail: "rgba(255,255,255,0.42)", no_answer: "rgba(255,255,255,0.24)", not_interested: "var(--danger)", not_qualified: "rgba(235,98,99,0.55)", wrong_number: "rgba(255,255,255,0.12)" };

// The calls. A seller sees their own, with what the manager said about them. The manager sees
// every caller: how many calls, how they ended, how long they talked, and each call, to comment.
export default async function CallsPage({ searchParams }: { searchParams: Promise<{ period?: string; who?: string }> }) {
  const [{ viewer, db }, query, t] = await Promise.all([crmViewer(), searchParams, getT()]);
  const fr = t.lang === "fr";
  const time = (seconds: number) => (seconds >= 3600 ? `${(seconds / 3600).toLocaleString(localeOf(t.lang), { maximumFractionDigits: 1, minimumFractionDigits: 1 })} h` : seconds >= 60 ? `${Math.round(seconds / 60)} min` : seconds ? `${seconds} s` : "–");
  const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}${fr ? " %" : "%"}` : "–");
  const manager = viewer.role === "admin";
  const period = PERIODS.find((p) => p.key === query.period) ?? PERIODS[1];
  const now = nowMs();
  const since = new Date(now - period.days * 86_400_000).toISOString();
  const people = await sellers(db);
  // A seller only ever sees their own calls; the manager picks a caller, or sees them all.
  const who = manager ? (people.some((p) => p.id === query.who) ? query.who! : null) : viewer.id;
  let request = db.from("lead_calls").select("id, outcome, seconds, notes, called_at, seller_id, lead_id, leads(first_name, last_name, business)").gte("called_at", since).order("called_at", { ascending: false }).limit(1500);
  if (!manager) request = request.eq("seller_id", viewer.id);
  const { data: all } = await request;
  const calls = (all ?? []).filter((c) => !who || c.seller_id === who);
  const { data: comments } = calls.length ? await db.from("lead_call_comments").select("id, call_id, author_id, body, created_at").in("call_id", calls.slice(0, 300).map((c) => c.id)).order("created_at") : { data: [] };
  const name = (id: string | null) => people.find((p) => p.id === id)?.name ?? t("Someone", "Quelqu'un");

  const tally = (rows: typeof calls) => ({
    calls: rows.length,
    reached: rows.filter((c) => REACHED.includes(c.outcome as Outcome)).length,
    booked: rows.filter((c) => c.outcome === "booked").length,
    seconds: rows.reduce((t, c) => t + c.seconds, 0),
    by: Object.fromEntries(OUTCOMES.map((o) => [o.id, rows.filter((c) => c.outcome === o.id).length])) as Record<Outcome, number>,
    last: rows[0]?.called_at ?? null,
  });
  const total = tally(calls);
  const callers = manager
    ? people
        .map((p) => ({ ...p, ...tally((all ?? []).filter((c) => c.seller_id === p.id)) }))
        .filter((p) => p.calls > 0 || p.role === "seller")
        .sort((a, b) => b.calls - a.calls)
    : [];

  // Calls per day over the period (per hour for today), oldest first.
  const buckets = period.days === 1 ? 12 : period.days;
  const span = (period.days * 86_400_000) / buckets;
  const values = Array.from({ length: buckets }, (_, i) => calls.filter((c) => Math.min(buckets - 1, Math.floor((Date.parse(c.called_at) - (now - period.days * 86_400_000)) / span)) === i).length);
  const labels = Array.from({ length: buckets }, (_, i) => {
    // Each bar is named by the day (or the hour) it ends in, so the last one is today.
    const at = new Date(now - (buckets - 1 - i) * span);
    return period.days === 1 ? at.toLocaleTimeString(localeOf(t.lang), { hour: "numeric", timeZone: "America/Toronto" }) : at.toLocaleDateString(localeOf(t.lang), { month: "short", day: "numeric", timeZone: "America/Toronto" });
  });

  const lines: CallLine[] = calls.slice(0, 300).map((c) => ({
    id: c.id,
    leadId: c.lead_id,
    contact: c.leads ? fullName(c.leads) : t("A contact", "Un contact"),
    business: c.leads?.business ?? null,
    caller: name(c.seller_id),
    outcome: c.outcome,
    seconds: c.seconds,
    notes: c.notes,
    at: c.called_at,
    canComment: manager || c.seller_id === viewer.id,
    comments: (comments ?? []).filter((m) => m.call_id === c.id).map((m) => ({ id: m.id, author: name(m.author_id), mine: m.author_id === viewer.id, body: m.body, at: m.created_at })),
  }));
  const link = (changes: { period?: string; who?: string | null }) => {
    const next = new URLSearchParams();
    const p = changes.period ?? period.key;
    const w = changes.who === undefined ? who : changes.who;
    if (p !== "7") next.set("period", p);
    if (manager && w) next.set("who", w);
    const text = next.toString();
    return text ? `/crm/calls?${text}` : "/crm/calls";
  };

  return (
    <WindowPage>
      <CrmShell active="calls">
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-white/[0.07] p-[3px]">
            {PERIODS.map((p) => (
              <Link key={p.key} href={link({ period: p.key })} aria-current={p.key === period.key ? "true" : undefined} className={cx("flex h-[28px] items-center rounded-full px-3.5 text-[12.5px] font-medium", p.key === period.key ? "bg-white/[0.16] text-ink" : "text-muted hover:text-ink")}>
                {t(p.label)}
              </Link>
            ))}
          </div>
          {manager && who && (
            <Link href={link({ who: null })} className="inline-flex h-8 items-center rounded-full bg-accent-soft px-3.5 text-[13px] font-medium text-accent">
              {name(who)} · {t("show everyone", "voir tout le monde")}
            </Link>
          )}
        </div>

        {manager && !who && (
          <section className="mb-6" aria-labelledby="callers-title">
            <h2 id="callers-title" className="mb-3 text-[17px] font-semibold text-ink">
              {t("Your callers", "Vos vendeurs")}
            </h2>
            <ul className="grid gap-3 @min-[52rem]:grid-cols-2 @min-[80rem]:grid-cols-3">
              {callers.map((p) => (
                <li key={p.id}>
                  <Link href={link({ who: p.id })} className="frost flex flex-col gap-3 rounded-[18px] p-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[15px] font-semibold text-ink">{p.name}</span>
                      <span className="shrink-0 text-[12px] text-muted">{p.last ? <LocalDate value={p.last} preset="short" /> : t("No call yet", "Aucun appel")}</span>
                    </div>
                    <dl className="grid grid-cols-4 gap-2 text-center">
                      {[
                        [t("Calls", "Appels"), String(p.calls)],
                        [t("Reached", "Joints"), pct(p.reached, p.calls)],
                        [t("Meetings", "Rendez-vous"), String(p.booked)],
                        [t("Talk time", "Temps parlé"), time(p.seconds)],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <dd className="text-[19px] leading-none font-semibold text-ink tabular-nums">{value}</dd>
                          <dt className="mt-1 text-[11.5px] text-muted">{label}</dt>
                        </div>
                      ))}
                    </dl>
                    {p.calls > 0 && (
                      <>
                        <span className="flex h-[7px] gap-[2px] overflow-hidden rounded-full" role="img" aria-label={OUTCOMES.filter((o) => p.by[o.id]).map((o) => `${t(o.name)} ${p.by[o.id]}`).join(", ")}>
                          {OUTCOMES.filter((o) => p.by[o.id]).map((o) => (
                            <span key={o.id} className="h-full rounded-full" style={{ width: `${(p.by[o.id] / p.calls) * 100}%`, background: SHADE[o.id] }} />
                          ))}
                        </span>
                        <span className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-ink-2">
                          {OUTCOMES.filter((o) => p.by[o.id]).map((o) => (
                            <span key={o.id} className="inline-flex items-center gap-1.5">
                              <span aria-hidden className="h-[7px] w-[7px] rounded-[2px]" style={{ background: SHADE[o.id] }} />
                              {t(o.name)} {p.by[o.id]}
                            </span>
                          ))}
                        </span>
                      </>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="grid grid-cols-2 gap-3 @min-[52rem]:grid-cols-4">
          <StatTile icon={<Phone />} tone="blue" label={t("Calls", "Appels")} value={String(total.calls)} hint={who || !manager ? name(who ?? viewer.id) : t("The whole team", "Toute l'équipe")} />
          <StatTile icon={<PhoneIncoming />} tone="aqua" label={t("Reached", "Joints")} value={pct(total.reached, total.calls)} hint={t(`${total.reached} picked up`, `${total.reached} ${total.reached <= 1 ? "a répondu" : "ont répondu"}`)} />
          <StatTile icon={<CalendarCheck />} tone="violet" label={t("Meetings booked", "Rendez-vous fixés")} value={String(total.booked)} hint={total.calls ? t(`${pct(total.booked, total.calls)} of calls`, `${pct(total.booked, total.calls)} des appels`) : undefined} />
          <StatTile icon={<Timer />} tone="orange" label={t("Talk time", "Temps parlé")} value={time(total.seconds)} hint={total.calls ? t(`${time(Math.round(total.seconds / total.calls))} a call`, `${time(Math.round(total.seconds / total.calls))} par appel`) : undefined} />
        </div>

        {total.calls > 0 && (
          <Panel icon={<BarChart3 />} tone="blue" title={period.days === 1 ? t("Calls by hour", "Appels par heure") : t("Calls by day", "Appels par jour")} className="mt-5">
            <Columns labels={labels} values={values} height={170} describe={period.days === 1 ? t("Calls by hour today", "Appels par heure aujourd'hui") : t(`Calls by day over ${period.days} days`, `Appels par jour sur ${period.days} jours`)} />
          </Panel>
        )}

        <h2 className="mt-7 mb-3 text-[17px] font-semibold text-ink">{t("Call log", "Journal des appels")}</h2>
        {lines.length ? <CallLog lines={lines} manager={manager} /> : <EmptyState title={t("No calls in this period", "Aucun appel sur cette période")}>{manager ? t("Your sellers' calls show up here, with how each one ended.", "Les appels de vos vendeurs s'affichent ici, avec leur résultat.") : t("Open Today and make the first one.", "Ouvrez Aujourd'hui et faites le premier.")}</EmptyState>}
      </CrmShell>
    </WindowPage>
  );
}
