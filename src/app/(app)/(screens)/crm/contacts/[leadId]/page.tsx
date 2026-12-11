import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarClock, Mail, PhoneCall } from "lucide-react";
import { Badge, Card, CardHeader, LinkButton, PageHeader } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { displayName } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { bookingCalendar, contactById, crmViewer, sellers } from "@/lib/crm/data";
import { scriptFacts } from "@/lib/crm/facts";
import { fullName, outcomeName, stageName } from "@/lib/crm/types";
import { deleteContact } from "@/app/actions/crm";
import { CallPanel } from "../../call-panel";
import { FollowUp, StageSelect } from "../../tools";
import { ContactForm } from "../form";

export const metadata: Metadata = { title: "Contact" };

// The clock, read once per request.
const nowMs = () => Date.now();

const clock = (seconds: number) => (seconds >= 60 ? `${Math.floor(seconds / 60)} min ${seconds % 60 ? `${seconds % 60} s` : ""}`.trim() : `${seconds} s`);

// One contact: call them, see everything that happened, set the next call, move the deal.
export default async function ContactPage({ params }: { params: Promise<{ leadId: string }> }) {
  const [{ viewer, db }, { leadId }] = await Promise.all([crmViewer(), params]);
  const contact = await contactById(db, leadId);
  if (!contact) notFound();
  const [people, { data: calls }, { data: meetings }, calendar, brand] = await Promise.all([
    sellers(db),
    db.from("lead_calls").select("id, outcome, seconds, notes, called_at, seller_id").eq("lead_id", contact.id).order("called_at", { ascending: false }).limit(100),
    db.from("calendar_events").select("id, title, starts_at, ends_at, owner_id").eq("lead_id", contact.id).order("starts_at", { ascending: false }).limit(30),
    bookingCalendar(db, { profileId: viewer.id }),
    getBrand(),
  ]);
  const now = nowMs();
  const script = (await scriptFacts(db, [contact.id], { seller: displayName(viewer).split(/\s+/)[0], studio: brand.studio, hasLink: !!calendar?.active }, now)).get(contact.id) ?? null;
  const name = fullName({ first_name: contact.firstName, last_name: contact.lastName });
  const who = (id: string | null) => people.find((p) => p.id === id)?.name ?? "Someone";
  // What was said about a call is between the manager and the person who made it.
  const open = (calls ?? []).filter((c) => viewer.role === "admin" || c.seller_id === viewer.id).map((c) => c.id);
  const { data: comments } = open.length ? await db.from("lead_call_comments").select("id, call_id, author_id, body").in("call_id", open).order("created_at") : { data: [] };
  const said = (callId: string) => (comments ?? []).filter((m) => m.call_id === callId).map((m) => ({ id: m.id, by: m.author_id === viewer.id ? "You" : who(m.author_id), body: m.body }));
  // Calls and meetings, newest first, in one line of time.
  const history = [
    ...(calls ?? []).map((c) => ({ key: `c${c.id}`, at: c.called_at, kind: "call" as const, title: outcomeName(c.outcome), by: who(c.seller_id), detail: [c.seconds ? clock(c.seconds) : null, c.notes].filter(Boolean).join(" · "), comments: said(c.id) })),
    ...(meetings ?? []).map((m) => ({ key: `m${m.id}`, at: m.starts_at, kind: "meeting" as const, title: m.title, by: who(m.owner_id), detail: Date.parse(m.starts_at) > now ? "Coming up" : "", comments: [] as ReturnType<typeof said> })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const pill = "inline-flex h-9 items-center gap-2 rounded-full bg-white/[0.08] px-4 text-[13.5px] font-medium text-ink hover:bg-white/[0.13]";

  return (
    <WindowPage>
      <PageHeader
        eyebrow={<Link href="/crm/contacts">CRM · Contacts</Link>}
        title={name}
        description={[contact.business !== name ? contact.business : null, contact.fromQuiz ? "From the quiz" : contact.source === "booking" ? "Booked on a link" : null].filter(Boolean).join(" · ") || undefined}
        actions={<Badge tone={contact.status === "won" ? "success" : contact.status === "new" ? "accent" : "neutral"}>{stageName(contact.status)}</Badge>}
      />

      <div className="grid gap-5 @min-[62rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader title="Call" description={contact.lastContactAt ? undefined : "Not reached yet."} />
            <div className="p-4">
              <CallPanel target={{ id: contact.id, name, business: contact.business, phone: contact.phone, script }} />
            </div>
          </Card>

          <Card>
            <CardHeader title="What happened" />
            {history.length ? (
              <ul className="divide-y divide-white/[0.06]">
                {history.map((h) => (
                  <li key={h.key} className="flex gap-3 px-5 py-3 text-[13.5px]">
                    {h.kind === "call" ? <PhoneCall size={15} className="mt-0.5 shrink-0 text-accent" aria-hidden /> : <CalendarClock size={15} className="mt-0.5 shrink-0 text-success" aria-hidden />}
                    <div className="min-w-0 flex-1">
                      <p className="text-ink">
                        <span className="font-medium">{h.title}</span> <span className="text-muted">· {h.by}</span>
                      </p>
                      {h.detail && <p className="mt-0.5 whitespace-pre-line text-ink-2">{h.detail}</p>}
                      {h.comments.map((m) => (
                        <p key={m.id} className="mt-1.5 rounded-[10px] bg-white/[0.06] px-3 py-1.5 whitespace-pre-line text-ink-2">
                          <span className="font-medium text-ink">{m.by}:</span> {m.body}
                        </p>
                      ))}
                      {h.comments.length > 0 && (
                        <Link href="/crm/calls?period=30" className="mt-1.5 inline-block text-[12.5px] font-medium text-accent">
                          Answer in Calls
                        </Link>
                      )}
                    </div>
                    <span className="shrink-0 text-[12.5px] text-muted">
                      <LocalDate value={h.at} preset="short" />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-5 text-[13px] text-muted">Nothing yet. The first call shows up here.</p>
            )}
          </Card>

          <Card>
            <CardHeader title="Details" />
            <div className="p-5">
              <ContactForm
                sellers={people}
                me={viewer.id}
                contact={{ id: contact.id, firstName: contact.firstName, lastName: contact.lastName ?? "", business: contact.business === name ? "" : contact.business, email: contact.email ?? "", phone: contact.phone ?? "", value: contact.valueCents ? String(contact.valueCents / 100) : "", ownerId: contact.ownerId ?? "", notes: contact.notes ?? "" }}
              />
            </div>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader title="Where it stands" />
            <div className="flex flex-col gap-4 p-5">
              <StageSelect leadId={contact.id} stage={contact.status} />
              <div>
                <p className="mb-1.5 text-[13px] font-medium text-ink-2">Call again on</p>
                <FollowUp leadId={contact.id} at={contact.followUpAt} />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Reach them" />
            <div className="flex flex-wrap gap-2 p-5">
              {contact.email && (
                <a href={`mailto:${contact.email}`} className={pill}>
                  <Mail size={14} aria-hidden /> {contact.email}
                </a>
              )}
              {contact.fromQuiz && (
                <Link href={`/sales/${contact.id}`} className={pill}>
                  Their quiz answers <ArrowRight size={14} aria-hidden />
                </Link>
              )}
              {!contact.email && !contact.fromQuiz && <p className="text-[13px] text-muted">No email yet.</p>}
            </div>
          </Card>

          <Card>
            <CardHeader title="Make them a client" description="Their details go straight into onboarding." />
            <div className="p-5">
              {contact.clientId ? (
                <LinkButton href={`/onboarding/${contact.clientId}`} variant="secondary">
                  Open their onboarding <ArrowRight size={15} aria-hidden />
                </LinkButton>
              ) : (
                <LinkButton href={`/onboarding/new?lead=${contact.id}`} variant="primary">
                  Start onboarding <ArrowRight size={15} aria-hidden />
                </LinkButton>
              )}
            </div>
          </Card>

          {viewer.role === "admin" && (
            <form action={deleteContact} className="px-1">
              <input type="hidden" name="leadId" value={contact.id} />
              <button className="text-[13px] text-muted hover:text-danger">Delete this contact and its calls</button>
            </form>
          )}
        </div>
      </div>
    </WindowPage>
  );
}
