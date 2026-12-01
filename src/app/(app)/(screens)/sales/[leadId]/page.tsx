import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, AtSign, Mail, Phone, PhoneCall } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LEAD_STATUS, QUESTIONS, TIER_LABEL, buildMap, earlierAnswers, optionLabel, readAnswers, type Tier } from "@/lib/lead-quiz";
import { Badge, Card, CardHeader, LinkButton, PageHeader } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { deleteLead } from "@/app/actions/leads";
import { LeadFollowUp } from "../tools";

export const metadata: Metadata = { title: "Lead" };

const TIER_TONE: Record<Tier, "success" | "warning" | "neutral"> = { qualified: "success", possible: "warning", not_yet: "neutral" };
const CALL_TIME: Record<string, string> = { morning: "In the morning", afternoon: "In the afternoon", evening: "In the evening" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// One lead: where the business stands (its level, its brake, its five engines), why it scored
// what it did, what the person answered, the moves they were shown, and where sales stand.
export default async function LeadPage({ params }: { params: Promise<{ leadId: string }> }) {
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
  const map = answers ? buildMap(answers, "en") : null;
  const contact = "inline-flex h-9 items-center gap-2 rounded-full bg-white/[0.08] px-4 text-[13.5px] font-medium text-ink hover:bg-white/[0.13]";

  return (
    <WindowPage>
      <PageHeader
        eyebrow={<Link href="/sales">Sales</Link>}
        title={lead.business}
        description={
          <>
            {lead.first_name} finished the quiz <LocalDate value={lead.created_at} preset="short" />
            {lead.source ? `, coming from ${lead.source}` : ""}, in {lead.locale === "fr" ? "French" : "English"}.
          </>
        }
        actions={
          <>
            <Badge tone={TIER_TONE[tier] ?? "neutral"}>
              {TIER_LABEL[tier] ?? lead.tier} · {lead.score} of 100
            </Badge>
            <Badge tone={lead.status === "won" ? "success" : lead.status === "new" ? "accent" : "neutral"}>{LEAD_STATUS[lead.status] ?? lead.status}</Badge>
          </>
        }
      />

      <div className="grid gap-5 @min-[60rem]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          {map && (
            <Card>
              <CardHeader title={`Level ${map.level} of 7 · ${map.name}`} description={map.line} />
              <div className="grid gap-5 p-5 @min-[44rem]:grid-cols-2">
                <div className="flex flex-col gap-3 text-[14px] leading-relaxed">
                  <p>
                    <span className="block text-[12.5px] text-muted">Their mission</span>
                    <span className="font-semibold text-ink">{map.mission}</span>
                  </p>
                  <p>
                    <span className="block text-[12.5px] text-muted">{map.brake.strong ? "Their next gain" : "Their brake"}</span>
                    <span className="font-semibold text-ink">{map.brake.name}.</span> <span className="text-ink-2">{map.brake.text}</span>
                  </p>
                  {map.brake.said && <p className="text-[13px] text-muted">They said: “{map.brake.said}”</p>}
                </div>
                <ul className="flex flex-col gap-2.5">
                  {map.scores.map((score) => {
                    const brake = score.engine === map.brake.engine;
                    return (
                      <li key={score.engine} className="grid grid-cols-[96px_minmax(0,1fr)_28px] items-center gap-3 text-[13px]">
                        <span className={brake ? "font-semibold text-ink" : "text-ink-2"}>{score.name}</span>
                        <span className="h-[7px] rounded-full bg-white/[0.08]" role="img" aria-label={`${score.name}: ${score.score} out of 100`}>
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
          <Card>
            <CardHeader title="Why this score" description={lead.pack ? `Their budget points to ${lead.pack.name}.` : undefined} />
            <ul className="flex flex-col gap-2 p-5">
              {lead.reasons.map((r) => (
                <li key={r} className="flex gap-2.5 text-[14px] text-ink-2">
                  <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  {r}
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Their answers" description={answers ? undefined : "From the earlier quiz, before the growth map."} />
            <dl className="divide-y divide-white/[0.06]">
              {(answers ? QUESTIONS.map((q) => ({ question: q.title.en, answer: optionLabel(q.id, answers[q.id]) ?? "Not answered" })) : earlierAnswers(lead.answers)).map((row) => (
                <div key={row.question} className="grid gap-1 px-5 py-3 @min-[40rem]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] @min-[40rem]:gap-4">
                  <dt className="text-[13px] text-muted">{row.question}</dt>
                  <dd className="text-[14px] font-medium text-ink">{row.answer}</dd>
                </div>
              ))}
            </dl>
          </Card>

          {map && (
            <Card>
              <CardHeader title="The moves they were shown" description="In their own language on their screen; in English here." />
              <div className="flex flex-col gap-3 p-5 text-[14px] leading-relaxed text-ink-2">
                <p className="font-semibold text-ink">{map.move.title}</p>
                <ol className="flex flex-col gap-1.5">
                  {map.move.steps.map((step) => (
                    <li key={step.when}>
                      <span className="text-muted">{step.when}:</span> {step.text}
                    </li>
                  ))}
                </ol>
                {map.move.tip && <p>{map.move.tip}</p>}
                <p>
                  <span className="font-semibold text-ink">Not now:</span> {map.notNow.join("; ")}.
                </p>
              </div>
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader title={`Reach ${lead.first_name}`} />
            <div className="flex flex-col gap-3 p-5">
              {lead.wants_call && (
                <p className="flex items-center gap-2 text-[14px] font-medium text-accent">
                  <PhoneCall size={15} aria-hidden /> Asked for a call{lead.call_time ? `. ${CALL_TIME[lead.call_time]} suits them best.` : "."}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {lead.phone && (
                  <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} className={contact}>
                    <Phone size={14} aria-hidden /> {lead.phone}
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
            <CardHeader title="Follow-up" />
            <div className="p-5">
              <LeadFollowUp leadId={lead.id} status={lead.status} notes={lead.notes} />
            </div>
          </Card>

          <Card>
            <CardHeader title="Make them a client" description="Their name and contact details go straight into the first step of onboarding." />
            <div className="flex flex-wrap items-center gap-3 p-5">
              {lead.client_id ? (
                <LinkButton href={`/onboarding/${lead.client_id}`} variant="secondary">
                  Open their onboarding <ArrowRight size={15} aria-hidden />
                </LinkButton>
              ) : (
                <LinkButton href={`/onboarding/new?lead=${lead.id}`} variant="primary">
                  Start onboarding <ArrowRight size={15} aria-hidden />
                </LinkButton>
              )}
            </div>
          </Card>

          {viewer.role === "admin" && (
            <form action={deleteLead} className="px-1">
              <input type="hidden" name="leadId" value={lead.id} />
              <button className="text-[13px] text-muted hover:text-danger">Delete this lead</button>
            </form>
          )}
        </div>
      </div>
    </WindowPage>
  );
}
