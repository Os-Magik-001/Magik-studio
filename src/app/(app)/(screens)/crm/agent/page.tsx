import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, CircleStop, Hand, MessageCircleReply, MoonStar, PhoneCall } from "lucide-react";
import { LocalDate } from "@/components/local-date";
import { IconChip } from "@/components/analytics/figures";
import { WindowPage } from "@/components/desktop/window-page";
import { getBrand } from "@/lib/brand-server";
import { crmViewer } from "@/lib/crm/data";
import { STEPS, WHY, plainText } from "@/lib/crm/text-agent";
import { readTextAgent, type AgentLead } from "@/lib/crm/text-agent-run";
import { getT } from "@/lib/i18n-server";
import { siteOrigin } from "@/lib/invites";
import { isReady, phoneLine } from "@/lib/phone/line";
import { CrmShell } from "../shell";
import { AgentPower, OfferForm, StopLead } from "./tools";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Text agent", "Agent de textos") };
}

// The agent that texts new leads on its own: its switch, what it sends and when, what makes it
// stop, and who it is writing to.
export default async function TextAgentPage() {
  const [{ viewer, db }, t, brand, origin] = await Promise.all([crmViewer(), getT(), getBrand(), siteOrigin()]);
  const manager = viewer.role === "admin";
  const [agent, line, { data: calendars }] = await Promise.all([readTextAgent(db), phoneLine(viewer.agencyId), db.from("seller_calendars").select("profile_id, slug").eq("active", true)]);
  // The agent gives the link of the lead's own seller, or a teammate's: here, the viewer's first.
  const calendar = calendars?.find((c) => c.profile_id === viewer.id) ?? calendars?.[0];
  const block = !isReady(line) ? "no_line" : line.trial ? "trial" : null;
  const link = agent.link && calendar ? `${origin.replace(/^https?:\/\//, "")}/book/${calendar.slug}` : null;
  const example = (step: number) => plainText({ step, tongue: t.lang, firstName: "Julie", business: brand.studio, source: "meta", offer: null, answers: [], link });
  const stops = [
    { icon: <MessageCircleReply />, tone: "green", text: t("They reply", "La personne répond") },
    { icon: <CircleStop />, tone: "red", text: t("They write STOP", "Elle écrit STOP") },
    { icon: <PhoneCall />, tone: "blue", text: t("Your team talks to them", "Votre équipe lui parle") },
  ] as const;
  const counts = [
    { n: agent.followed, label: t("Leads", "Leads") },
    { n: agent.texts, label: t("Texts", "Textos") },
    { n: agent.replied, label: t("Replies", "Réponses") },
  ];

  return (
    <WindowPage>
      <CrmShell active="agent">
        <div className="mx-auto flex w-full max-w-[980px] flex-col gap-4">
          <AgentPower on={agent.active} block={block} manager={manager} number={line?.number ?? null} />

          {(agent.followed > 0 || agent.upcoming.length > 0) && (
            <ul className="grid grid-cols-3 gap-3">
              {counts.map((c) => (
                <li key={c.label} className="lg min-w-0 rounded-[24px] px-5 py-4">
                  <p className="font-display text-[34px] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums">{c.n}</p>
                  <p className="mt-2 truncate text-[15px] text-ink-2">{c.label}</p>
                </li>
              ))}
            </ul>
          )}

          <div className="grid gap-4 @min-[58rem]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <section className="lg crm-pane" aria-labelledby="sends">
              <h2 id="sends" className="crm-h2">
                {t("What it sends", "Ce qu'il envoie")}
              </h2>
              <p className="mt-1 text-[15px] text-muted">{t("An example. It adapts each text to the lead's answers.", "Un exemple. Il adapte chaque texto aux réponses du lead.")}</p>
              <ol className="mt-4 flex flex-col gap-4">
                {STEPS.map((s, i) => (
                  <li key={i}>
                    <p className="px-1 text-[15px] font-semibold text-ink-2">{t(s.when)}</p>
                    <p className="mt-1.5 max-w-[440px] rounded-[20px] rounded-bl-[6px] bg-white/[0.09] px-4 py-2.5 text-[16.5px] leading-snug [overflow-wrap:anywhere] text-ink shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)]">{example(i)}</p>
                  </li>
                ))}
              </ol>
            </section>
            <div className="flex min-w-0 flex-col gap-4">
              <section className="lg crm-pane" aria-labelledby="stops">
                <h2 id="stops" className="crm-h2">
                  {t("It stops when", "Il s'arrête quand")}
                </h2>
                <ul className="mt-4 flex flex-col gap-3">
                  {stops.map((s) => (
                    <li key={s.text} className="flex items-center gap-3.5 text-[17px] text-ink">
                      <IconChip icon={s.icon} tone={s.tone} size={36} /> {s.text}
                    </li>
                  ))}
                </ul>
                <ul className="mt-5 flex flex-col gap-2.5 border-t border-white/[0.09] pt-4 text-[15px] leading-snug text-ink-2">
                  <li className="flex items-start gap-2.5">
                    <Hand size={18} className="shrink-0 text-accent" aria-hidden /> {t("Replies are yours: it never answers them.", "Les réponses sont à vous : il n'y répond jamais.")}
                  </li>
                  <li className="flex items-start gap-2.5">
                    <MoonStar size={18} className="shrink-0 text-accent" aria-hidden /> {t("Never at night.", "Jamais la nuit.")}
                  </li>
                </ul>
              </section>
              {manager && (
                <section className="lg crm-pane" aria-labelledby="offer">
                  <h2 id="offer" className="crm-h2">
                    {t("What you offer", "Ce que vous offrez")}
                  </h2>
                  <OfferForm offer={agent.offer} link={agent.link} hasLink={!!calendar} />
                </section>
              )}
            </div>
          </div>

          <People title={t("Next texts", "Prochains textos")} rows={agent.upcoming} t={t} />
          <People title={t("Finished", "Terminés")} rows={agent.past} t={t} />
        </div>
      </CrmShell>
    </WindowPage>
  );
}

function People({ title, rows, t }: { title: string; rows: AgentLead[]; t: Awaited<ReturnType<typeof getT>> }) {
  if (!rows.length) return null;
  return (
    <section aria-label={title}>
      <h2 className="crm-h2 mt-2 mb-3 px-2">{title}</h2>
      <ul className="lg crm-group">
        {rows.map((r) => (
          <li key={r.id} className="relative">
            <div className="crm-line">
              <span className="crm-line-in">
                <Link href={`/crm/contacts/${r.id}#textos`} className="min-w-0 flex-1 after:absolute after:inset-0">
                  <span className="block truncate text-[18px] font-semibold text-ink">{r.name}</span>
                  <span className="block truncate text-[15px] text-ink-2">{r.status === "on" ? t(STEPS[Math.min(r.step, STEPS.length - 1)].label) : r.why ? t(WHY[r.why]) : t("Every text sent", "Tous les textos envoyés")}</span>
                </Link>
                <span className="shrink-0 text-[15px] text-muted">
                  <LocalDate value={r.nextAt ?? r.at} preset="short" />
                </span>
                {r.status === "on" ? (
                  <span className="relative z-10">
                    <StopLead id={r.id} />
                  </span>
                ) : (
                  <ChevronRight size={20} className="shrink-0 text-muted/70" aria-hidden />
                )}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
