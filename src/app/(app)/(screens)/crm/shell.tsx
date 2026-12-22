import Link from "next/link";
import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { LinkButton, PageHeader, cx } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { l } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { agencyDb } from "@/lib/supabase/agency";
import { LeadsPulse } from "./ads/tools";
import { MailPulse } from "./mail/guide";

const TABS = [
  { key: "today", href: "/crm", label: l("Today", "Aujourd'hui") },
  { key: "pipeline", href: "/crm/pipeline", label: l("Pipeline", "Pipeline") },
  { key: "contacts", href: "/crm/contacts", label: l("Contacts", "Contacts") },
  { key: "calls", href: "/crm/calls", label: l("Calls", "Appels") },
  // Texts with contacts, through the studio's number.
  { key: "texts", href: "/crm/messages", label: l("Texts", "Textos") },
  { key: "booking", href: "/crm/booking", label: l("My calendar", "Mon calendrier") },
  // The leads of the studio's Meta lead ads, and what to do about them.
  { key: "ads", href: "/crm/ads", label: l("Meta ads", "Pubs Meta") },
  // Emails with contacts, from each person's own mailbox.
  { key: "mail", href: "/crm/mail", label: l("Emails", "Courriels") },
  // The studio's Zoho CRM, where quotes go: the manager's.
  { key: "zoho", href: "/crm/zoho", label: l("Zoho", "Zoho") },
  // The studio's phone line: the manager's.
  { key: "phone", href: "/crm/phone", label: l("Phone", "Téléphone") },
] as const;
export type CrmTab = (typeof TABS)[number]["key"];

// The top of every CRM screen: its name, the way to add a contact, and the tabs.
export async function CrmShell({ active, children }: { active: CrmTab; children: ReactNode }) {
  const [t, viewer, db] = await Promise.all([getT(), getViewer(), agencyDb()]);
  const tabs = TABS.filter((tab) => (tab.key !== "phone" && tab.key !== "zoho") || viewer.role === "admin");
  // Pages feed the CRM: their new leads are read while a CRM screen is open.
  const [{ count: feeding }, { count: unread }, { data: box }] = await Promise.all([
    db.from("lead_sources").select("id", { count: "exact", head: true }).eq("active", true),
    // Replies by text nobody has read yet.
    db.from("lead_messages").select("id", { count: "exact", head: true }).eq("direction", "in").is("read_at", null),
    // The person's Outlook, read while they're here.
    db.from("mail_boxes").select("problem").eq("user_id", viewer.id).maybeSingle(),
  ]);
  return (
    <>
      {!!feeding && <LeadsPulse />}
      {box && !box.problem && <MailPulse />}
      <PageHeader
        title="CRM"
        description={t("Who to call, where each deal stands, and your booking calendar.", "Qui appeler, où en est chaque vente, et votre calendrier de rendez-vous.")}
        actions={
          <LinkButton href="/crm/contacts/new" variant="primary">
            <Plus size={16} aria-hidden /> {t("Add contact", "Ajouter un contact")}
          </LinkButton>
        }
      />
      <div className="-mx-1 mb-6 overflow-x-auto px-1 pb-1">
        <nav className="inline-flex rounded-full bg-white/[0.07] p-[3px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]" aria-label="CRM">
          {tabs.map((tab) => (
            <Link
              key={tab.key}
              href={tab.href}
              aria-current={tab.key === active ? "page" : undefined}
              className={cx("flex h-[30px] items-center rounded-full px-4 text-[13px] font-medium whitespace-nowrap transition-colors", tab.key === active ? "bg-white/[0.16] text-ink shadow-[0_1px_3px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.12)]" : "text-muted hover:text-ink")}
            >
              {t(tab.label)}
              {tab.key === "texts" && !!unread && (
                <span className="ml-1.5 rounded-full bg-accent px-1.5 text-[11px] leading-[17px] font-semibold text-accent-ink tabular-nums" aria-label={t(`${unread} unread`, `${unread} non lu${unread > 1 ? "s" : ""}`)}>
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
          ))}
        </nav>
      </div>
      {children}
    </>
  );
}
