import type { Metadata } from "next";
import Link from "next/link";
import { Check, ChevronRight, Megaphone, Phone } from "lucide-react";
import { displayName } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { canCall } from "@/lib/phone/line";
import { scriptFacts } from "@/lib/crm/facts";
import { originOf, type SentForm } from "@/lib/crm/origin";
import { callQueue } from "@/lib/crm/queue";
import { IconChip } from "@/components/analytics/figures";
import { WindowPage } from "@/components/desktop/window-page";
import { bookingCalendar, crmViewer, listContacts } from "@/lib/crm/data";
import { REACHED, fullName, type Outcome } from "@/lib/crm/types";
import { Ago } from "./ago";
import { CallDesk, type CallItem } from "./call-desk";
import { CrmShell } from "./shell";

export const metadata: Metadata = { title: "CRM" };

// The clock, read once per request.
const nowMs = () => Date.now();

const LIST = 80;

// Call: one seller's list for now, in the order that pays (@/lib/crm/queue), each contact with
// the ad and the answers that brought them, and what to say. `lead`: the one a new-lead banner
// opened.
export default async function CrmCall({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const [{ viewer, db }, t, { lead }] = await Promise.all([crmViewer(), getT(), searchParams]);
  const now = nowMs();
  const [contacts, { data: sent }, { data: calls }, { data: meetings }, calendar, brand, inApp, { data: pages }] = await Promise.all([
    listContacts(db),
    // When each contact last sent a Meta lead form.
    db.from("meta_leads").select("lead_id, created_at").order("created_at", { ascending: false }).limit(3000),
    db.from("lead_calls").select("outcome, called_at").eq("seller_id", viewer.id).gte("called_at", new Date(now - 86_400_000).toISOString()).limit(1000),
    db.from("calendar_events").select("id, title, starts_at, lead_id").eq("owner_id", viewer.id).not("lead_id", "is", null).gte("ends_at", new Date(now).toISOString()).lte("starts_at", new Date(now + 12 * 3_600_000).toISOString()).order("starts_at").limit(1),
    bookingCalendar(db, { profileId: viewer.id }),
    getBrand(),
    canCall(viewer.agencyId),
    db.from("lead_sources").select("synced_at, sync_error").eq("active", true),
  ]);
  const forms = new Map<string, string>();
  for (const f of sent ?? []) if (!forms.has(f.lead_id)) forms.set(f.lead_id, f.created_at);
  const { queue, later } = callQueue(contacts, forms, viewer.id, now);
  const listed = queue.slice(0, LIST);
  // The one a banner opened, wherever it stands in the list.
  const asked = lead && !listed.some((q) => q.id === lead) ? queue.find((q) => q.id === lead) : undefined;
  if (asked) listed.push(asked);

  const ids = listed.map((q) => q.id);
  const [scripts, { data: details }] = await Promise.all([
    // What to say to each of them, from what is known about them.
    scriptFacts(db, ids, { seller: displayName(viewer).split(/\s+/)[0], studio: brand.studio, hasLink: !!calendar?.active }, now, t.lang),
    ids.length ? db.from("meta_leads").select("lead_id, form_name, ad_name, platform, organic, answers").in("lead_id", ids).order("created_at", { ascending: false }).limit(1000) : { data: [] as (SentForm & { lead_id: string })[] },
  ]);
  const byId = new Map(contacts.map((c) => [c.id, c]));
  const items: CallItem[] = listed.map((q) => {
    const c = byId.get(q.id)!;
    return {
      ...q,
      name: fullName({ first_name: c.firstName, last_name: c.lastName }),
      business: c.business,
      phone: c.phone,
      script: scripts.get(c.id) ?? null,
      origin: originOf(c, (details ?? []).find((d) => d.lead_id === c.id) ?? null),
    };
  });
  const admin = viewer.role === "admin";
  const live = pages ?? [];
  const read = live.map((p) => p.synced_at).filter((d): d is string => !!d).sort().at(-1) ?? null;
  const broken = live.some((p) => p.sync_error);
  const meeting = (meetings ?? [])[0];

  // Whether the Meta ads feed this list, under it.
  const feed = live.length ? (
    <Link href="/crm/ads" className="call-feed">
      <span aria-hidden className={broken ? "h-2.5 w-2.5 rounded-full bg-warning" : "call-live"} />
      <span className="min-w-0 flex-1 truncate">{broken ? t("Meta ads: something to fix", "Pubs Meta : à vérifier") : t("Meta ads connected", "Pubs Meta connectées")}</span>
      {read && !broken && (
        <span className="shrink-0 text-muted">
          <Ago value={read} />
        </span>
      )}
      <ChevronRight size={17} className="shrink-0 text-muted/60" aria-hidden />
    </Link>
  ) : admin ? (
    <Link href="/crm/ads" className="call-feed">
      <Megaphone size={18} className="shrink-0 text-accent" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{t("Connect your Meta ads", "Connecter vos pubs Meta")}</span>
      <ChevronRight size={17} className="shrink-0 text-muted/60" aria-hidden />
    </Link>
  ) : null;

  return (
    <WindowPage>
      <CrmShell active="call" fill={items.length > 0}>
        {!inApp && admin && (
          <Link href="/crm/phone" className="lg mb-4 flex shrink-0 items-center gap-3.5 rounded-[22px] px-4 py-3" style={{ "--tint": "#30d158" } as React.CSSProperties}>
            <IconChip icon={<Phone />} tone="green" size={36} />
            <span className="min-w-0 flex-1 text-[16px] font-medium text-ink">{t("Call from the app: link a phone number", "Appelez depuis l'app : liez un numéro")}</span>
            <ChevronRight size={20} className="shrink-0 text-muted" aria-hidden />
          </Link>
        )}
        {items.length ? (
          <CallDesk
            items={items}
            total={queue.length}
            later={later}
            made={(calls ?? []).map((c) => ({ at: c.called_at, reached: REACHED.includes(c.outcome as Outcome) }))}
            inApp={inApp}
            pick={lead && items.some((i) => i.id === lead) ? lead : null}
            meeting={meeting?.lead_id ? { id: meeting.id, leadId: meeting.lead_id, title: meeting.title, at: meeting.starts_at } : null}
            feed={feed}
          />
        ) : (
          <div className="lg mx-auto mt-4 flex w-full max-w-[620px] flex-col items-center rounded-[36px] px-7 py-14 text-center" style={{ "--tint": "#30d158" } as React.CSSProperties}>
            <span className="rate-done h-[92px]! w-[92px]!" aria-hidden>
              <Check size={46} strokeWidth={3} />
            </span>
            <h2 className="mt-7 text-[30px] leading-tight font-bold tracking-[-0.03em] text-ink">{contacts.length ? t("Everyone is called", "Tout le monde est appelé") : t("Nobody to call yet", "Personne à appeler pour l'instant")}</h2>
            <p className="mt-2 text-[18px] leading-relaxed text-ink-2">{later ? t(`${later} to call back another day.`, `${later} à rappeler un autre jour.`) : t("New leads land here on their own.", "Les nouveaux leads arrivent ici tout seuls.")}</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              {admin && !live.length && (
                <Link href="/crm/ads" className="call-save">
                  {t("Connect Meta ads", "Connecter les pubs Meta")}
                </Link>
              )}
              <Link href="/crm/contacts/new" className="crm-chip h-14! px-6!">
                {t("Add a contact", "Ajouter un contact")}
              </Link>
            </div>
          </div>
        )}
      </CrmShell>
    </WindowPage>
  );
}
