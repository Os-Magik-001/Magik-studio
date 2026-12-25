import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { ArrowRight, CalendarClock, Mail, MessageCircle, MessageCircleMore, PhoneCall } from "lucide-react";
import { LocalDate } from "@/components/local-date";
import { DeleteButton } from "@/components/delete-button";
import { WindowPage } from "@/components/desktop/window-page";
import { displayName } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { bookingCalendar, contactById, crmViewer, sellers } from "@/lib/crm/data";
import { scriptFacts } from "@/lib/crm/facts";
import { originOf } from "@/lib/crm/origin";
import { l } from "@/lib/i18n";
import { fullName, outcomeName } from "@/lib/crm/types";
import { STANDARD, type Answer } from "@/lib/crm/meta-parse";
import { getT } from "@/lib/i18n-server";
import { siteOrigin } from "@/lib/invites";
import { mayHear } from "@/lib/phone/caller";
import { isReady, phoneLine } from "@/lib/phone/line";
import { e164, readable } from "@/lib/phone/number";
import { readConversation } from "@/lib/phone/texts";
import { deleteContact } from "@/app/actions/crm";
import { CallCard } from "../../call-card";
import { Pane } from "../../pane";
import { CrmShell } from "../../shell";
import { FollowUp, StageSelect } from "../../tools";
import { TextThread, type TextBlock } from "../../texts";
import { StopLead } from "../../agent/tools";
import { ContactForm } from "../form";
import { CallRecord, SummaryWatch, type CallRecordView } from "@/components/phone/call-record";
import { summarizeCall } from "@/lib/crm/call-summary";
import { zohoRecordUrl } from "@/lib/crm/zoho";
import { problemText, type ZohoRegion } from "@/lib/crm/zoho-shape";
import type { FileEmail } from "@/app/actions/mail";
import { EmailThread, type MailSetup } from "./emails";
import { ZohoSend } from "./zoho-button";

export const metadata: Metadata = { title: "Contact" };

// The clock, read once per request.
const nowMs = () => Date.now();

const clock = (seconds: number) => (seconds >= 60 ? `${Math.floor(seconds / 60)} min ${seconds % 60 ? `${seconds % 60} s` : ""}`.trim() : `${seconds} s`);

// One contact: call them, see everything that happened, set the next call, move the deal.
export default async function ContactPage({ params }: { params: Promise<{ leadId: string }> }) {
  const [{ viewer, db }, { leadId }, t] = await Promise.all([crmViewer(), params, getT()]);
  const contact = await contactById(db, leadId);
  if (!contact) notFound();
  const [people, { data: calls }, { data: meetings }, calendar, brand, line, { data: forms }, texts, site, { data: placed }, { data: zoho }, { data: lead }, { data: mailApp }, { data: myBox }, { data: emailRows }] = await Promise.all([
    sellers(db),
    db.from("lead_calls").select("id, outcome, seconds, notes, called_at, seller_id, phone_call_id").eq("lead_id", contact.id).order("called_at", { ascending: false }).limit(100),
    db.from("calendar_events").select("id, title, starts_at, ends_at, owner_id").eq("lead_id", contact.id).order("starts_at", { ascending: false }).limit(30),
    bookingCalendar(db, { profileId: viewer.id }),
    getBrand(),
    phoneLine(viewer.agencyId),
    db.from("meta_leads").select("id, form_name, ad_name, campaign_name, platform, organic, answers, created_at").eq("lead_id", contact.id).order("created_at", { ascending: false }).limit(5),
    readConversation(db, contact.id),
    siteOrigin(),
    // Calls placed from the CRM: recorded ones carry the recording and what was said.
    db.from("phone_calls").select("id, seller_id, client_id, direction, status, seconds, created_at, recording_sid, summary, summary_state").eq("lead_id", contact.id).order("created_at", { ascending: false }).limit(100),
    // The studio's Zoho, and this contact's deal there.
    db.from("zoho_links").select("region, org, connected_at").maybeSingle(),
    db.from("leads").select("zoho_deal_id, zoho_problem").eq("id", contact.id).maybeSingle(),
    // Emails: the studio's Outlook app, the viewer's own mailbox, and what's already in the file.
    db.from("mail_apps").select("agency_id").maybeSingle(),
    db.from("mail_boxes").select("problem").eq("user_id", viewer.id).maybeSingle(),
    db.from("lead_emails").select("id, direction, from_address, to_addresses, subject, body, attachments, sent_at, user_id, link").eq("lead_id", contact.id).order("sent_at", { ascending: false }).limit(60),
  ]);
  const { data: followed } = await db.from("text_agent_leads").select("next_at").eq("lead_id", contact.id).eq("status", "on").maybeSingle();
  const mailSetup: MailSetup = !mailApp ? "none" : !myBox ? "no_box" : myBox.problem ? "signed_out" : "ready";
  const emails: FileEmail[] = (emailRows ?? []).map((e) => ({
    id: e.id,
    direction: e.direction === "out" ? "out" : "in",
    from: e.from_address,
    to: e.to_addresses,
    subject: e.subject,
    body: e.body,
    attachments: e.attachments,
    sentAt: e.sent_at,
    by: people.find((p) => p.id === e.user_id)?.name ?? null,
    link: e.user_id === viewer.id ? e.link : null,
  }));
  const zohoLinked = !!zoho?.connected_at;
  const dealLink = zohoLinked && lead?.zoho_deal_id ? zohoRecordUrl({ region: zoho.region as ZohoRegion, org: zoho.org }, lead.zoho_deal_id) : null;
  const inApp = isReady(line);
  // Texts go from the studio's number, to a number the network takes.
  const textBlock: TextBlock = !line?.number ? "no_line" : line.trial ? "trial" : !contact.phone ? "no_number" : !e164(contact.phone) ? "bad_number" : null;
  const now = nowMs();
  // The Meta forms they sent: every answer but the ones already in their details.
  const SHOWN = new Set(["full_name", "first_name", "last_name", "email", "phone_number"]);
  const sentForms = (forms ?? []).map((f) => ({ ...f, answers: (Array.isArray(f.answers) ? (f.answers as Answer[]) : []).filter((a) => !SHOWN.has(a.key)) }));
  const script = (await scriptFacts(db, [contact.id], { seller: displayName(viewer).split(/\s+/)[0], studio: brand.studio, hasLink: !!calendar?.active }, now, t.lang)).get(contact.id) ?? null;
  const name = fullName({ first_name: contact.firstName, last_name: contact.lastName });
  const who = (id: string | null) => people.find((p) => p.id === id)?.name ?? t("Someone", "Quelqu'un");
  // What was said about a call is between the manager and the person who made it.
  const open = (calls ?? []).filter((c) => viewer.role === "admin" || c.seller_id === viewer.id).map((c) => c.id);
  const { data: comments } = open.length ? await db.from("lead_call_comments").select("id, call_id, author_id, body").in("call_id", open).order("created_at") : { data: [] };
  const said = (callId: string) => (comments ?? []).filter((m) => m.call_id === callId).map((m) => ({ id: m.id, by: m.author_id === viewer.id ? t("You", "Vous") : who(m.author_id), body: m.body }));
  // Recorded calls: the summary for all, the recording and the words for whoever may hear them.
  const recordOf = (p: NonNullable<typeof placed>[number] | undefined): CallRecordView | null =>
    p && (p.recording_sid || p.summary_state)
      ? { id: p.id, state: p.summary_state as CallRecordView["state"], summary: p.summary, playable: !!p.recording_sid && mayHear(viewer, p), canRead: mayHear(viewer, p) }
      : null;
  const logged = new Set((calls ?? []).map((c) => c.phone_call_id).filter(Boolean));
  // A summary still waiting long after the call (its last signal lost): written now.
  const stuck = (placed ?? []).filter((p) => p.summary_state === "waiting" && now - Date.parse(p.created_at) > 3 * 60_000);
  if (stuck.length) after(() => Promise.all(stuck.slice(0, 3).map((p) => summarizeCall(viewer.agencyId, p.id))));
  // Calls and meetings, newest first, in one line of time.
  const history = [
    ...(calls ?? []).map((c) => ({ key: `c${c.id}`, at: c.called_at, kind: "call" as const, title: t(outcomeName(c.outcome)), by: who(c.seller_id), detail: [c.seconds ? clock(c.seconds) : null, c.notes].filter(Boolean).join(" · "), comments: said(c.id), record: recordOf((placed ?? []).find((p) => p.id === c.phone_call_id)) })),
    // Recorded calls nobody wrote down yet, and the times they called the studio's number.
    ...(placed ?? [])
      .filter((p) => !logged.has(p.id) && (p.direction === "in" || recordOf(p)))
      .map((p) => ({ key: `p${p.id}`, at: p.created_at, kind: "call" as const, title: p.direction !== "in" ? t("Recorded call", "Appel enregistré") : p.status === "completed" ? t("They called", "A appelé") : t("Missed call", "Appel manqué"), by: p.direction === "in" ? name : who(p.seller_id), detail: p.seconds ? clock(p.seconds) : "", comments: [] as ReturnType<typeof said>, record: recordOf(p) })),
    ...(meetings ?? []).map((m) => ({ key: `m${m.id}`, at: m.starts_at, kind: "meeting" as const, title: m.title, by: who(m.owner_id), detail: Date.parse(m.starts_at) > now ? t("Coming up", "À venir") : "", comments: [] as ReturnType<typeof said>, record: null })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const writing = history.some((h) => h.record?.state === "waiting" || h.record?.state === "working");

  const origin = originOf(contact, (forms ?? [])[0] ?? null);

  return (
    <WindowPage>
      <CrmShell
        active="contacts"
        title={null}
        back={{ href: "/crm/contacts", label: l("Contacts", "Contacts") }}
      >
        <div className="grid grid-cols-1 gap-4 @min-[60rem]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <CallCard target={{ id: contact.id, name, business: contact.business, phone: contact.phone, script, origin, at: forms?.[0]?.created_at ?? contact.createdAt }} inApp={inApp} textsHere />

            <Pane
              id="textos"
              flush
              icon={<MessageCircle />}
              tone="green"
              title={t("Texts", "Textos")}
              note={line?.number ? t(`From the studio's number, ${readable(line.number)}`, `Depuis le numéro du studio, ${readable(line.number)}`) : undefined}
            >
              {followed?.next_at && (
                <div className="mx-4 my-4 flex items-center gap-3 rounded-[18px] bg-white/[0.06] py-2 pr-2 pl-4 text-[15px] text-ink-2">
                  <MessageCircleMore size={18} className="shrink-0 text-success" aria-hidden />
                  <span className="min-w-0 flex-1">
                    {t("Text agent, next text:", "Agent de textos, prochain texto :")} <LocalDate value={followed.next_at} preset="short" />
                  </span>
                  <StopLead id={contact.id} />
                </div>
              )}
              <TextThread
                leadId={contact.id}
                initial={texts?.lines ?? []}
                stopped={!!texts?.stopped}
                block={textBlock}
                manager={viewer.role === "admin"}
                me={viewer.id}
                people={people.map((p) => ({ id: p.id, name: p.name }))}
                facts={script?.facts ?? null}
                tongue={script?.tongue ?? t.lang}
                link={calendar?.active ? `${site}/book/${calendar.slug}` : null}
              />
            </Pane>

            <Pane id="courriels" flush icon={<Mail />} tone="blue" title={t("Emails", "Courriels")}>
              <EmailThread leadId={contact.id} initial={emails} setup={mailSetup} to={contact.email} manager={viewer.role === "admin"} />
            </Pane>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <Pane title={t("Where it stands", "Où en est la vente")}>
              <div className="flex flex-col gap-4">
                <StageSelect leadId={contact.id} stage={contact.status} />
                <div>
                  <p className="mb-2 text-[15px] font-medium text-ink-2">{t("Call again on", "Rappeler le")}</p>
                  <FollowUp leadId={contact.id} at={contact.followUpAt} />
                </div>
                {contact.clientId ? (
                  <Link href={`/onboarding/${contact.clientId}`} className="crm-chip w-full">
                    {t("Open their onboarding", "Ouvrir son accueil client")} <ArrowRight size={18} aria-hidden />
                  </Link>
                ) : (
                  <Link href={`/onboarding/new?lead=${contact.id}`} className="crm-chip w-full">
                    {t("Make them a client", "En faire un client")} <ArrowRight size={18} aria-hidden />
                  </Link>
                )}
              </div>
            </Pane>

            <Pane flush title={t("What happened", "Historique")}>
              {writing && <SummaryWatch />}
              {history.length ? (
                <ul className="divide-y divide-white/[0.08]">
                  {history.map((h) => (
                    <li key={h.key} className="flex gap-3.5 px-5.5 py-3.5 text-[16px]">
                      {h.kind === "call" ? <PhoneCall size={19} className="mt-0.5 shrink-0 text-success" aria-hidden /> : <CalendarClock size={19} className="mt-0.5 shrink-0 text-[#9887ef]" aria-hidden />}
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-ink">{h.title}</p>
                        <p className="text-[15px] text-muted">
                          {h.by} · <LocalDate value={h.at} preset="short" />
                        </p>
                        {h.detail && <p className="mt-1 whitespace-pre-line text-ink-2">{h.detail}</p>}
                        {h.record && <CallRecord call={h.record} />}
                        {h.comments.map((m) => (
                          <p key={m.id} className="mt-2 rounded-[14px] bg-white/[0.07] px-3.5 py-2 whitespace-pre-line text-ink-2">
                            <span className="font-semibold text-ink">
                              {m.by}
                              {t(":", " :")}
                            </span>{" "}
                            {m.body}
                          </p>
                        ))}
                        {h.comments.length > 0 && (
                          <Link href="/crm/calls?period=30" className="mt-2 inline-block text-[15px] font-medium text-accent">
                            {t("Answer in the call log", "Répondre dans le journal")}
                          </Link>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5.5 pt-1 pb-5 text-[16px] text-muted">{t("The first call shows up here.", "Le premier appel s'affichera ici.")}</p>
              )}
            </Pane>

            {sentForms.length > 1 && (
              <Pane flush title={t("Earlier forms", "Formulaires précédents")}>
                <div className="flex flex-col divide-y divide-white/[0.08]">
                  {sentForms.slice(1).map((f) => (
                    <div key={f.id} className="px-5.5 py-3.5">
                      <p className="text-[16px] font-semibold text-ink">{f.form_name ?? t("Lead form", "Formulaire de lead")}</p>
                      <p className="text-[15px] text-muted">
                        {[f.platform === "instagram" ? "Instagram" : f.platform === "facebook" ? "Facebook" : null, f.organic ? t("from the Page, no ad", "depuis la Page, sans pub") : f.ad_name].filter(Boolean).join(" · ")}
                        {" · "}
                        <LocalDate value={f.created_at} preset="short" />
                      </p>
                      {f.answers.length > 0 && (
                        <dl className="mt-2.5 flex flex-col gap-2 text-[16px]">
                          {f.answers.map((a, i) => (
                            <div key={`${a.key}${i}`}>
                              <dt className="text-[15px] text-muted">{a.label || (STANDARD[a.key] ? t(STANDARD[a.key]) : a.key)}</dt>
                              <dd className="whitespace-pre-line text-ink">{a.value}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </div>
                  ))}
                </div>
              </Pane>
            )}

            {zohoLinked && (
              <Pane title="Zoho" note={t("Moved to Quote, it goes to Zoho for the invoice.", "Placé à Soumission, il passe dans Zoho pour la facture.")}>
                <ZohoSend leadId={contact.id} link={dealLink} problem={lead?.zoho_problem ? t(problemText(lead.zoho_problem)) : null} />
              </Pane>
            )}

            <Pane title={t("Details", "Coordonnées")}>
              <ContactForm
                sellers={people}
                me={viewer.id}
                contact={{ id: contact.id, firstName: contact.firstName, lastName: contact.lastName ?? "", business: contact.business === name ? "" : contact.business, email: contact.email ?? "", phone: contact.phone ?? "", value: contact.valueCents ? String(contact.valueCents / 100) : "", ownerId: contact.ownerId ?? "", notes: contact.notes ?? "" }}
              />
              {contact.fromQuiz && (
                <Link href={`/sales/${contact.id}`} className="crm-chip mt-4">
                  {t("Their quiz answers", "Ses réponses au quiz")} <ArrowRight size={18} aria-hidden />
                </Link>
              )}
            </Pane>

            {viewer.role === "admin" && (
              <DeleteButton action={deleteContact} field="leadId" id={contact.id} to="/crm/contacts" className="self-start" label={t("Delete this contact", "Supprimer ce contact")} ask={t("Delete this contact and its calls? It can't be undone.", "Supprimer ce contact et ses appels ? C'est définitif.")} />
            )}
          </div>
        </div>
      </CrmShell>
    </WindowPage>
  );
}
