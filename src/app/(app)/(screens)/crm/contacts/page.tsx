import type { Metadata } from "next";
import { WindowPage } from "@/components/desktop/window-page";
import { crmViewer, listContacts, sellers } from "@/lib/crm/data";
import { fullName } from "@/lib/crm/types";
import { CrmShell } from "../shell";
import { ContactTable, type ContactLine } from "./table";

export const metadata: Metadata = { title: "Contacts" };

// Everyone the studio is talking to: the quiz's leads, the people who booked a call, and the
// contacts the sellers add themselves.
export default async function ContactsPage() {
  const { viewer, db } = await crmViewer();
  const [contacts, people] = await Promise.all([listContacts(db), sellers(db)]);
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
    lastContactAt: c.lastContactAt,
    source: c.fromQuiz ? "Quiz" : c.source === "booking" ? "Booking link" : c.source === "manual" ? "Added by hand" : (c.source ?? ""),
    createdAt: c.createdAt,
  }));
  return (
    <WindowPage>
      <CrmShell active="contacts">
        <ContactTable lines={lines} />
      </CrmShell>
    </WindowPage>
  );
}
