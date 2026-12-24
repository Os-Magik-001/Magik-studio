import type { Metadata } from "next";
import { WindowPage } from "@/components/desktop/window-page";
import { crmViewer, listContacts, sellers } from "@/lib/crm/data";
import { originOf, type SentForm } from "@/lib/crm/origin";
import { fullName } from "@/lib/crm/types";
import { CrmShell } from "../shell";
import { ContactTable, type ContactLine } from "./table";

export const metadata: Metadata = { title: "Contacts" };

// Everyone the studio is talking to: the leads of its Meta ads and its quiz, the people who
// booked a call, and the contacts the sellers add themselves.
export default async function ContactsPage() {
  const { viewer, db } = await crmViewer();
  const [contacts, people, { data: forms }] = await Promise.all([
    listContacts(db),
    sellers(db),
    db.from("meta_leads").select("lead_id, form_name, ad_name, platform, organic").order("created_at", { ascending: false }).limit(3000),
  ]);
  const sent = new Map<string, SentForm>();
  for (const f of forms ?? []) if (!sent.has(f.lead_id)) sent.set(f.lead_id, { ...f, answers: [] });
  const lines: ContactLine[] = contacts.map((c) => ({
    id: c.id,
    name: fullName({ first_name: c.firstName, last_name: c.lastName }),
    business: c.business,
    email: c.email,
    phone: c.phone,
    stage: c.status,
    owner: people.find((p) => p.id === c.ownerId)?.name ?? null,
    mine: !c.ownerId || c.ownerId === viewer.id,
    followUpAt: c.followUpAt,
    origin: originOf(c, sent.get(c.id) ?? null),
  }));
  return (
    <WindowPage>
      <CrmShell active="contacts">
        <ContactTable lines={lines} />
      </CrmShell>
    </WindowPage>
  );
}
