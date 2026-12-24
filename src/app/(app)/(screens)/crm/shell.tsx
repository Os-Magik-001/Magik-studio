import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ContactRound, Ellipsis, MessageCircle, Phone, Plus, SquareKanban } from "lucide-react";
import { cx } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { l, type L } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { agencyDb } from "@/lib/supabase/agency";
import { MailPulse } from "./mail/guide";

// The CRM is laid out like the phone app of an iPhone: five places, named by an icon and a word,
// in one bar of glass (at the bottom on a phone, at the top on a wide window). What is set up
// once, or looked at now and then, is one step further, under More.
const TABS = [
  { key: "call", href: "/crm", label: l("Call", "Appeler"), icon: <Phone aria-hidden /> },
  { key: "contacts", href: "/crm/contacts", label: l("Contacts", "Contacts"), icon: <ContactRound aria-hidden /> },
  { key: "pipeline", href: "/crm/pipeline", label: l("Pipeline", "Pipeline"), icon: <SquareKanban aria-hidden /> },
  { key: "texts", href: "/crm/messages", label: l("Texts", "Textos"), icon: <MessageCircle aria-hidden /> },
  { key: "more", href: "/crm/more", label: l("More", "Plus"), icon: <Ellipsis aria-hidden /> },
] as const;
// The pages under More.
const UNDER = {
  calls: l("Call log", "Journal des appels"),
  booking: l("My calendar", "Mon calendrier"),
  agent: l("Text agent", "Agent de textos"),
  ads: l("Meta ads", "Pubs Meta"),
  mail: l("Emails", "Courriels"),
  zoho: l("Zoho", "Zoho"),
  phone: l("Phone", "Téléphone"),
};
export type CrmTab = (typeof TABS)[number]["key"] | keyof typeof UNDER;

// Every CRM screen: its name in large type, the bar, and the way to add a contact. `back`: the
// page is opened from another one (a contact, from Contacts). `fill`: on a wide window the page
// takes exactly the window, and its own panes scroll.
export async function CrmShell({ active, title, back, action, fill, children }: { active: CrmTab; title?: ReactNode; back?: { href: string; label: L }; action?: ReactNode; fill?: boolean; children: ReactNode }) {
  const [t, viewer, db] = await Promise.all([getT(), getViewer(), agencyDb()]);
  const [{ count: unread }, { data: box }] = await Promise.all([
    // Replies by text nobody has read yet.
    db.from("lead_messages").select("id", { count: "exact", head: true }).eq("direction", "in").is("read_at", null),
    // The person's Outlook, read while they're here.
    db.from("mail_boxes").select("problem").eq("user_id", viewer.id).maybeSingle(),
  ]);
  const under = active in UNDER ? UNDER[active as keyof typeof UNDER] : null;
  const tab = under ? "more" : active;
  const from = back ?? (under ? { href: "/crm/more", label: l("More", "Plus") } : null);
  return (
    <div className="crm" data-fill={fill || undefined}>
      <div aria-hidden className="crm-light" />
      {box && !box.problem && <MailPulse />}
      <header className="crm-head">
        <div className="min-w-0">
          {from && (
            <Link href={from.href} className="crm-back">
              <ChevronLeft size={21} strokeWidth={2.4} aria-hidden /> {t(from.label)}
            </Link>
          )}
          {title !== null && <h1 className="crm-title">{title ?? t(under ?? TABS.find((x) => x.key === active)!.label)}</h1>}
        </div>
        {action ?? (
          <Link href="/crm/contacts/new" aria-label={t("Add a contact", "Ajouter un contact")} title={t("Add a contact", "Ajouter un contact")} className="crm-round">
            <Plus size={24} aria-hidden />
          </Link>
        )}
      </header>
      <nav className="crm-tabs" aria-label="CRM">
        {TABS.map((x) => (
          <Link key={x.key} href={x.href} aria-current={x.key === tab ? "page" : undefined} className={cx("crm-tab", x.key === tab && "is-on")}>
            <span className="relative">
              {x.icon}
              {x.key === "texts" && !!unread && (
                <span className="crm-badge" aria-label={t(`${unread} unread`, `${unread} non lu${unread > 1 ? "s" : ""}`)}>
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </span>
            <span>{t(x.label)}</span>
          </Link>
        ))}
      </nav>
      <div className="crm-body">{children}</div>
    </div>
  );
}
