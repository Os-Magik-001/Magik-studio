import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarClock, MessageSquareText, Phone, PhoneIncoming, PhoneOutgoing } from "lucide-react";
import { displayName } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { siteOrigin } from "@/lib/invites";
import { canCall } from "@/lib/phone/line";
import { scriptFacts } from "@/lib/crm/facts";
import { EmptyState } from "@/components/ui";
import { StatTile } from "@/components/analytics/figures";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { bookingCalendar, crmViewer, listContacts } from "@/lib/crm/data";
import { OPEN, REACHED, fullName, type Outcome, type Stage } from "@/lib/crm/types";
import { CallList, type CallItem } from "./call-list";
import { CrmShell } from "./shell";
import { CopyLink } from "./tools";

export const metadata: Metadata = { title: "CRM" };

// The clock, read once per request.
const nowMs = () => Date.now();

// Today, for one seller: who to call (the call-backs that are due, then the new contacts nobody
// has reached), the meetings of the day, and the day's numbers.
export default async function CrmToday() {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  const now = nowMs();
  const dayAgo = new Date(now - 24 * 3_600_000).toISOString();
  const [contacts, { data: calls }, { data: meetings }, calendar, origin, brand, inApp, { data: cell }] = await Promise.all([
    listContacts(db),
    db.from("lead_calls").select("lead_id, outcome, called_at").eq("seller_id", viewer.id).gte("called_at", new Date(now - 7 * 86_400_000).toISOString()).order("called_at", { ascending: false }).limit(1000),
    db.from("calendar_events").select("id, title, starts_at, lead_id").eq("owner_id", viewer.id).not("lead_id", "is", null).gte("ends_at", new Date(now).toISOString()).order("starts_at").limit(8),
    bookingCalendar(db, { profileId: viewer.id }),
    siteOrigin(),
    getBrand(),
    canCall(viewer.agencyId),
    // Whether contacts' texts reach this person's cell.
    db.from("text_cells").select("user_id").eq("user_id", viewer.id).maybeSingle(),
  ]);

  // Mine, and the ones nobody has taken yet.
  const mine = contacts.filter((c) => OPEN.includes(c.status as Stage) && (!c.ownerId || c.ownerId === viewer.id));
  // Due within the next 12 hours counts as today's.
  const due = mine.filter((c) => c.followUpAt && Date.parse(c.followUpAt) <= now + 12 * 3_600_000).sort((a, b) => a.followUpAt!.localeCompare(b.followUpAt!));
  const fresh = mine.filter((c) => c.status === "new" && !c.followUpAt && !c.lastContactAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  // A lead that came in during the last day goes first, newest first: the sooner it is called,
  // the likelier they answer.
  const hot = fresh.filter((c) => now - Date.parse(c.createdAt) <= 24 * 3_600_000).reverse();
  const queue = [...hot, ...due, ...fresh.filter((c) => !hot.includes(c))].slice(0, 60);
  // What to say to each of them, from what is known about them.
  const scripts = await scriptFacts(db, queue.map((c) => c.id), { seller: displayName(viewer).split(/\s+/)[0], studio: brand.studio, hasLink: !!calendar?.active }, now, t.lang);
  const items: CallItem[] = queue.map((c) => ({
    id: c.id,
    script: scripts.get(c.id) ?? null,
    name: fullName({ first_name: c.firstName, last_name: c.lastName }),
    business: c.business,
    phone: c.phone,
    why: c.followUpAt ? (Date.parse(c.followUpAt) < now - 3_600_000 ? "overdue" : "due") : "new",
    at: c.followUpAt ?? c.createdAt,
  }));
  const today = (calls ?? []).filter((c) => c.called_at >= dayAgo);
  const later = mine.filter((c) => c.followUpAt && Date.parse(c.followUpAt) > now + 12 * 3_600_000).length;

  return (
    <WindowPage>
      <CrmShell active="today">
        {!inApp && viewer.role === "admin" && (
          <Link href="/crm/phone" className="frost mb-5 flex items-center gap-3 rounded-[18px] px-5 py-3.5 text-[14px]">
            <Phone size={17} className="shrink-0 text-accent" aria-hidden />
            <span className="min-w-0 flex-1 font-medium text-ink">{t("Call from the app: link a phone number", "Appelez depuis l'app : liez un numéro")}</span>
            <ArrowRight size={15} className="shrink-0 text-accent" aria-hidden />
          </Link>
        )}
        {inApp && !cell && (
          <Link href="/crm/messages" className="frost mb-5 flex items-center gap-3 rounded-[18px] px-5 py-3.5 text-[14px]">
            <MessageSquareText size={17} className="shrink-0 text-accent" aria-hidden />
            <span className="min-w-0 flex-1 font-medium text-ink">{t("Get contacts' texts on your cell, and answer from there", "Recevez les textos des contacts sur votre cell, et répondez de là")}</span>
            <ArrowRight size={15} className="shrink-0 text-accent" aria-hidden />
          </Link>
        )}
        <div className="grid grid-cols-2 gap-3 @min-[52rem]:grid-cols-4">
          <StatTile icon={<Phone />} tone="orange" label={t("To call now", "À appeler maintenant")} value={String(items.length)} hint={later ? t(`${later} more later`, `Encore ${later} plus tard`) : undefined} />
          <StatTile icon={<PhoneOutgoing />} tone="blue" label={t("Calls in 24 hours", "Appels en 24 heures")} value={String(today.length)} hint={t(`${(calls ?? []).length} this week`, `${(calls ?? []).length} cette semaine`)} />
          <StatTile icon={<PhoneIncoming />} tone="aqua" label={t("Reached in 24 hours", "Joints en 24 heures")} value={String(today.filter((c) => REACHED.includes(c.outcome as Outcome)).length)} />
          <StatTile icon={<CalendarClock />} tone="violet" label={t("Meetings ahead", "Rendez-vous à venir")} value={String((meetings ?? []).length)} />
        </div>

        <div className="mt-6 grid gap-6 @min-[64rem]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <section>
            <h2 className="mb-3 text-[17px] font-semibold text-ink">{t("Call list", "Liste d'appels")}</h2>
            {items.length ? (
              <CallList items={items} inApp={inApp} />
            ) : (
              <EmptyState title={t("Nobody to call right now", "Personne à appeler pour l'instant")}>
                {contacts.length ? t("Call-backs and new contacts show up here when due.", "Les rappels et les nouveaux contacts s'affichent ici au bon moment.") : t("Add your first contact, or share your booking link.", "Ajoutez votre premier contact, ou partagez votre lien de réservation.")}
              </EmptyState>
            )}
          </section>

          <div className="flex min-w-0 flex-col gap-5">
            <section className="frost rounded-[20px] p-5">
              <h2 className="text-[15px] font-semibold text-ink">{t("Next meetings", "Prochains rendez-vous")}</h2>
              {(meetings ?? []).length ? (
                <ul className="mt-3 flex flex-col gap-2.5">
                  {(meetings ?? []).map((m) => (
                    <li key={m.id}>
                      <Link href={`/crm/contacts/${m.lead_id}`} className="flex items-center gap-3 text-[13.5px]">
                        <CalendarClock size={15} className="shrink-0 text-accent" aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-ink">{m.title}</span>
                        <span className="shrink-0 text-[12.5px] text-muted">
                          <LocalDate value={m.starts_at} preset="short" />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[13px] text-muted">{t("None booked yet.", "Aucun pour l'instant.")}</p>
              )}
            </section>

            <section className="frost rounded-[20px] p-5">
              <h2 className="text-[15px] font-semibold text-ink">{t("Your booking link", "Votre lien de réservation")}</h2>
              {calendar?.active ? (
                <div className="mt-3">
                  <CopyLink url={`${origin}/book/${calendar.slug}`} />
                </div>
              ) : (
                <p className="mt-2 text-[13px] text-muted">{t("People pick a time with you on their own.", "Les gens choisissent eux-mêmes une heure avec vous.")}</p>
              )}
              <p className="mt-3 text-[13px]">
                <Link href="/crm/booking" className="inline-flex items-center gap-1.5 font-medium text-accent">
                  {calendar?.active ? t("Change your hours", "Modifier vos heures") : t("Open your calendar", "Ouvrir votre calendrier")} <ArrowRight size={14} aria-hidden />
                </Link>
              </p>
            </section>
          </div>
        </div>
      </CrmShell>
    </WindowPage>
  );
}
