import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, AtSign, Mail, Phone, PhoneCall } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LEAD_STATUS, QUESTIONS, TIER_LABEL, buildMap, earlierAnswers, optionLabel, readAnswers, scoreLead, type Tier } from "@/lib/lead-quiz";
import { Badge, Card, CardHeader, LinkButton, PageHeader, cx } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { DeleteButton } from "@/components/delete-button";
import { WindowPage } from "@/components/desktop/window-page";
import { deleteLead } from "@/app/actions/leads";
import { LeadFollowUp } from "../tools";
import { originOf } from "@/lib/crm/origin";
import { e164, readable } from "@/lib/phone/number";
import { getT } from "@/lib/i18n-server";
import { l, type L } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Lead", "Prospect") };
}

const TIER_TONE: Record<Tier, "success" | "warning" | "neutral"> = { qualified: "success", possible: "warning", not_yet: "neutral" };
const CALL_TIME: Record<string, L> = { morning: l("In the morning", "Le matin"), afternoon: l("In the afternoon", "L'après-midi"), evening: l("In the evening", "Le soir") };
// Where they came from, as French says it: "d'Instagram", "de Google".
const cameFrom = (source: string) => {
  const name = SOURCE[source.toLowerCase()] ?? source;
  return `en provenance ${/^[aeiouyhàâéèêëîïôû]/i.test(name) ? "d'" : "de "}${name}`;
};
const SOURCE: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", google: "Google", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// One lead: where the business stands (its level, its brake, its five engines), why it scored
// what it did, what the person answered, the moves they were shown, and where sales stand.
export default async function LeadPage({ params }: { params: Promise<{ leadId: string }> }) {
  const t = await getT();
  const viewer = await requireRole("admin", "seller");
  const { leadId } = await params;
  if (!UUID.test(leadId)) notFound();
  const supabase = await createClient();
  const { data: lead } = await supabase
    .from("leads")
    .select("id, first_name, business, email, phone, instagram, locale, answers, score, tier, reasons, wants_call, call_time, source, status, notes, client_id, created_at, pack:packs(name)")
    .eq("id", leadId)
    .maybeSingle();
  if (!lead) notFound();
  const tier = lead.tier as Tier;
  const answers = readAnswers(lead.answers);
  const map = answers ? buildMap(answers, t.lang) : null;
  // The reasons are kept in English; in French they are said again from the answers.
  let reasons = lead.reasons;
  if (answers && t.lang === "fr") {
    const { data: packs } = await supabase.from("packs").select("id, name, price_cents, billing").eq("active", true);
    reasons = scoreLead(answers, (packs ?? []).map((p) => ({ id: p.id, name: p.name, priceCents: p.price_cents, monthly: p.billing === "monthly" }))).reasons.map((r) => r.fr);
  }
  // Someone from an ad, a text or a booking never took the quiz: no score, no answers to show.
  const fromQuiz = !!lead.answers && typeof lead.answers === "object" && Object.keys(lead.answers).length > 0;
  const contact = "inline-flex h-9 items-center gap-2 rounded-full bg-white/[0.08] px-4 text-[13.5px] font-medium text-ink hover:bg-white/[0.13]";

  return (
    <WindowPage>
      <PageHeader
        eyebrow={<Link href="/sales">{t("Sales", "Ventes")}</Link>}
        title={lead.business}
        description={
          !fromQuiz ? (
            <>
              {t(originOf({ source: lead.source, fromQuiz }, null).name)} · <LocalDate value={lead.created_at} preset="short" />
            </>
          ) : (
            <>
              {lead.first_name} {t("finished the quiz", "a terminé le questionnaire le")} <LocalDate value={lead.created_at} preset="short" />
              {lead.source ? t(`, coming from ${SOURCE[lead.source.toLowerCase()] ?? lead.source}`, `, ${cameFrom(lead.source)}`) : ""}
              {t(`, in ${lead.locale === "fr" ? "French" : "English"}.`, `, en ${lead.locale === "fr" ? "français" : "anglais"}.`)}
            </>
          )
        }
        actions={
          <>
            {fromQuiz && (
              <Badge tone={TIER_TONE[tier] ?? "neutral"}>
                {TIER_LABEL[tier] ? t(TIER_LABEL[tier]) : lead.tier} · {t(`${lead.score} of 100`, `${lead.score} sur 100`)}
              </Badge>
            )}
            <Badge tone={lead.status === "won" ? "success" : lead.status === "new" ? "accent" : "neutral"}>{LEAD_STATUS[lead.status] ? t(LEAD_STATUS[lead.status]) : lead.status}</Badge>
          </>
        }
      />

      <div className={cx("grid gap-5", fromQuiz && "@min-[60rem]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]")}>
        <div className={cx("flex min-w-0 flex-col gap-5", !fromQuiz && "hidden")}>
          {map && (
            <Card>
              <CardHeader title={t(`Level ${map.level} of 7 · ${map.name}`, `Niveau ${map.level} sur 7 · ${map.name}`)} description={map.line} />
              <div className="grid gap-5 p-5 @min-[44rem]:grid-cols-2">
                <div className="flex flex-col gap-3 text-[14px] leading-relaxed">
                  <p>
                    <span className="block text-[12.5px] text-muted">{t("Their mission", "Sa mission")}</span>
                    <span className="font-semibold text-ink">{map.mission}</span>
                  </p>
                  <p>
                    <span className="block text-[12.5px] text-muted">{map.brake.strong ? t("Their next gain", "Son prochain gain") : t("Their brake", "Son frein")}</span>
                    <span className="font-semibold text-ink">{map.brake.name}.</span> <span className="text-ink-2">{map.brake.text}</span>
                  </p>
                  {map.brake.said && <p className="text-[13px] text-muted">{t(`They said: “${map.brake.said}”`, `Réponse : « ${map.brake.said} »`)}</p>}
                </div>
                <ul className="flex flex-col gap-2.5">
                  {map.scores.map((score) => {
                    const brake = score.engine === map.brake.engine;
                    return (
                      <li key={score.engine} className="grid grid-cols-[96px_minmax(0,1fr)_28px] items-center gap-3 text-[13px]">
                        <span className={brake ? "font-semibold text-ink" : "text-ink-2"}>{score.name}</span>
                        <span className="h-[7px] rounded-full bg-white/[0.08]" role="img" aria-label={t(`${score.name}: ${score.score} out of 100`, `${score.name} : ${score.score} sur 100`)}>
                          <span className={`block h-full rounded-full ${brake ? "bg-accent" : "bg-white/35"}`} style={{ width: `${score.score}%` }} />
                        </span>
                        <span className={`text-right tabular-nums ${brake ? "font-semibold text-ink" : "text-muted"}`}>{score.score}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </Card>
          )}
          {fromQuiz && (
            <>
              <Card>
                <CardHeader title={t("Why this score", "Pourquoi ce score")} description={lead.pack ? t(`Their budget points to ${lead.pack.name}.`, `Son budget correspond à ${lead.pack.name}.`) : undefined} />
                <ul className="flex flex-col gap-2 p-5">
                  {reasons.map((r) => (
                    <li key={r} className="flex gap-2.5 text-[14px] text-ink-2">
                      <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      {r}
                    </li>
                  ))}
                </ul>
              </Card>

              <Card>
                <CardHeader title={t("Their answers", "Ses réponses")} description={answers ? undefined : t("From the earlier quiz, before the growth map.", "De l'ancien questionnaire, avant la carte de croissance.")} />
                <dl className="divide-y divide-white/[0.06]">
                  {(answers
                    ? QUESTIONS.map((q) => ({ question: q.title[t.lang], answer: optionLabel(q.id, answers[q.id], t.lang) ?? t("Not answered", "Sans réponse") }))
                    : earlierAnswers(lead.answers)
                  ).map((row) => (
                    <div key={row.question} className="grid gap-1 px-5 py-3 @min-[40rem]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] @min-[40rem]:gap-4">
                      <dt className="text-[13px] text-muted">{row.question}</dt>
                      <dd className="text-[14px] font-medium text-ink">{row.answer}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            </>
          )}

          {map && (
            <Card>
              <CardHeader title={t("The moves they were shown", "Les gestes qu'on lui a montrés")} />
              <div className="flex flex-col gap-3 p-5 text-[14px] leading-relaxed text-ink-2">
                <p className="font-semibold text-ink">{map.move.title}</p>
                <ol className="flex flex-col gap-1.5">
                  {map.move.steps.map((step) => (
                    <li key={step.when}>
                      <span className="text-muted">
                        {step.when}
                        {t(":", " :")}
                      </span>{" "}
                      {step.text}
                    </li>
                  ))}
                </ol>
                {map.move.tip && <p>{map.move.tip}</p>}
                <p>
                  <span className="font-semibold text-ink">{t("Not now:", "Pas maintenant :")}</span> {map.notNow.join(" ; ")}.
                </p>
              </div>
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader title={t(`Reach ${lead.first_name}`, `Joindre ${lead.first_name}`)} />
            <div className="flex flex-col gap-3 p-5">
              {lead.wants_call && (
                <p className="flex items-center gap-2 text-[14px] font-medium text-accent">
                  <PhoneCall size={15} aria-hidden /> {t("Asked for a call", "Souhaite un appel")}
                  {lead.call_time && CALL_TIME[lead.call_time] ? t(`. ${CALL_TIME[lead.call_time].en} suits them best.`, `. ${CALL_TIME[lead.call_time].fr} de préférence.`) : "."}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {lead.phone && (
                  <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} className={contact}>
                    <Phone size={14} aria-hidden /> {readable(e164(lead.phone) ?? lead.phone)}
                  </a>
                )}
                {lead.email && (
                  <a href={`mailto:${lead.email}`} className={contact}>
                    <Mail size={14} aria-hidden /> {lead.email}
                  </a>
                )}
                {lead.instagram && (
                  <a href={`https://www.instagram.com/${encodeURIComponent(lead.instagram)}/`} target="_blank" rel="noreferrer" className={contact}>
                    <AtSign size={14} aria-hidden /> {lead.instagram}
                  </a>
                )}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("Follow-up", "Suivi")} />
            <div className="p-5">
              <LeadFollowUp leadId={lead.id} status={lead.status} notes={lead.notes} />
            </div>
          </Card>

          <Card>
            <CardHeader title={t("Make them a client", "En faire un client")} description={t("Their details fill the first step of onboarding.", "Ses coordonnées remplissent la première étape de l'accueil.")} />
            <div className="flex flex-wrap items-center gap-3 p-5">
              {lead.client_id ? (
                <LinkButton href={`/onboarding/${lead.client_id}`} variant="secondary">
                  {t("Open their onboarding", "Ouvrir son accueil")} <ArrowRight size={15} aria-hidden />
                </LinkButton>
              ) : (
                <LinkButton href={`/onboarding/new?lead=${lead.id}`} variant="primary">
                  {t("Start onboarding", "Commencer l'accueil")} <ArrowRight size={15} aria-hidden />
                </LinkButton>
              )}
            </div>
          </Card>

          {viewer.role === "admin" && (
            <DeleteButton action={deleteLead} field="leadId" id={lead.id} to="/sales" className="self-start" label={t("Delete this lead", "Supprimer ce prospect")} ask={t("Delete this lead, its answers and its calls? It can't be undone.", "Supprimer ce prospect, ses réponses et ses appels ? C'est définitif.")} />
          )}
        </div>
      </div>
    </WindowPage>
  );
}
